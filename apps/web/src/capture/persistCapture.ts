import type { CaptureResult } from './capturePipeline';
import { useCaptureStore } from '../stores/captureStore';
import { useFilterStore } from '../stores/filterStore';
import { useGalleryStore } from '../stores/galleryStore';
import { useDigicamStore } from '../stores/digicamStore';
import { useColorTreatmentStore } from '../stores/colorTreatmentStore';
import { useTextureStore } from '../stores/textureStore';
import { photoRepository } from '../storage';
import { syncEngine } from '../services/api/syncEngine';
import { bakeGrainIntoBlob } from '../textures/grainCompositor';
import { compositeFrameFromBlob } from '../frames/frameCompositor';
import { getFrameOfPhoto } from '../frames/frameOfPhoto';
import { frameName } from './redevelopPhoto';
import { getGrainPreset } from '../textures/grainPresets';
import { getFormatLabel } from './formatPresets';
import { getDigicamById } from '../digicams/registry';
import { getFilterById } from '../filters/registry';
import { getPhotoModeById } from '../photoModes/registry';
import { DATE_STAMP_AMBER } from '../utils/dateStamp';

export interface PersistCaptureOptions {
  /** Put the current frame around the photo (when one is picked). Default true. */
  framed?: boolean;
  /** An already composited framed version (the review screen keeps one for its preview) */
  framedOverride?: { blob: Blob; width: number; height: number } | null;
}

export interface PersistCaptureResult {
  id: string;
  savedToPhone: boolean;
}

/**
 * Saves a captured photo with active frame, grain, camera/film metadata, and non-destructive
 * editRecipe into IndexedDB and triggers authenticated background sync.
 */
