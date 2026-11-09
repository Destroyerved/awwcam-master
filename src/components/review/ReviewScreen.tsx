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

  const result = propResult ?? lastCapturedResult;

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [framedUrl, setFramedUrl] = useState<string | null>(null);
  const [showFramedPreview, setShowFramedPreview] = useState(true);
  const [rawUrl, setRawUrl] = useState<string | null>(null);
  const [rawImage, setRawImage] = useState<HTMLImageElement | null>(null);

  const [isTextureOpen, setIsTextureOpen] = useState(false);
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

  // Live Texture / Film Grain Preview Generator (Debounced & GPU accelerated)
  useEffect(() => {
    if (grainSettings.density <= 0 || grainSettings.presetId === 'clean') {
      if (grainedPreviewUrl) {
        URL.revokeObjectURL(grainedPreviewUrl);
        setGrainedPreviewUrl(null);
      }
      return;
    }

    const baseBlob = (showFramedPreview && result?.framedBlob) ? result.framedBlob : result?.blob;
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
  }, [grainSettings, result, showFramedPreview]);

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
      paletteStrength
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
      const useFrame = forcedFrameChoice !== undefined ? forcedFrameChoice : (showFramedPreview && Boolean(result.framedBlob));
      let blobToSave = (useFrame && result.framedBlob) ? result.framedBlob : result.blob;

      // If Grain Texture is active, bake grain into the export at native capture resolution
      if (grainSettings.density > 0 && grainSettings.presetId !== 'clean') {
        const w = (useFrame && result.framedWidth) ? result.framedWidth : result.width;
        const h = (useFrame && result.framedHeight) ? result.framedHeight : result.height;
        blobToSave = await bakeGrainIntoBlob(blobToSave, grainSettings, w, h);
      }

      const exportFilename = (useFrame && result.framedBlob && !result.filename.includes('_framed'))
        ? result.filename.replace(/\.jpg$/, '_framed.jpg')
        : result.filename;

      const res = await savePhotoToDevice({
        blob: blobToSave,
        filename: exportFilename,
        title: exportFilename,
      });

      if (res.method === 'shared') {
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
  }, [propOnDownload, result, showFeedback, showFramedPreview, grainSettings]);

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
      const useFramed = showFramedPreview && Boolean(result.framedBlob);
      let blobToSave = (useFramed && result.framedBlob) ? result.framedBlob : result.blob;
      const widthToSave = (useFramed && result.framedWidth) ? result.framedWidth : result.width;
      const heightToSave = (useFramed && result.framedHeight) ? result.framedHeight : result.height;

      // If Grain Texture is active, bake grain into the saved gallery photo
      if (grainSettings.density > 0 && grainSettings.presetId !== 'clean') {
        blobToSave = await bakeGrainIntoBlob(blobToSave, grainSettings, widthToSave, heightToSave);
      }

      const saved = await photoRepository.savePhoto({
        blob: blobToSave,
        filterId: activeFilterId,
        adjustments: adjustmentOverrides,
        aspectRatio,
        width: widthToSave,
        height: heightToSave,
        filename: result.filename,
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
    adjustmentOverrides,
    aspectRatio,
    showFeedback,
    showFramedPreview,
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
        paletteStrength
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

      const { activeDigicamId, digicamSettings } = useDigicamStore.getState();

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
        digicamSettings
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

      {/* Texture & Film Grain Panel Overlay in Review */}
      {isTextureOpen && !isEditing && (
        <div
          className="absolute top-16 right-3 sm:right-4 z-30 pointer-events-auto animate-in fade-in zoom-in-95 duration-150"
          data-testid="review-texture-container"
        >
          <TexturePanel onClose={() => setIsTextureOpen(false)} />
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

              {/* TEXTURE & FILM GRAIN (Post-Capture Texture System) */}
              <button
                type="button"
                onClick={() => setIsTextureOpen((prev) => !prev)}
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

              {/* EXPORT OPTIONS WITH FRAME AND WITHOUT FRAME */}
              {result.framedBlob && (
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
