import { useState, useEffect, useCallback, useRef, type FC } from 'react';
import { useCaptureStore } from '../../stores/captureStore';
import { useFilterStore } from '../../stores/filterStore';
import { useGalleryStore } from '../../stores/galleryStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { getFilterById } from '../../filters/registry';
import { getTintById, DEFAULT_CUSTOM_TINT, getPaletteById, DEFAULT_CUSTOM_PALETTE } from '../../filters/tints';
import { CRT_PHOSPHOR_COLORS } from '../../photoModes/crt';
import { getDepthRampFloats } from '../../photoModes/depthMap';
import { NIGHT_VISION_PHOSPHOR_COLORS } from '../../photoModes/nightVision';
import { applyAdjustments } from '../../filters/applyAdjustments';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';
import { reprocessFrame, type CaptureResult } from '../../capture/capturePipeline';
import { photoRepository, isQuotaExceededError } from '../../storage';
import { syncEngine } from '../../services/api/syncEngine';
import { WebGL2Renderer } from '../../rendering/WebGL2Renderer';
import { Canvas2DFallback } from '../../rendering/Canvas2DFallback';
import { AdjustmentPanel } from '../controls/AdjustmentPanel';
import { BeforeAfterSlider } from './BeforeAfterSlider';
import { AdjustmentValues, DEFAULT_ADJUSTMENT_VALUES } from '../../types/filter';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useCanShareFiles, savePhotoToDevice } from '../../utils/fileSaver';
import { useTextureStore } from '../../stores/textureStore';
import { TexturePanel } from '../texture/TexturePanel';
import { applyGrainTexture, bakeGrainIntoBlob } from '../../textures/grainCompositor';
import { useFrameStore } from '../../stores/frameStore';
import { FrameSelectorPanel } from '../frames/FrameSelectorPanel';
import { compositeFrameFromBlob } from '../../frames/frameCompositor';
import { getFrameDefinition } from '../../frames/frameRegistry';
import { getGrainPreset } from '../../textures/grainPresets';
import { getFormatLabel } from '../../capture/formatPresets';
import { getDigicamById } from '../../digicams/registry';
import { getPhotoModeById } from '../../photoModes/registry';

export interface ReviewScreenProps {
  captureResult?: CaptureResult | null;
  onRetake?: () => void;
  onSave?: (result?: CaptureResult) => void;
  onDownload?: (result?: CaptureResult) => void;
  onEdit?: () => void;
  initialComparing?: boolean;
  className?: string;
}

