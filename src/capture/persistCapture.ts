import type { CaptureResult } from './capturePipeline';
import { useCaptureStore } from '../stores/captureStore';
import { useFilterStore } from '../stores/filterStore';
import { useGalleryStore } from '../stores/galleryStore';
import { useDigicamStore } from '../stores/digicamStore';
import { useColorTreatmentStore } from '../stores/colorTreatmentStore';
import { useFrameStore } from '../stores/frameStore';
import { useTextureStore } from '../stores/textureStore';
import { useSettingsStore } from '../stores/settingsStore';
import { photoRepository } from '../storage';
import { syncEngine } from '../services/api/syncEngine';
import { bakeGrainIntoBlob } from '../textures/grainCompositor';
import { compositeFrameFromBlob } from '../frames/frameCompositor';
import { getFrameDefinition } from '../frames/frameRegistry';
import { getGrainPreset } from '../textures/grainPresets';
import { getFormatLabel } from './formatPresets';
import { getDigicamById } from '../digicams/registry';
import { getFilterById } from '../filters/registry';
import { getPhotoModeById } from '../photoModes/registry';
import { savePhotoToDevice } from '../utils/fileSaver';
import { isNativeApp } from '../pwa/platform';

export interface PersistCaptureOptions {
  /** Put the current frame around the photo (when one is picked). Default true. */
  framed?: boolean;
  /** An already composited framed version (the review screen keeps one for its preview) */
  framedOverride?: { blob: Blob; width: number; height: number } | null;
  /** Also copy the photo into the phone gallery. Default: the Android app's setting. */
  saveToPhone?: boolean;
}

export interface PersistCaptureResult {
  id: string;
  /** Whether a copy went to the phone gallery (Pictures › Awwcam) */
  savedToPhone: boolean;
}

/**
 * Saves a captured photo the way the camera is set up right now: frame and grain baked in,
 * camera/film/filter details recorded, into the in-app gallery and, in the Android app, the
 * phone gallery. Used by the instant-save shutter and by the review screen's SAVE.
 * Throws when the in-app gallery cannot store the photo (for example storage full).
 */
export async function persistCapture(
  result: CaptureResult,
  options: PersistCaptureOptions = {}
): Promise<PersistCaptureResult> {
  const { aspectRatio, customDimensions } = useCaptureStore.getState();
  const { activeFilterId, activePhotoModeId, adjustmentOverrides } = useFilterStore.getState();
  const { activeColorTreatment, monochromeSettings, duotoneSettings } = useColorTreatmentStore.getState();
  const frameSettings = useFrameStore.getState().settings;
  const grainSettings = useTextureStore.getState().grainSettings;
  const activeDigicam = getDigicamById(useDigicamStore.getState().activeDigicamId);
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
  const frameDef = getFrameDefinition(isFramed ? frameSettings.frameId : 'none');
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
    rawBlob: result.blob, // Keep the pristine capture for restoring
    filterId: activeFilterId,
    adjustments: adjustmentOverrides,
    aspectRatio,
    width,
    height,
    filename: result.filename,
    aspectRatioLabel: getFormatLabel(aspectRatio, customDimensions),
    frameStyle: frameDef.name,
    grainPreset: grainPresetDef.name,
    grainDensity: grainSettings.density,
    digicamProfile: activeDigicam.name,
    photoMode: activeMode.name,
    filterName: activeFilter.label,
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
    photoMode: saved.photoMode,
    filterName: saved.filterName,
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

  // Non-blocking background sync
  syncEngine.processQueue();

  let savedToPhone = false;
  const saveToPhone = options.saveToPhone ?? (isNativeApp() && useSettingsStore.getState().saveToPhoneGallery);
  if (saveToPhone) {
    const res = await savePhotoToDevice({ blob, filename: result.filename, title: result.filename });
    savedToPhone = res.success && res.method === 'saved_to_gallery';
  }

  return { id: saved.id, savedToPhone };
}