export async function persistCapture(
  result: CaptureResult,
  options: PersistCaptureOptions = {}
): Promise<PersistCaptureResult> {
  const { aspectRatio, customDimensions } = useCaptureStore.getState();
  const {
    activeFilterId,
    activePhotoModeId,
    activePaletteId,
    adjustmentOverrides,
  } = useFilterStore.getState();
  const { activeColorTreatment, monochromeSettings, duotoneSettings } = useColorTreatmentStore.getState();
  const frameSettings = getFrameOfPhoto();
  const grainSettings = useTextureStore.getState().grainSettings;
  const { activeDigicamId, digicamSettings, customProfiles } = useDigicamStore.getState();
  const activeDigicam = getDigicamById(activeDigicamId, customProfiles);
  const isFramed = (options.framed ?? true) && frameSettings.frameId !== 'none';

  let blob = result.blob;
  let width = result.width;
  let height = result.height;

  if (isFramed) {
    if (options.framedOverride) {
      ({ blob, width, height } = options.framedOverride);
    } else if (result.framedBlob && frameSettings.frameId === (result.frameId || frameSettings.frameId)) {
      blob = result.framedBlob;
      width = result.framedWidth || result.width;
      height = result.framedHeight || result.height;
    } else {
      const framed = await compositeFrameFromBlob(result.blob, frameSettings, activeDigicam.name, result.width, result.height);
      ({ blob, width, height } = framed);
    }
  }

  // Bake film grain into the saved photo when a grain texture is active
  if (grainSettings.density > 0 && grainSettings.presetId !== 'clean') {
    blob = await bakeGrainIntoBlob(blob, grainSettings, width, height);
  }

  const activeFilter = getFilterById(activeFilterId);
  const activeMode = getPhotoModeById(activePhotoModeId);
  const grainPresetDef = getGrainPreset(grainSettings.presetId);

  // Color treatment metadata: only the parameters that apply
  const treatmentType = result.colorTreatmentType ?? (activeColorTreatment !== 'none' ? activeColorTreatment : undefined);
  const treatmentMetadata =
    treatmentType && treatmentType !== 'none'
      ? {
          colorTreatmentType: treatmentType,
          ...(treatmentType === 'monochrome'
            ? {
                monochromeColor: result.monochromeColor ?? monochromeSettings.color,
                monochromeStrength: result.monochromeStrength ?? monochromeSettings.strength,
              }
            : {
                duotoneShadowColor: result.duotoneShadowColor ?? duotoneSettings.shadowColor,
                duotoneHighlightColor: result.duotoneHighlightColor ?? duotoneSettings.highlightColor,
                duotoneStrength: result.duotoneStrength ?? duotoneSettings.strength,
                duotoneMidpoint: result.duotoneMidpoint ?? duotoneSettings.midpoint,
              }),
        }
      : {};

  const saved = await photoRepository.savePhoto({
    blob,
    rawBlob: result.rawBlob ?? result.blob, // Keep the pristine capture for non-destructive editing
    filterId: activeFilterId,
    adjustments: adjustmentOverrides,
    aspectRatio,
    width,
    height,
    filename: result.filename,
    aspectRatioLabel: getFormatLabel(aspectRatio, customDimensions),
    frameStyle: frameName(isFramed ? frameSettings.frameId : 'none'),
    grainPreset: grainPresetDef.name,
    grainDensity: grainSettings.density,
    digicamProfile: activeDigicam.name,
    filmProfileId: activeDigicam.id,
    photoMode: activeMode.name,
    filterName: activeFilter.label,
    editRecipe: {
      schemaVersion: 1,
      filmProfileId: activeDigicam.id,
      filmStrength: digicamSettings.filmStrength ?? activeDigicam.defaultStrength ?? 1,
      filterId: activeFilterId,
      photoMode: activePhotoModeId,
      paletteId: activePaletteId,
      aspectRatio,
      frameStyle: isFramed ? frameSettings.frameId : 'none',
      grainPreset: grainSettings.presetId,
      grainDensity: grainSettings.density,
      adjustments: { ...adjustmentOverrides },
      mirrorSelfie: false,
      ...(result.stampedAt
        ? { dateStamp: { enabled: true, format: 'date_only' as const, color: activeDigicam.camera?.stampColor ?? DATE_STAMP_AMBER } }
        : {}),
    },
    ...treatmentMetadata,
  });

  useGalleryStore.getState().addPhoto({
    id: saved.id,
    uploadId: saved.uploadId,
    syncStatus: saved.syncStatus || 'LOCAL',
    timestamp: saved.timestamp,
    width: saved.width,
    height: saved.height,
    aspectRatio: saved.aspectRatio,
    filterId: saved.filterId,
    adjustmentOverrides: saved.adjustments,
    mimeType: saved.blob.type || 'image/jpeg',
    fileSize: saved.blob.size,
    thumbnailBlob: saved.thumbnailBlob,
    fullBlob: saved.blob,
    rawBlob: saved.rawBlob,
    aspectRatioLabel: saved.aspectRatioLabel,
    frameStyle: saved.frameStyle,
    grainPreset: saved.grainPreset,
    grainDensity: saved.grainDensity,
    digicamProfile: saved.digicamProfile,
    filmProfileId: saved.filmProfileId,
    photoMode: saved.photoMode,
    filterName: saved.filterName,
    editRecipe: saved.editRecipe,
    ...(saved.colorTreatmentType && saved.colorTreatmentType !== 'none'
      ? {
          colorTreatmentType: saved.colorTreatmentType,
          ...(saved.colorTreatmentType === 'monochrome'
            ? { monochromeColor: saved.monochromeColor, monochromeStrength: saved.monochromeStrength }
            : {
                duotoneShadowColor: saved.duotoneShadowColor,
                duotoneHighlightColor: saved.duotoneHighlightColor,
                duotoneStrength: saved.duotoneStrength,
                duotoneMidpoint: saved.duotoneMidpoint,
              }),
        }
      : {}),
  });

  // Non-blocking background sync (no-op unless signed in)
  void syncEngine.processQueue();

  return { id: saved.id, savedToPhone: false };
}