export const ReviewScreen: FC<ReviewScreenProps> = ({
  captureResult: propResult,
  onRetake: propOnRetake,
  onSave: propOnSave,
  onDownload: propOnDownload,
  onEdit: propOnEdit,
  initialComparing = false,
  className = '',
}) => {
  const { lastCapturedResult, aspectRatio, resetFlow, setLastCapturedResult } = useCaptureStore();
  const {
    activeFilterId,
    activePhotoModeId,
    crtPhosphor,
    crtScanlineDensity,
    crtEnableBloom,
    crtEnableAberration,
    depthRamp,
    nightVisionPhosphor,
    nightVisionMask,
    nightVisionGain,
    nightVisionNoise,
    nightVisionBloom,
    nightVisionHexGrid,
    datamoshIntensity,
    adjustmentOverrides,
    activeTintId,
    activePaletteId,
    tintIntensity,
    paletteStrength,
    customTint,
    customPalette,
    setAdjustmentOverrides,
  } = useFilterStore();
  const {
    activeColorTreatment,
    monochromeSettings,
    duotoneSettings,
  } = useColorTreatmentStore();

  const result = propResult ?? lastCapturedResult;

  const frameSettings = useFrameStore((state) => state.settings);
  const { setFrameId } = useFrameStore();
  const { resetTexture } = useTextureStore();
  const customDimensions = useCaptureStore((state) => state.customDimensions);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [framedUrl, setFramedUrl] = useState<string | null>(null);
  const [showFramedPreview, setShowFramedPreview] = useState(true);
  const [rawUrl, setRawUrl] = useState<string | null>(null);
  const [rawImage, setRawImage] = useState<HTMLImageElement | null>(null);

  const [isFrameOpen, setIsFrameOpen] = useState(false);
  const [isTextureOpen, setIsTextureOpen] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [dynamicFramedBlob, setDynamicFramedBlob] = useState<{ blob: Blob; width: number; height: number } | null>(null);

  const [grainedPreviewUrl, setGrainedPreviewUrl] = useState<string | null>(null);
  const grainSettings = useTextureStore((state) => state.grainSettings);

  const [isComparing, setIsComparing] = useState(initialComparing);
  const [isEditing, setIsEditing] = useState(false);
  const [editAdjustments, setEditAdjustments] = useState<AdjustmentValues>({
    ...DEFAULT_ADJUSTMENT_VALUES,
    ...adjustmentOverrides,
  });
  const [isEncoding, setIsEncoding] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaveConfirmed, setIsSaveConfirmed] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [initialFeedback, setInitialFeedback] = useState<string | null>('PHOTO CAPTURED');

  // Capability detection once on mount
  const canShare = useCanShareFiles();
  const isExportingRef = useRef(false);

  // Dismiss initial capture confirmation badge after 1.8s
  useEffect(() => {
    const timer = setTimeout(() => {
      setInitialFeedback(null);
    }, 1800);
    return () => clearTimeout(timer);
  }, []);

  const dialogRef = useRef<HTMLDivElement>(null);
  const editCanvasRef = useRef<HTMLCanvasElement>(null);
  const editRendererRef = useRef<WebGL2Renderer | Canvas2DFallback | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  // Manage object URL lifecycle strictly for both processed and raw frames
  useEffect(() => {
    if (!result?.blob) {
      setPreviewUrl(null);
      setRawUrl(null);
      return;
    }

    const procUrl = URL.createObjectURL(result.blob);
    setPreviewUrl(procUrl);

    let framedBlobUrl: string | null = null;
    if (result.framedBlob) {
      framedBlobUrl = URL.createObjectURL(result.framedBlob);
      setFramedUrl(framedBlobUrl);
    } else {
      setFramedUrl(null);
    }

    let rawBlobUrl: string | null = null;
    if (result.rawBlob) {
      rawBlobUrl = URL.createObjectURL(result.rawBlob);
      setRawUrl(rawBlobUrl);

      const img = new Image();
      img.onload = () => {
        setRawImage(img);
      };
      img.src = rawBlobUrl;
    }

    return () => {
      URL.revokeObjectURL(procUrl);
      if (framedBlobUrl) {
        URL.revokeObjectURL(framedBlobUrl);
      }
      if (rawBlobUrl) {
        URL.revokeObjectURL(rawBlobUrl);
      }
    };
  }, [result]);

  // Sync showFramedPreview when frame style changes
  useEffect(() => {
    if (frameSettings.frameId !== 'none') {
      setShowFramedPreview(true);
    }
  }, [frameSettings.frameId]);

  // Dynamic Photographic Frame Re-Compositing in Review (updates when user selects/modifies frame)
  useEffect(() => {
    if (!result?.blob) {
      setDynamicFramedBlob(null);
      return;
    }

    if (frameSettings.frameId === 'none') {
      setDynamicFramedBlob(null);
      return;
    }

    let isCancelled = false;
    const timer = setTimeout(async () => {
      try {
        const digicam = getDigicamById(useDigicamStore.getState().activeDigicamId);
        const res = await compositeFrameFromBlob(result.blob, frameSettings, digicam.name, result.width, result.height);
        if (isCancelled) return;
        setDynamicFramedBlob({ blob: res.blob, width: res.width, height: res.height });
        const newUrl = URL.createObjectURL(res.blob);
        setFramedUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return newUrl;
        });
      } catch (err) {
        console.error('[Review] Frame composition failed:', err);
      }
    }, 40);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [result, frameSettings]);

  // Live Texture / Film Grain Preview Generator (Debounced & GPU accelerated)
  useEffect(() => {
    if (grainSettings.density <= 0 || grainSettings.presetId === 'clean') {
      if (grainedPreviewUrl) {
        URL.revokeObjectURL(grainedPreviewUrl);
        setGrainedPreviewUrl(null);
      }
      return;
    }

    const activeFramedBlob = dynamicFramedBlob?.blob || (result?.framedBlob && frameSettings.frameId !== 'none' ? result.framedBlob : null);
    const baseBlob = (showFramedPreview && activeFramedBlob) ? activeFramedBlob : result?.blob;
    if (!baseBlob) return;

    let isCancelled = false;
    const timer = setTimeout(async () => {
      try {
        let source: ImageBitmap | HTMLImageElement;
        if (typeof createImageBitmap === 'function') {
          try {
            source = await createImageBitmap(baseBlob);
          } catch {
            source = await new Promise<HTMLImageElement>((resolve, reject) => {
              const img = new Image();
              const u = URL.createObjectURL(baseBlob);
              img.onload = () => { URL.revokeObjectURL(u); resolve(img); };
              img.onerror = (e) => { URL.revokeObjectURL(u); reject(e); };
              img.src = u;
            });
          }
        } else {
          source = await new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            const u = URL.createObjectURL(baseBlob);
            img.onload = () => { URL.revokeObjectURL(u); resolve(img); };
            img.onerror = (e) => { URL.revokeObjectURL(u); reject(e); };
            img.src = u;
          });
        }
        if (isCancelled) return;

        const w = source.width;
        const h = source.height;
        const canvas = applyGrainTexture({
          source,
          settings: grainSettings,
          width: w,
          height: h,
        });

        if (typeof canvas.toBlob === 'function') {
          canvas.toBlob((b) => {
            if (isCancelled || !b) return;
            const newUrl = URL.createObjectURL(b);
            setGrainedPreviewUrl((prev) => {
              if (prev) URL.revokeObjectURL(prev);
              return newUrl;
            });
          }, 'image/jpeg', 0.92);
        }
      } catch (err) {
        console.error('[Review] Live grain preview generation failed:', err);
      }
    }, 30);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [grainSettings, result, showFramedPreview, dynamicFramedBlob, frameSettings.frameId]);

  // Clean up grainedPreviewUrl on unmount
  useEffect(() => {
    return () => {
      if (grainedPreviewUrl) {
        URL.revokeObjectURL(grainedPreviewUrl);
      }
    };
  }, [grainedPreviewUrl]);

  // Initialize renderer for dynamic in-review adjustments
  useEffect(() => {
    if (!isEditing) return;

    const canvas = editCanvasRef.current;
    if (!canvas) return;

    try {
      const glRenderer = new WebGL2Renderer(canvas, undefined, {
        preserveDrawingBuffer: true,
      });
      editRendererRef.current = glRenderer;
    } catch {
      try {
        const fallback = new Canvas2DFallback(canvas);
        editRendererRef.current = fallback;
      } catch {
        editRendererRef.current = null;
      }
    }

    return () => {
      if (editRendererRef.current) {
        editRendererRef.current.destroy();
        editRendererRef.current = null;
      }
    };
  }, [isEditing]);

  // Re-render the shader on each adjustment change in edit mode
  const renderEditPreview = useCallback(() => {
    const renderer = editRendererRef.current;
    const canvas = editCanvasRef.current;
    if (!renderer || !canvas) return;

    const activeFilter = getFilterById(activeFilterId);
    const activeTone = getTintById(activeTintId, customTint);
    const activePalette = getPaletteById(activePaletteId, customPalette);
    const targetParams = applyAdjustments(
      activeFilter,
      editAdjustments,
      activeTone,
      tintIntensity,
      activePalette,
      paletteStrength,
      {
        type: activeColorTreatment,
        monochrome: monochromeSettings,
        duotone: duotoneSettings,
      }
    );
    renderer.setToneParameters(targetParams, 0); // immediate render

    const source = rawImage || canvas;
    renderer.render(source);
  }, [
    rawImage,
    activeFilterId,
    activeTintId,
    activePaletteId,
    tintIntensity,
    paletteStrength,
    customTint,
    customPalette,
    editAdjustments,
    activeColorTreatment,
    monochromeSettings,
    duotoneSettings,
  ]);

  useEffect(() => {
    if (isEditing) {
      renderEditPreview();
    }
  }, [isEditing, renderEditPreview]);

  const showFeedback = useCallback((msg: string) => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    setFeedbackMessage(msg);
    feedbackTimerRef.current = setTimeout(() => {
      setFeedbackMessage(null);
    }, 2400);
  }, []);

  // 1. RETAKE: Discard photo, clear capture store, return to live camera
  const handleRetake = useCallback(() => {
    if (propOnRetake) {
      propOnRetake();
    } else {
      setLastCapturedResult(null);
      resetFlow();
    }
  }, [propOnRetake, setLastCapturedResult, resetFlow]);

  // Restore color treatment settings from captured result if provided
  useEffect(() => {
    if (!result?.colorTreatmentType || result.colorTreatmentType === 'none') return;
    const store = useColorTreatmentStore.getState();
    store.setActiveColorTreatment(result.colorTreatmentType);
    if (result.colorTreatmentType === 'monochrome') {
      if (result.monochromeColor) store.setMonochromeColor(result.monochromeColor);
      if (typeof result.monochromeStrength === 'number') store.setMonochromeStrength(result.monochromeStrength);
    } else if (result.colorTreatmentType === 'duotone') {
      if (result.duotoneShadowColor) store.setDuotoneShadowColor(result.duotoneShadowColor);
      if (result.duotoneHighlightColor) store.setDuotoneHighlightColor(result.duotoneHighlightColor);
      if (typeof result.duotoneStrength === 'number') store.setDuotoneStrength(result.duotoneStrength);
      if (typeof result.duotoneMidpoint === 'number') store.setDuotoneMidpoint(result.duotoneMidpoint);
    }
  }, [result]);

  // Reset Frame: removes active frame style
  const handleResetFrame = useCallback(() => {
    setFrameId('none');
    showFeedback('FRAME RESET');
  }, [setFrameId, showFeedback]);

  // Reset Texture: resets grain back to Clean (density 0)
  const handleResetTexture = useCallback(() => {
    resetTexture();
    showFeedback('TEXTURE RESET');
  }, [resetTexture, showFeedback]);

  // Restore Original: resets frame, texture, color treatment and reverts to clean captured photo
  const handleRestoreOriginal = useCallback(() => {
    setFrameId('none');
    resetTexture();
    useColorTreatmentStore.getState().resetColorTreatment();
    showFeedback('ORIGINAL RESTORED');
  }, [setFrameId, resetTexture, showFeedback]);

  // 4 Explicit Export Options: Original, With Frame, With Grain, Frame + Grain
  const handleExportOption = useCallback(async (option: 'original' | 'frame' | 'grain' | 'frame_grain') => {
    if (!result?.blob || isExportingRef.current) return;

    isExportingRef.current = true;
    setIsExporting(true);

    try {
      let blobToExport: Blob;
      let filenameToExport: string;

      const baseName = result.filename.replace(/\.jpg$/, '');
      const digicam = getDigicamById(useDigicamStore.getState().activeDigicamId);

      switch (option) {
        case 'original': {
          blobToExport = result.blob;
          filenameToExport = `${baseName}_original.jpg`;
          break;
        }
        case 'frame': {
          const res = await compositeFrameFromBlob(result.blob, frameSettings, digicam.name, result.width, result.height);
          blobToExport = res.blob;
          filenameToExport = `${baseName}_framed.jpg`;
          break;
        }
        case 'grain': {
          blobToExport = await bakeGrainIntoBlob(result.blob, grainSettings, result.width, result.height);
          filenameToExport = `${baseName}_grained.jpg`;
          break;
        }
        case 'frame_grain': {
          const framedRes = await compositeFrameFromBlob(result.blob, frameSettings, digicam.name);
          blobToExport = await bakeGrainIntoBlob(framedRes.blob, grainSettings, framedRes.width, framedRes.height);
          filenameToExport = `${baseName}_framed_grained.jpg`;
          break;
        }
      }

      const res = await savePhotoToDevice({
        blob: blobToExport,
        filename: filenameToExport,
        title: filenameToExport,
      });

      if (!res.success) {
        showFeedback('SAVE FAILED');
      } else if (res.method === 'saved_to_gallery') {
        showFeedback('SAVED TO GALLERY');
      } else if (res.method === 'shared') {
        if (!res.cancelled) {
          showFeedback('PHOTO SAVED');
        }
      } else if (res.method === 'opened_in_tab') {
        showFeedback('PHOTO OPENED');
      } else {
        showFeedback('IMAGE DOWNLOADED');
      }
    } catch (err) {
      console.error('[Review] Export option failed:', err);
      showFeedback('EXPORT FAILED');
    } finally {
      isExportingRef.current = false;
      setIsExporting(false);
    }
  }, [result, frameSettings, grainSettings, showFeedback]);

  // 2. SAVE TO DEVICE / DOWNLOAD: Web Share API on mobile, fallback to <a download> on desktop
  // Supports forced framed choice (true = with frame, false = without frame, undefined = current preview mode)
  const handleDownload = useCallback(async (forcedFrameChoice?: boolean) => {
    if (propOnDownload) {
      propOnDownload(result || undefined);
      return;
    }

    if (!result?.blob || isExportingRef.current) return;

    isExportingRef.current = true;
    setIsExporting(true);

    try {
      const currentFrameSettings = useFrameStore.getState().settings;
      const currentGrainSettings = useTextureStore.getState().grainSettings;
      const isFramed = forcedFrameChoice !== undefined
        ? forcedFrameChoice
        : (showFramedPreview && currentFrameSettings.frameId !== 'none');

      let blobToSave = result.blob;
      let w = result.width;
      let h = result.height;

      if (isFramed) {
        if (dynamicFramedBlob && frameSettings.frameId === currentFrameSettings.frameId) {
          blobToSave = dynamicFramedBlob.blob;
          w = dynamicFramedBlob.width;
          h = dynamicFramedBlob.height;
        } else if (result.framedBlob && (forcedFrameChoice !== undefined || currentFrameSettings.frameId === (result.frameId || currentFrameSettings.frameId))) {
          blobToSave = result.framedBlob;
          w = result.framedWidth || result.width;
          h = result.framedHeight || result.height;
        } else if (currentFrameSettings.frameId !== 'none') {
          const digicam = getDigicamById(useDigicamStore.getState().activeDigicamId);
          const fRes = await compositeFrameFromBlob(result.blob, currentFrameSettings, digicam.name, result.width, result.height);
          blobToSave = fRes.blob;
          w = fRes.width;
          h = fRes.height;
        }
      }

      // If Grain Texture is active, bake grain into the export at native capture resolution
      if (currentGrainSettings.density > 0 && currentGrainSettings.presetId !== 'clean') {
        blobToSave = await bakeGrainIntoBlob(blobToSave, currentGrainSettings, w, h);
      }

      const exportFilename = (isFramed && !result.filename.includes('_framed'))
        ? result.filename.replace(/\.jpg$/, '_framed.jpg')
        : result.filename;

      const res = await savePhotoToDevice({
        blob: blobToSave,
        filename: exportFilename,
        title: exportFilename,
      });

      if (!res.success) {
        showFeedback('SAVE FAILED');
      } else if (res.method === 'saved_to_gallery') {
        showFeedback('SAVED TO GALLERY');
      } else if (res.method === 'shared') {
        if (!res.cancelled) {
          showFeedback('PHOTO SAVED');
        }
      } else if (res.method === 'opened_in_tab') {
        showFeedback('PHOTO OPENED');
      } else {
        showFeedback('IMAGE DOWNLOADED');
      }
    } catch (err) {
      console.error('[Review] Save photo to device failed:', err);
      showFeedback('EXPORT FAILED');
    } finally {
      isExportingRef.current = false;
      setIsExporting(false);
    }
  }, [propOnDownload, result, showFeedback, showFramedPreview, dynamicFramedBlob, frameSettings, grainSettings]);

  // 3. SAVE TO GALLERY: Persist photo to IndexedDB with thumbnail generation and trigger background sync
  const handleSave = useCallback(async () => {
    if (propOnSave) {
      setIsSaveConfirmed(true);
      showFeedback('SAVED TO GALLERY');
      propOnSave(result || undefined);
      return;
    }

    if (!result?.blob) return;

    setIsSaving(true);
    try {
      const currentFrameSettings = useFrameStore.getState().settings;
      const currentGrainSettings = useTextureStore.getState().grainSettings;
      const isFramed = showFramedPreview && currentFrameSettings.frameId !== 'none';

      let blobToSave = result.blob;
      let widthToSave = result.width;
      let heightToSave = result.height;

      if (isFramed) {
        if (dynamicFramedBlob && frameSettings.frameId === currentFrameSettings.frameId) {
          blobToSave = dynamicFramedBlob.blob;
          widthToSave = dynamicFramedBlob.width;
          heightToSave = dynamicFramedBlob.height;
        } else if (result.framedBlob && currentFrameSettings.frameId === (result.frameId || currentFrameSettings.frameId)) {
          blobToSave = result.framedBlob;
          widthToSave = result.framedWidth || result.width;
          heightToSave = result.framedHeight || result.height;
        } else if (currentFrameSettings.frameId !== 'none') {
          const digicam = getDigicamById(useDigicamStore.getState().activeDigicamId);
          const fRes = await compositeFrameFromBlob(result.blob, currentFrameSettings, digicam.name, result.width, result.height);
          blobToSave = fRes.blob;
          widthToSave = fRes.width;
          heightToSave = fRes.height;
        }
      }

      // If Grain Texture is active, bake grain into the saved gallery photo
      if (currentGrainSettings.density > 0 && currentGrainSettings.presetId !== 'clean') {
        blobToSave = await bakeGrainIntoBlob(blobToSave, currentGrainSettings, widthToSave, heightToSave);
      }

      // Human-readable photographic metadata
      const activeDigicam = getDigicamById(useDigicamStore.getState().activeDigicamId);
      const activeFilter = getFilterById(activeFilterId);
      const activeMode = getPhotoModeById(activePhotoModeId);
      const frameDef = getFrameDefinition(isFramed ? currentFrameSettings.frameId : 'none');
      const grainPresetDef = getGrainPreset(currentGrainSettings.presetId);
      const formatLabel = getFormatLabel(aspectRatio, customDimensions);

      // Color treatment metadata - retain only relevant non-null parameters
      const treatmentType = result.colorTreatmentType ?? (activeColorTreatment !== 'none' ? activeColorTreatment : undefined);
      const treatmentMetadata = treatmentType && treatmentType !== 'none'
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
        blob: blobToSave,
        rawBlob: result.blob, // Keep pristine capture for restoring
        filterId: activeFilterId,
        adjustments: adjustmentOverrides,
        aspectRatio,
        width: widthToSave,
        height: heightToSave,
        filename: result.filename,
        aspectRatioLabel: formatLabel,
        frameStyle: frameDef.name,
        grainPreset: grainPresetDef.name,
        grainDensity: currentGrainSettings.density,
        digicamProfile: activeDigicam.name,
        filmProfileId: activeDigicam.id,
        photoMode: activeMode.name,
        filterName: activeFilter.label,
        editRecipe: {
          schemaVersion: 1,
          filmProfileId: activeDigicam.id,
          filmStrength: useDigicamStore.getState().digicamSettings.filmStrength ?? activeDigicam.defaultStrength ?? 1,
          filterId: activeFilterId,
          photoMode: activePhotoModeId,
          paletteId: activePaletteId,
          aspectRatio,
          frameStyle: currentFrameSettings.frameId,
          grainPreset: currentGrainSettings.presetId,
          grainDensity: currentGrainSettings.density,
          adjustments: { ...adjustmentOverrides },
          mirrorSelfie: false,
        },
        ...treatmentMetadata,
      });

      // Synchronize metadata with galleryStore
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
                ? {
                    monochromeColor: saved.monochromeColor,
                    monochromeStrength: saved.monochromeStrength,
                  }
                : {
                    duotoneShadowColor: saved.duotoneShadowColor,
                    duotoneHighlightColor: saved.duotoneHighlightColor,
                    duotoneStrength: saved.duotoneStrength,
                    duotoneMidpoint: saved.duotoneMidpoint,
                  }),
            }
          : {}),
      });

      setIsSaveConfirmed(true);
      showFeedback('SAVED TO GALLERY');

      // Trigger non-blocking background synchronization
      syncEngine.processQueue();

      // Seamless return to live camera after brief confirmation
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        setLastCapturedResult(null);
        resetFlow();
      }, 750);
    } catch (err) {
      if (isQuotaExceededError(err)) {
        console.error('[Review] Storage quota exceeded while saving photo:', err);
        showFeedback('STORAGE FULL');
      } else {
        console.error('[Review] Save to IndexedDB failed:', err);
        showFeedback('SAVE FAILED - TRY AGAIN');
      }
    } finally {
      setIsSaving(false);
    }
  }, [
    propOnSave,
    result,
    activeFilterId,
    activePhotoModeId,
    adjustmentOverrides,
    aspectRatio,
    customDimensions,
    showFeedback,
    showFramedPreview,
    dynamicFramedBlob,
    frameSettings,
    grainSettings,
    setLastCapturedResult,
    resetFlow,
  ]);

  // 4. EDIT/ADJUST: Open edit panel and setup initial edit state
  const handleEdit = useCallback(() => {
    if (propOnEdit) {
      propOnEdit();
    } else {
      setEditAdjustments({
        ...DEFAULT_ADJUSTMENT_VALUES,
        ...adjustmentOverrides,
      });
      setIsComparing(false);
      setIsEditing(true);
    }
  }, [propOnEdit, adjustmentOverrides]);

  const handleAdjustmentChange = useCallback((key: keyof AdjustmentValues, value: number) => {
    setEditAdjustments((prev) => ({
      ...prev,
      [key]: value,
    }));
  }, []);

  const handleResetAdjustments = useCallback(() => {
    setEditAdjustments({ ...DEFAULT_ADJUSTMENT_VALUES });
    useFilterStore.getState().setTintIntensity(1.0);
    useFilterStore.getState().setCustomTint({ ...DEFAULT_CUSTOM_TINT });
    useFilterStore.getState().setCustomPalette({ ...DEFAULT_CUSTOM_PALETTE });
    useColorTreatmentStore.getState().resetColorTreatment();
  }, []);

  const handleCancelEdit = useCallback(() => {
    setIsEditing(false);
  }, []);

  // 5. CONFIRM EDIT: Re-encode via toBlob and replace reviewed image in store while keeping raw frame
  const handleConfirmEdit = useCallback(async () => {
    if (!result) return;
    setIsEncoding(true);

    try {
      const activeFilter = getFilterById(activeFilterId);
      const activeTone = getTintById(activeTintId, customTint);
      const activePalette = getPaletteById(activePaletteId, customPalette);
      const toneParams = applyAdjustments(
        activeFilter,
        editAdjustments,
        activeTone,
        tintIntensity,
        activePalette,
        paletteStrength,
        {
          type: activeColorTreatment,
          monochrome: monochromeSettings,
          duotone: duotoneSettings,
        }
      );

      // Acquire full-res raw source
      let source: HTMLImageElement | ImageBitmap | HTMLCanvasElement | null = rawImage;
      if (!source && result.rawBlob) {
        try {
          source = await createImageBitmap(result.rawBlob);
        } catch {
          source = null;
        }
      }
      if (!source && editCanvasRef.current) {
        source = editCanvasRef.current;
      }

      if (!source) {
        throw new Error('Retained raw source frame is not available.');
      }

      const { activeDigicamId, activeDigicam, digicamSettings } = useDigicamStore.getState();

      const newBlob = await reprocessFrame(
        source,
        result.width,
        result.height,
        toneParams,
        activePhotoModeId,
        {
          phosphorColor: CRT_PHOSPHOR_COLORS[crtPhosphor] ?? [0.96, 0.98, 1.0],
          scanlineDensity: crtScanlineDensity,
          enableBloom: crtEnableBloom,
          enableAberration: crtEnableAberration,
          depthRampColors: getDepthRampFloats(depthRamp),
          datamoshIntensity,
          nvColor: NIGHT_VISION_PHOSPHOR_COLORS[nightVisionPhosphor] ?? [0.45, 1.0, 0.28],
          nvGain: nightVisionGain,
          nvNoise: nightVisionNoise,
          nvBloom: nightVisionBloom ? 1.0 : 0.0,
          nvGoggleMask: nightVisionMask === 'binocular' ? 2.0 : nightVisionMask === 'full' ? 0.0 : 1.0,
          nvHexGrid: nightVisionHexGrid ? 1.0 : 0.0,
        },
        activeDigicamId,
        digicamSettings,
        activeDigicam?.id === activeDigicamId ? activeDigicam : undefined
      );

      const updatedResult: CaptureResult = {
        ...result,
        blob: newBlob,
        rawBlob: result.rawBlob, // Keep original raw frame intact for before/after comparison
      };

      // Update both capture store and filter store
      setLastCapturedResult(updatedResult);
      setAdjustmentOverrides(editAdjustments);

      setIsEditing(false);
      showFeedback('ADJUSTMENTS APPLIED');
    } catch (err) {
      console.error('[Review] Re-encoding adjustments failed:', err);
      showFeedback('EDIT FAILED');
    } finally {
      setIsEncoding(false);
    }
  }, [
    result,
    activeFilterId,
    activeTintId,
    activePaletteId,
    tintIntensity,
    paletteStrength,
    customTint,
    customPalette,
    editAdjustments,
    rawImage,
    activePhotoModeId,
    crtPhosphor,
    crtScanlineDensity,
    crtEnableBloom,
    crtEnableAberration,
    depthRamp,
    nightVisionPhosphor,
    nightVisionMask,
    nightVisionGain,
    nightVisionNoise,
    nightVisionBloom,
    nightVisionHexGrid,
    datamoshIntensity,
    setLastCapturedResult,
    setAdjustmentOverrides,
    showFeedback,
  ]);

  // Trap focus inside modal dialog and handle Escape
  useFocusTrap(dialogRef, {
    isActive: Boolean(result && previewUrl),
    onEscape: isEditing ? handleCancelEdit : handleRetake,
  });

  if (!result || !previewUrl) {
    return null;
  }

  return (
    <div
      ref={dialogRef}
      data-testid="review-screen"
      role="dialog"
      aria-modal="true"
      aria-label="Photo review"
      tabIndex={-1}
      className={`fixed inset-0 z-40 bg-black flex flex-col justify-between select-none overflow-hidden h-dvh-screen min-h-dvh-screen ${className}`}
    >
      {/* Top Minimal Chrome: Retake button + Metadata */}
      <header className="absolute top-0 left-0 right-0 p-safe pt-3 sm:pt-4 px-3 sm:px-4 flex items-center justify-between pointer-events-none z-10">
        <button
          type="button"
          onClick={isEditing ? handleCancelEdit : handleRetake}
          data-testid="review-top-retake-btn"
          aria-label={isEditing ? 'Cancel adjustments' : 'Discard photo and return to camera'}
          className="pointer-events-auto bg-gray-950/85 border border-gray-800 px-3 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center backdrop-blur-sm shadow-scrim hud-label text-xs tracking-hud text-gray-200 hover:text-white transition-fade-120 cursor-pointer rounded-none"
        >
          {isEditing ? '✕ CANCEL' : '← RETAKE'}
        </button>

        <div className="pointer-events-auto flex items-center space-x-2">
          {(feedbackMessage || initialFeedback) && (
            <span
              data-testid="review-feedback"
              className="bg-gray-800 border border-gray-600 text-gray-200 px-2.5 py-1 min-h-[36px] flex items-center hud-label text-xs tracking-hud animate-in fade-in duration-150"
            >
              {feedbackMessage || initialFeedback}
            </span>
          )}

          {isEditing && (
            <span
              data-testid="review-edit-badge"
              className="bg-gray-900 border border-gray-700 text-gray-200 px-2.5 py-1 min-h-[36px] flex items-center hud-label text-xs tracking-hud uppercase"
            >
              EDIT MODE
            </span>
          )}

          {framedUrl && !isEditing && (
            <button
              type="button"
              onClick={() => setShowFramedPreview((prev) => !prev)}
              data-testid="review-frame-toggle-btn"
              aria-label="Toggle frame preview"
              className={`px-3 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer rounded-none ${
                showFramedPreview
                  ? 'bg-amber-400 text-black font-bold border-amber-400'
                  : 'text-gray-300 hover:text-white border-gray-700'
              }`}
            >
              {showFramedPreview ? 'FRAME: ON' : 'FRAME: OFF'}
            </button>
          )}

          <div
            data-testid="review-metadata"
            className="bg-gray-950/85 border border-gray-800 px-3 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center backdrop-blur-sm shadow-scrim font-tabular text-xs text-gray-300 hud-label tracking-hud"
          >
            <span className="text-gray-100">{result.width}×{result.height}</span>
            <span className="text-gray-500 mx-1.5">|</span>
            <span className="text-gray-200">{aspectRatio}</span>
            <span className="text-gray-500 mx-1.5 hidden sm:inline">|</span>
            <span className="text-gray-400 hidden sm:inline">{result.filename}</span>
          </div>
        </div>
      </header>

      {/* Center Viewport: Full-Bleed Image, Real-Time Edit Canvas, or BeforeAfterSlider */}
      <main className="relative w-full h-full flex items-center justify-center overflow-hidden bg-[#0A0A0A]">
        {isEditing ? (
          <canvas
            ref={editCanvasRef}
            data-testid="review-edit-canvas"
            className="w-full h-full object-contain select-none pointer-events-none"
          />
        ) : isComparing && rawUrl ? (
          <BeforeAfterSlider
            rawSrc={rawUrl}
            processedSrc={grainedPreviewUrl || ((showFramedPreview && framedUrl) ? framedUrl : (previewUrl || ''))}
            alt={result.filename}
          />
        ) : (
          <img
            src={grainedPreviewUrl || ((showFramedPreview && framedUrl) ? framedUrl : (previewUrl || ''))}
            alt={`Captured photo ${result.filename}`}
            data-testid="review-image"
            className="w-full h-full object-contain select-none pointer-events-none"
          />
        )}
      </main>

      {/* Tonal Adjustment Panel Overlay in Edit Mode */}
      {isEditing && (
        <div
          className="absolute top-16 right-3 sm:right-4 z-30 pointer-events-auto animate-in fade-in zoom-in-95 duration-150"
          data-testid="review-adjustments-container"
        >
          <AdjustmentPanel
            context="review"
            values={editAdjustments}
            onChange={handleAdjustmentChange}
            onReset={handleResetAdjustments}
            onClose={handleCancelEdit}
            onConfirm={handleConfirmEdit}
            onCancel={handleCancelEdit}
            title="EDIT PHOTO"
            isApplying={isEncoding}
          />
        </div>
      )}

      {/* Frame Selector Panel Overlay in Review */}
      {isFrameOpen && !isEditing && (
        <div
          className="absolute top-16 right-3 sm:right-4 z-30 pointer-events-auto max-h-[80vh] w-80 max-w-[90vw] bg-black/90 border border-gray-800 shadow-scrim backdrop-blur-md animate-in fade-in zoom-in-95 duration-150"
          data-testid="review-frame-container"
        >
          <div className="flex items-center justify-between p-2.5 border-b border-gray-800">
            <span className="font-mono text-xs font-bold text-gray-200">FRAME & VIEWFINDER</span>
            <button
              type="button"
              onClick={() => setIsFrameOpen(false)}
              className="text-gray-400 hover:text-white px-2 py-0.5 cursor-pointer"
            >
              ✕
            </button>
          </div>
          <div className="h-[65vh] overflow-y-auto">
            <FrameSelectorPanel />
          </div>
        </div>
      )}

      {/* Texture & Film Grain Panel Overlay in Review */}
      {isTextureOpen && !isEditing && (
        <div
          className="absolute top-16 right-3 sm:right-4 z-30 pointer-events-auto animate-in fade-in zoom-in-95 duration-150"
          data-testid="review-texture-container"
        >
          <TexturePanel onClose={() => setIsTextureOpen(false)} />
        </div>
      )}

      {/* Export Options Modal / Panel */}
      {isExportMenuOpen && !isEditing && (
        <div
          className="absolute bottom-20 z-30 pointer-events-auto bg-gray-950/95 border border-gray-800 p-3 shadow-scrim backdrop-blur-md animate-in fade-in zoom-in-95 duration-150 font-mono text-xs text-gray-200 max-w-[90vw] w-96"
          data-testid="review-export-options"
        >
          <div className="flex items-center justify-between mb-2 pb-1 border-b border-gray-800">
            <span className="font-bold text-gray-100">EXPORT FORMAT VARIATION</span>
            <button
              type="button"
              onClick={() => setIsExportMenuOpen(false)}
              className="text-gray-400 hover:text-white px-1.5 cursor-pointer"
            >
              ✕
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => { setIsExportMenuOpen(false); handleExportOption('original'); }}
              data-testid="export-opt-original"
              className="p-2 border border-gray-800 hover:border-gray-600 bg-gray-900/60 hover:bg-gray-800 text-left transition-fade-120 cursor-pointer"
            >
              <div className="font-bold text-gray-100">ORIGINAL</div>
              <div className="text-[10px] text-gray-400">Clean crop only</div>
            </button>
            <button
              type="button"
              onClick={() => { setIsExportMenuOpen(false); handleExportOption('frame'); }}
              data-testid="export-opt-frame"
              className="p-2 border border-gray-800 hover:border-gray-600 bg-gray-900/60 hover:bg-gray-800 text-left transition-fade-120 cursor-pointer"
            >
              <div className="font-bold text-amber-300">WITH FRAME</div>
              <div className="text-[10px] text-gray-400">{getFrameDefinition(frameSettings.frameId).name}</div>
            </button>
            <button
              type="button"
              onClick={() => { setIsExportMenuOpen(false); handleExportOption('grain'); }}
              data-testid="export-opt-grain"
              className="p-2 border border-gray-800 hover:border-gray-600 bg-gray-900/60 hover:bg-gray-800 text-left transition-fade-120 cursor-pointer"
            >
              <div className="font-bold text-sky-300">WITH GRAIN</div>
              <div className="text-[10px] text-gray-400">{getGrainPreset(grainSettings.presetId).name} ({grainSettings.density}%)</div>
            </button>
            <button
              type="button"
              onClick={() => { setIsExportMenuOpen(false); handleExportOption('frame_grain'); }}
              data-testid="export-opt-frame-grain"
              className="p-2 border border-amber-500/40 hover:border-amber-400 bg-amber-500/10 hover:bg-amber-500/20 text-left transition-fade-120 cursor-pointer"
            >
              <div className="font-bold text-amber-200">FRAME + GRAIN</div>
              <div className="text-[10px] text-amber-400/80">Both baked</div>
            </button>
          </div>
        </div>
      )}

      {/* Bottom Minimal Action Bar */}
      <footer className="absolute bottom-0 left-0 right-0 pb-safe mb-4 sm:mb-6 px-2 flex items-center justify-center pointer-events-none z-10">
        <nav
          aria-label="Review Actions"
          className="pointer-events-auto flex items-center flex-wrap justify-center gap-1.5 sm:gap-2 bg-gray-950/90 border border-gray-800 p-1.5 backdrop-blur-md shadow-scrim rounded-none"
        >
          {isEditing ? (
            <>
              {/* CANCEL EDIT */}
              <button
                type="button"
                onClick={handleCancelEdit}
                disabled={isEncoding}
                data-testid="review-cancel-edit-btn"
                aria-label="Cancel editing"
                className="px-3.5 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase text-gray-300 hover:text-white border border-transparent hover:border-gray-800 transition-fade-120 cursor-pointer rounded-none disabled:opacity-50"
              >
                CANCEL
              </button>

              {/* RESET ADJUSTMENTS */}
              <button
                type="button"
                onClick={handleResetAdjustments}
                disabled={isEncoding}
                data-testid="review-reset-edit-btn"
                aria-label="Reset adjustments to defaults"
                className="px-3.5 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase text-gray-300 hover:text-white border border-transparent hover:border-gray-800 transition-fade-120 cursor-pointer rounded-none disabled:opacity-50"
              >
                RESET
              </button>

              {/* CONFIRM EDIT */}
              <button
                type="button"
                onClick={handleConfirmEdit}
                disabled={isEncoding}
                data-testid="review-confirm-edit-btn"
                aria-label="Confirm adjustments and re-encode photo"
                className="px-4 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase bg-gray-100 text-gray-950 font-bold hover:bg-white border border-gray-100 transition-fade-120 cursor-pointer rounded-none disabled:opacity-50"
              >
                {isEncoding ? 'APPLYING…' : 'CONFIRM'}
              </button>
            </>
          ) : (
            <>
              {/* RETAKE */}
              <button
                type="button"
                onClick={handleRetake}
                data-testid="review-retake-btn"
                aria-label="Retake photo"
                className="px-3.5 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase text-gray-300 hover:text-white border border-transparent hover:border-gray-800 transition-fade-120 cursor-pointer rounded-none"
              >
                RETAKE
              </button>

              {/* COMPARE (Before/After slider toggle) */}
              {rawUrl && (
                <button
                  type="button"
                  onClick={() => setIsComparing((prev) => !prev)}
                  data-testid="review-compare-btn"
                  aria-label="Toggle raw vs processed comparison slider"
                  aria-pressed={isComparing}
                  className={`px-3.5 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer rounded-none ${
                    isComparing
                      ? 'bg-gray-100 text-gray-950 font-bold border-gray-100'
                      : 'text-gray-300 hover:text-white border-transparent hover:border-gray-800'
                  }`}
                >
                  {isComparing ? 'SPLIT: ON' : 'COMPARE'}
                </button>
              )}

              {/* EDIT/ADJUST */}
              <button
                type="button"
                onClick={handleEdit}
                data-testid="review-edit-btn"
                aria-label="Edit or adjust photo"
                className="px-3.5 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase text-gray-300 hover:text-white border border-transparent hover:border-gray-800 transition-fade-120 cursor-pointer rounded-none"
              >
                EDIT
              </button>

              {/* FRAME (Post-Capture Frame System) */}
              <button
                type="button"
                onClick={() => {
                  setIsFrameOpen((prev) => !prev);
                  setIsTextureOpen(false);
                }}
                data-testid="review-frame-btn"
                aria-label="Open Frame and Viewfinder selections"
                aria-pressed={isFrameOpen}
                className={`px-3.5 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer rounded-none ${
                  isFrameOpen
                    ? 'bg-amber-400 text-gray-950 font-bold border-amber-400'
                    : frameSettings.frameId !== 'none'
                    ? 'text-amber-300 border-amber-500/40 bg-amber-500/10'
                    : 'text-gray-300 hover:text-white border-transparent hover:border-gray-800'
                }`}
              >
                FRAME{frameSettings.frameId !== 'none' ? ` [${getFrameDefinition(frameSettings.frameId).name}]` : ''}
              </button>

              {/* TEXTURE & FILM GRAIN (Post-Capture Texture System) */}
              <button
                type="button"
                onClick={() => {
                  setIsTextureOpen((prev) => !prev);
                  setIsFrameOpen(false);
                }}
                data-testid="review-texture-btn"
                aria-label="Open Grain and Texture adjustments"
                aria-pressed={isTextureOpen}
                className={`px-3.5 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer rounded-none ${
                  isTextureOpen
                    ? 'bg-amber-400 text-gray-950 font-bold border-amber-400'
                    : grainSettings.density > 0
                    ? 'text-amber-300 border-amber-500/40 bg-amber-500/10'
                    : 'text-gray-300 hover:text-white border-transparent hover:border-gray-800'
                }`}
              >
                TEXTURE{grainSettings.density > 0 ? ` [${grainSettings.density}]` : ''}
              </button>

              {/* RESET / RESTORE BUTTONS (Requirement 4) */}
              {frameSettings.frameId !== 'none' && (
                <button
                  type="button"
                  onClick={handleResetFrame}
                  data-testid="review-reset-frame-btn"
                  aria-label="Reset frame style to none"
                  className="px-2.5 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase text-gray-400 hover:text-white border border-transparent hover:border-gray-800 transition-fade-120 cursor-pointer rounded-none"
                >
                  RESET FRAME
                </button>
              )}

              {grainSettings.density > 0 && (
                <button
                  type="button"
                  onClick={handleResetTexture}
                  data-testid="review-reset-texture-btn"
                  aria-label="Reset grain texture to clean"
                  className="px-2.5 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase text-gray-400 hover:text-white border border-transparent hover:border-gray-800 transition-fade-120 cursor-pointer rounded-none"
                >
                  RESET TEXTURE
                </button>
              )}

              {activeColorTreatment !== 'none' && (
                <button
                  type="button"
                  onClick={() => {
                    useColorTreatmentStore.getState().resetColorTreatment();
                    showFeedback('COLOR TREATMENT RESET');
                  }}
                  data-testid="review-reset-color-treatment-btn"
                  aria-label="Reset color treatment"
                  className="px-2.5 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase text-gray-400 hover:text-white border border-transparent hover:border-gray-800 transition-fade-120 cursor-pointer rounded-none"
                >
                  RESET COLOR
                </button>
              )}

              {(frameSettings.frameId !== 'none' || grainSettings.density > 0 || activeColorTreatment !== 'none') && (
                <button
                  type="button"
                  onClick={handleRestoreOriginal}
                  data-testid="review-restore-original-btn"
                  aria-label="Restore pristine capture without frame or grain or treatment"
                  className="px-2.5 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase text-amber-400/90 hover:text-amber-300 border border-transparent hover:border-amber-400/30 transition-fade-120 cursor-pointer rounded-none"
                >
                  RESTORE ORIGINAL
                </button>
              )}

              {/* SAVE TO GALLERY */}
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving || isSaveConfirmed || isExporting}
                data-testid="review-save-btn"
                aria-label="Save photo to gallery"
                className={`px-3.5 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase transition-fade-120 cursor-pointer rounded-none disabled:opacity-75 ${
                  isSaveConfirmed
                    ? 'bg-gray-200 text-gray-950 border border-gray-200 font-bold'
                    : 'text-gray-300 hover:text-white border border-transparent hover:border-gray-800'
                }`}
              >
                {isSaving ? 'SAVING…' : isSaveConfirmed ? '✓ SAVED' : canShare ? 'GALLERY' : 'SAVE'}
              </button>

              {/* EXPORT OPTIONS TOGGLE */}
              <button
                type="button"
                onClick={() => setIsExportMenuOpen((prev) => !prev)}
                data-testid="review-export-btn"
                aria-label="Toggle export format variations menu"
                aria-pressed={isExportMenuOpen}
                className={`px-3 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer rounded-none ${
                  isExportMenuOpen
                    ? 'bg-amber-400 text-black font-bold border-amber-400'
                    : 'text-gray-300 hover:text-white border-transparent hover:border-gray-800'
                }`}
              >
                EXPORT ▾
              </button>

              {/* EXPORT OPTIONS WITH FRAME AND WITHOUT FRAME */}
              {(result.framedBlob || dynamicFramedBlob) && (
                <>
                  <button
                    type="button"
                    onClick={() => handleDownload(true)}
                    disabled={isExporting || isSaving || isSaveConfirmed}
                    data-testid="review-export-frame-btn"
                    aria-label="Export With Frame"
                    className="px-3.5 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase bg-amber-400 text-gray-950 font-bold hover:bg-amber-300 border border-amber-400 transition-fade-120 cursor-pointer rounded-none disabled:opacity-75"
                  >
                    {isExporting ? 'EXPORTING…' : 'EXPORT WITH FRAME'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownload(false)}
                    disabled={isExporting || isSaving || isSaveConfirmed}
                    data-testid="review-export-clean-btn"
                    aria-label="Export Without Frame"
                    className="px-3.5 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase text-gray-300 hover:text-white border border-gray-800 transition-fade-120 cursor-pointer rounded-none disabled:opacity-75"
                  >
                    {isExporting ? 'EXPORTING…' : 'EXPORT WITHOUT FRAME'}
                  </button>
                </>
              )}

              {/* SAVE TO DEVICE / DOWNLOAD */}
              <button
                type="button"
                onClick={() => handleDownload()}
                disabled={isExporting || isSaving || isSaveConfirmed}
                data-testid="review-download-btn"
                aria-label={canShare ? 'Save photo to device' : 'Download full resolution photo'}
                className="px-4 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase bg-gray-100 text-gray-950 font-bold hover:bg-white border border-gray-100 transition-fade-120 cursor-pointer rounded-none disabled:opacity-75"
              >
                {isExporting ? (canShare ? 'SAVING…' : 'DOWNLOADING…') : (canShare ? 'SAVE' : 'DOWNLOAD')}
              </button>
            </>
          )}
        </nav>
      </footer>
    </div>
  );
};
