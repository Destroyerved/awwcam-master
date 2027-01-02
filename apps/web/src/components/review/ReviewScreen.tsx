import { useState, useEffect, useCallback, useRef, type FC } from 'react';
import { useCaptureStore } from '../../stores/captureStore';
import { useFilterStore } from '../../stores/filterStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { getFilterById } from '../../filters/registry';
import { getTintById, DEFAULT_CUSTOM_TINT, getPaletteById, DEFAULT_CUSTOM_PALETTE } from '../../filters/tints';
import { CRT_PHOSPHOR_COLORS } from '../../photoModes/crt';
import { getDepthRampFloats } from '../../photoModes/depthMap';
import { NIGHT_VISION_PHOSPHOR_COLORS } from '../../photoModes/nightVision';
import { applyAdjustments } from '../../filters/applyAdjustments';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';
import { reprocessFrame, type CaptureResult } from '../../capture/capturePipeline';
import { isQuotaExceededError } from '../../storage';
import { useCanvasRevival } from '../../hooks/useCanvasRevival';
import { WebGL2Renderer } from '../../rendering/WebGL2Renderer';
import { Canvas2DFallback } from '../../rendering/Canvas2DFallback';
import { AdjustmentPanel } from '../controls/AdjustmentPanel';
import { ACTION, CHIP, CHIP_ON, FOCUS, Tool } from '../common/PhotoTools';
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
import { frameName } from '../../capture/redevelopPhoto';
import { paperOfCamera } from '../../frames/cameraPaper';
import { getFrameOfPhoto, useFrameOfPhoto } from '../../frames/frameOfPhoto';
import { getGrainPreset } from '../../textures/grainPresets';
import { getDigicamById } from '../../digicams/registry';
import { persistCapture } from '../../capture/persistCapture';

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

  const frameSettings = useFrameOfPhoto();
  const pickedFrameId = useFrameStore((state) => state.settings.frameId);
  const { setFrameId } = useFrameStore();
  const { resetTexture } = useTextureStore();

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [framedUrl, setFramedUrl] = useState<string | null>(null);
  /** The framed picture that was made here, not by the camera */
  const composedUrlRef = useRef<string | null>(null);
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
  const [initialFeedback, setInitialFeedback] = useState<string | null>('Nice shot');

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
  const generation = useCanvasRevival(editCanvasRef, isEditing);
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
    if (pickedFrameId !== 'none') {
      setShowFramedPreview(true);
    }
  }, [pickedFrameId]);

  // Dynamic Photographic Frame Re-Compositing in Review (updates when user selects/modifies frame)
  useEffect(() => {
    if (!result?.blob) {
      setDynamicFramedBlob(null);
      return;
    }

    if (frameSettings.frameId === 'none') {
      setDynamicFramedBlob(null);
      // The frame was taken off, so stop showing it
      setFramedUrl((url) => (url === composedUrlRef.current ? null : url));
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
        composedUrlRef.current = newUrl;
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
  }, [isEditing, generation]);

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
    if ('setDigicamProfile' in renderer) {
      const { activeDigicamId, activeDigicam, digicamSettings } = useDigicamStore.getState();
      renderer.setDigicamProfile(activeDigicamId, digicamSettings, activeDigicam);
      renderer.setPhotoMode(activePhotoModeId);
    }

    const source = rawImage || canvas;
    renderer.render(source);
  }, [
    rawImage,
    activePhotoModeId,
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
  }, [isEditing, renderEditPreview, generation]);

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

  /** Without a frame of your own the photo would end up on the camera's paper again, so take it off there too. */
  const removeFrame = useCallback(() => {
    setFrameId('none');
    if (paperOfCamera(useDigicamStore.getState().activeDigicam)) setShowFramedPreview(false);
  }, [setFrameId]);

  // Reset Frame: removes active frame style
  const handleResetFrame = useCallback(() => {
    removeFrame();
    showFeedback('Frame reset');
  }, [removeFrame, showFeedback]);

  // Reset Texture: resets grain back to Clean (density 0)
  const handleResetTexture = useCallback(() => {
    resetTexture();
    showFeedback('Texture reset');
  }, [resetTexture, showFeedback]);

  // Restore Original: resets frame, texture, color treatment and reverts to clean captured photo
  const handleRestoreOriginal = useCallback(() => {
    removeFrame();
    resetTexture();
    useColorTreatmentStore.getState().resetColorTreatment();
    showFeedback('Original restored');
  }, [removeFrame, resetTexture, showFeedback]);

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
        showFeedback('Save failed');
      } else if (res.method === 'saved_to_gallery') {
        showFeedback('Saved to gallery');
      } else if (res.method === 'shared') {
        if (!res.cancelled) {
          showFeedback('Photo saved');
        }
      } else if (res.method === 'opened_in_tab') {
        showFeedback('Photo opened');
      } else {
        showFeedback('Image downloaded');
      }
    } catch (err) {
      console.error('[Review] Export option failed:', err);
      showFeedback('Export failed');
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
      const currentFrameSettings = getFrameOfPhoto();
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
        showFeedback('Save failed');
      } else if (res.method === 'saved_to_gallery') {
        showFeedback('Saved to gallery');
      } else if (res.method === 'shared') {
        if (!res.cancelled) {
          showFeedback('Photo saved');
        }
      } else if (res.method === 'opened_in_tab') {
        showFeedback('Photo opened');
      } else {
        showFeedback('Image downloaded');
      }
    } catch (err) {
      console.error('[Review] Save photo to device failed:', err);
      showFeedback('Export failed');
    } finally {
      isExportingRef.current = false;
      setIsExporting(false);
    }
  }, [propOnDownload, result, showFeedback, showFramedPreview, dynamicFramedBlob, frameSettings, grainSettings]);

  // 3. SAVE TO GALLERY: Persist photo to IndexedDB with thumbnail generation and trigger background sync
  const handleSave = useCallback(async () => {
    if (propOnSave) {
      setIsSaveConfirmed(true);
      showFeedback('Saved to gallery');
      propOnSave(result || undefined);
      return;
    }

    if (!result?.blob) return;

    setIsSaving(true);
    try {
      const currentFrameSettings = getFrameOfPhoto();
      const isFramed = showFramedPreview && currentFrameSettings.frameId !== 'none';
      // Reuse the framed version already built for the preview when it matches the current frame
      const framedOverride =
        isFramed && dynamicFramedBlob && frameSettings.frameId === currentFrameSettings.frameId
          ? dynamicFramedBlob
          : null;

      await persistCapture(result, { framed: isFramed, framedOverride });

      setIsSaveConfirmed(true);
      showFeedback('Saved to gallery');

      // Seamless return to live camera after brief confirmation
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        setLastCapturedResult(null);
        resetFlow();
      }, 750);
    } catch (err) {
      if (isQuotaExceededError(err)) {
        console.error('[Review] Storage quota exceeded while saving photo:', err);
        showFeedback('Storage full');
      } else {
        console.error('[Review] Save to IndexedDB failed:', err);
        showFeedback('Couldn’t save, try again');
      }
    } finally {
      setIsSaving(false);
    }
  }, [
    propOnSave,
    result,
    showFeedback,
    showFramedPreview,
    dynamicFramedBlob,
    frameSettings,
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
        activeDigicam?.id === activeDigicamId ? activeDigicam : undefined,
        'image/jpeg',
        0.92,
        result.stampedAt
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
      showFeedback('Adjustments applied');
    } catch (err) {
      console.error('[Review] Re-encoding adjustments failed:', err);
      showFeedback('Edit failed');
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

  const pictureUrl = grainedPreviewUrl || (showFramedPreview && framedUrl ? framedUrl : previewUrl) || '';
  const feedback = feedbackMessage || initialFeedback;
  const hasFrame = frameSettings.frameId !== 'none' && (showFramedPreview || pickedFrameId !== 'none');
  const hasTexture = grainSettings.density > 0;
  const hasTreatment = activeColorTreatment !== 'none';
  const hasFramedCopy = Boolean(result.framedBlob || dynamicFramedBlob);
  const isBusy = isExporting || isSaving || isSaveConfirmed;
  const openOnly = (panel: 'frame' | 'texture' | 'export') => {
    setIsFrameOpen((open) => panel === 'frame' && !open);
    setIsTextureOpen((open) => panel === 'texture' && !open);
    setIsExportMenuOpen((open) => panel === 'export' && !open);
  };

  const isSheetOpen = isFrameOpen || isTextureOpen || isExportMenuOpen;

  // On a phone held sideways the photo gets the full height, with the controls beside it
  return (
    <div
      ref={dialogRef}
      data-testid="review-screen"
      role="dialog"
      aria-modal="true"
      aria-label="Photo review"
      tabIndex={-1}
      className={`fixed inset-0 z-40 flex h-dvh-screen min-h-dvh-screen select-none flex-col overflow-hidden bg-background text-foreground outline-none short:grid short:grid-cols-[minmax(0,1fr)_21rem] short:grid-rows-[auto_minmax(0,1fr)_auto] short:pl-[env(safe-area-inset-left)] short:pr-[env(safe-area-inset-right)] ${className}`}
    >
      <header className="z-10 short:col-start-2 short:row-start-1 flex shrink-0 items-center justify-between gap-2 px-3 pb-2 pt-[calc(env(safe-area-inset-top)+0.625rem)]">
        <button
          type="button"
          onClick={isEditing ? handleCancelEdit : handleRetake}
          data-testid="review-top-retake-btn"
          aria-label={isEditing ? 'Cancel adjustments' : 'Discard photo and return to camera'}
          className={CHIP}
        >
          {isEditing ? '✕ Cancel' : '← Retake'}
        </button>

        <div className="flex min-w-0 items-center gap-2">
          {isEditing && (
            <span data-testid="review-edit-badge" className="px-2 text-sm font-semibold text-gray-300">
              Edit mode
            </span>
          )}
          {framedUrl && !isEditing && (
            <button
              type="button"
              onClick={() => setShowFramedPreview((prev) => !prev)}
              data-testid="review-frame-toggle-btn"
              aria-label="Toggle frame preview"
              aria-pressed={showFramedPreview}
              className={`${CHIP} ${showFramedPreview ? CHIP_ON : ''}`}
            >
              {showFramedPreview ? 'Frame: on' : 'Frame: off'}
            </button>
          )}
          <p data-testid="review-metadata" className="truncate px-1 text-[13px] tabular-nums text-gray-400">
            <span>{result.width}×{result.height}</span>
            <span aria-hidden="true"> · </span>
            <span>{aspectRatio}</span>
            <span className="hidden md:inline short:!hidden"> · {result.filename}</span>
          </p>
        </div>
      </header>

      <main className="relative flex min-h-0 flex-1 items-center justify-center px-2 short:col-start-1 short:row-span-full short:row-start-1 short:p-3">
        {isEditing ? (
          <canvas
            key={generation}
            ref={editCanvasRef}
            data-testid="review-edit-canvas"
            className="pointer-events-none h-full w-full select-none object-contain"
          />
        ) : isComparing && rawUrl ? (
          <BeforeAfterSlider rawSrc={rawUrl} processedSrc={pictureUrl} alt={result.filename} />
        ) : (
          <img
            src={pictureUrl}
            alt={`Captured photo ${result.filename}`}
            data-testid="review-image"
            className="pointer-events-none max-h-full max-w-full select-none rounded-3xl object-contain"
          />
        )}

        {feedback && (
          <p
            data-testid="review-feedback"
            role="status"
            className="absolute bottom-4 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-foreground px-4 py-2 text-sm font-bold text-background shadow-scrim-lg"
          >
            {feedback}
          </p>
        )}
      </main>

      {isEditing && (
        <div className={SHEET} data-testid="review-adjustments-container">
          <AdjustmentPanel
            context="review"
            values={editAdjustments}
            onChange={handleAdjustmentChange}
            onReset={handleResetAdjustments}
            title="Edit photo"
            isApplying={isEncoding}
          />
        </div>
      )}

      {isFrameOpen && !isEditing && (
        <div className={SHEET} data-testid="review-frame-container">
          <SheetTitle title="Frames & guides" onClose={() => setIsFrameOpen(false)} />
          <FrameSelectorPanel onPick={(id) => setShowFramedPreview(id !== 'none')} />
        </div>
      )}

      {isTextureOpen && !isEditing && (
        <div className={SHEET} data-testid="review-texture-container">
          <TexturePanel onClose={() => setIsTextureOpen(false)} />
        </div>
      )}

      {isExportMenuOpen && !isEditing && (
        <div className={SHEET} data-testid="review-export-options">
          <SheetTitle title="Save a version" onClose={() => setIsExportMenuOpen(false)} />
          <div className="grid grid-cols-2 gap-2 p-4 pt-0">
            {(
              [
                ['original', 'export-opt-original', 'Original', 'No frame, no grain'],
                ['frame', 'export-opt-frame', 'With frame', frameName(frameSettings.frameId)],
                ['grain', 'export-opt-grain', 'With grain', `${getGrainPreset(grainSettings.presetId).name}, ${grainSettings.density}%`],
                ['frame_grain', 'export-opt-frame-grain', 'Frame + grain', 'Both together'],
              ] as const
            ).map(([option, testId, label, detail]) => (
              <button
                key={option}
                type="button"
                onClick={() => {
                  setIsExportMenuOpen(false);
                  handleExportOption(option);
                }}
                data-testid={testId}
                className="cursor-pointer rounded-2xl bg-gray-800 p-3.5 text-left outline-none transition-colors hover:bg-gray-700 focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span className="block text-sm font-bold text-foreground">{label}</span>
                <span className="mt-0.5 block text-[13px] text-gray-400">{detail}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <footer className="z-10 short:col-start-2 short:row-start-3 shrink-0 px-3 pb-[calc(env(safe-area-inset-bottom)+0.875rem)] pt-2">
        <nav aria-label="Review Actions" className="mx-auto flex w-full max-w-xl flex-col gap-3 short:gap-2">
          {isEditing ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleCancelEdit}
                disabled={isEncoding}
                data-testid="review-cancel-edit-btn"
                aria-label="Cancel editing"
                className={`${ACTION} bg-gray-800 px-5 text-foreground hover:bg-gray-700`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmEdit}
                disabled={isEncoding}
                data-testid="review-confirm-edit-btn"
                aria-label="Confirm adjustments and re-encode photo"
                className={`${ACTION} flex-1 bg-accent-deep text-white hover:brightness-110`}
              >
                {isEncoding ? 'Applying…' : 'Done'}
              </button>
            </div>
          ) : (
            <>
              <div className="flex justify-around sm:justify-center sm:gap-4 short:!justify-between short:!gap-0">
                {rawUrl && (
                  <Tool
                    testId="review-compare-btn"
                    label={isComparing ? 'Split: on' : 'Compare'}
                    ariaLabel="Toggle raw vs processed comparison slider"
                    icon="compare"
                    isOn={isComparing}
                    onClick={() => setIsComparing((prev) => !prev)}
                  />
                )}
                <Tool testId="review-edit-btn" label="Edit" ariaLabel="Edit or adjust photo" icon="edit" onClick={handleEdit} />
                <Tool
                  testId="review-frame-btn"
                  label="Frame"
                  ariaLabel="Open Frame and Viewfinder selections"
                  icon="frame"
                  isOn={isFrameOpen}
                  isUsed={hasFrame}
                  onClick={() => openOnly('frame')}
                />
                <Tool
                  testId="review-texture-btn"
                  label={hasTexture ? `Texture ${grainSettings.density}` : 'Texture'}
                  ariaLabel="Open Grain and Texture adjustments"
                  icon="texture"
                  isOn={isTextureOpen}
                  isUsed={hasTexture}
                  onClick={() => openOnly('texture')}
                />
                <Tool
                  testId="review-export-btn"
                  label="Versions"
                  ariaLabel="Toggle export format variations menu"
                  icon="versions"
                  isOn={isExportMenuOpen}
                  onClick={() => openOnly('export')}
                />
              </div>

              {(hasFrame || hasTexture || hasTreatment || hasFramedCopy) && (
                <div className={`hide-scrollbar flex gap-2 overflow-x-auto sm:justify-center short:!justify-start ${isSheetOpen ? 'short:hidden' : ''}`}>
                  {hasFramedCopy && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDownload(true)}
                        disabled={isBusy}
                        data-testid="review-export-frame-btn"
                        aria-label="Export With Frame"
                        className={CHIP}
                      >
                        With frame
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownload(false)}
                        disabled={isBusy}
                        data-testid="review-export-clean-btn"
                        aria-label="Export Without Frame"
                        className={CHIP}
                      >
                        Without frame
                      </button>
                    </>
                  )}
                  {hasFrame && (
                    <button type="button" onClick={handleResetFrame} data-testid="review-reset-frame-btn" aria-label="Reset frame style to none" className={CHIP}>
                      Remove frame
                    </button>
                  )}
                  {hasTexture && (
                    <button type="button" onClick={handleResetTexture} data-testid="review-reset-texture-btn" aria-label="Reset grain texture to clean" className={CHIP}>
                      Remove texture
                    </button>
                  )}
                  {hasTreatment && (
                    <button
                      type="button"
                      onClick={() => {
                        useColorTreatmentStore.getState().resetColorTreatment();
                        showFeedback('Color treatment removed');
                      }}
                      data-testid="review-reset-color-treatment-btn"
                      aria-label="Reset color treatment"
                      className={CHIP}
                    >
                      Remove color
                    </button>
                  )}
                  {(hasFrame || hasTexture || hasTreatment) && (
                    <button
                      type="button"
                      onClick={handleRestoreOriginal}
                      data-testid="review-restore-original-btn"
                      aria-label="Restore pristine capture without frame or grain or treatment"
                      className={CHIP}
                    >
                      Start over
                    </button>
                  )}
                </div>
              )}

              <div className={`flex gap-2 ${isSheetOpen ? 'short:hidden' : ''}`}>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isBusy}
                  data-testid="review-save-btn"
                  aria-label="Save photo to gallery"
                  className={`${ACTION} flex-1 ${isSaveConfirmed ? 'bg-blush text-ink' : 'bg-gray-800 text-foreground hover:bg-gray-700'}`}
                >
                  {isSaving ? 'Saving…' : isSaveConfirmed ? '✓ Saved' : 'Keep in gallery'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload()}
                  disabled={isBusy}
                  data-testid="review-download-btn"
                  aria-label={canShare ? 'Save photo to device' : 'Download full resolution photo'}
                  className={`${ACTION} flex-1 bg-accent-deep text-white hover:brightness-110`}
                >
                  {canShare ? (isExporting ? 'Saving…' : 'Save or share') : isExporting ? 'Downloading…' : 'Download'}
                </button>
              </div>
            </>
          )}
        </nav>
      </footer>
    </div>
  );
};

/** Sits between the picture and the buttons on a phone, beside the picture on wider screens */
const SHEET =
  'z-30 max-h-[44dvh] shrink-0 overflow-y-auto rounded-t-3xl bg-surface sm:absolute sm:right-4 sm:top-16 sm:max-h-[calc(100dvh-14rem)] sm:w-96 sm:rounded-3xl sm:shadow-scrim-lg short:!static short:col-start-2 short:row-start-2 short:!max-h-none short:!w-auto short:mx-3 short:min-h-0';

const SheetTitle: FC<{ title: string; onClose: () => void }> = ({ title, onClose }) => (
  <div className="flex items-center justify-between py-2 pl-5 pr-2">
    <h2 className="font-display text-base font-bold">{title}</h2>
    <button
      type="button"
      onClick={onClose}
      aria-label="Close"
      className={`h-11 w-11 cursor-pointer rounded-full text-gray-400 hover:text-white ${FOCUS}`}
    >
      ✕
    </button>
  </div>
);
