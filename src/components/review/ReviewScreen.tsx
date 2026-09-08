import { useState, useEffect, useCallback, type FC } from 'react';
import { useCaptureStore } from '../../stores/captureStore';
import type { CaptureResult } from '../../capture/capturePipeline';
import { BeforeAfterSlider } from './BeforeAfterSlider';

export interface ReviewScreenProps {
  captureResult?: CaptureResult | null;
  onRetake?: () => void;
  onSave?: () => void;
  onDownload?: () => void;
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
  const result = propResult ?? lastCapturedResult;

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rawUrl, setRawUrl] = useState<string | null>(null);
  const [isComparing, setIsComparing] = useState(initialComparing);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Manage object URL lifecycle strictly for both processed and raw frames
  useEffect(() => {
    if (!result?.blob) {
      setPreviewUrl(null);
      setRawUrl(null);
      return;
    }

    const procUrl = URL.createObjectURL(result.blob);
    setPreviewUrl(procUrl);

    let rawBlobUrl: string | null = null;
    if (result.rawBlob) {
      rawBlobUrl = URL.createObjectURL(result.rawBlob);
      setRawUrl(rawBlobUrl);
    } else {
      setRawUrl(null);
    }

    return () => {
      URL.revokeObjectURL(procUrl);
      if (rawBlobUrl) {
        URL.revokeObjectURL(rawBlobUrl);
      }
    };
  }, [result?.blob, result?.rawBlob]);

  const showFeedback = useCallback((msg: string) => {
    setFeedbackMessage(msg);
    const timer = setTimeout(() => {
      setFeedbackMessage(null);
    }, 2400);
    return () => clearTimeout(timer);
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

  // 2. DOWNLOAD: Object URL + temporary anchor tag + generated filename, then revoke
  const handleDownload = useCallback(() => {
    if (propOnDownload) {
      propOnDownload();
      return;
    }

    if (!result?.blob) return;

    const downloadUrl = URL.createObjectURL(result.blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = result.filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();

    requestAnimationFrame(() => {
      if (document.body.contains(a)) {
        document.body.removeChild(a);
      }
      URL.revokeObjectURL(downloadUrl);
    });

    showFeedback('IMAGE DOWNLOADED');
  }, [propOnDownload, result, showFeedback]);

  // 3. SAVE: Placeholder call for future storage/IndexedDB
  const handleSave = useCallback(() => {
    if (propOnSave) {
      propOnSave();
    } else {
      console.log(`[Review] SAVE: Photo ${result?.filename} saved to queue`);
      showFeedback('SAVED TO STORAGE (STUB)');
    }
  }, [propOnSave, result, showFeedback]);

  // 4. EDIT/ADJUST: Placeholder navigation
  const handleEdit = useCallback(() => {
    if (propOnEdit) {
      propOnEdit();
    } else {
      console.log(`[Review] EDIT: Navigating to adjustments for ${result?.filename}`);
      showFeedback('EDIT / ADJUST MODE (STUB)');
    }
  }, [propOnEdit, result, showFeedback]);

  if (!result || !previewUrl) {
    return null;
  }

  return (
    <div
      data-testid="review-screen"
      role="dialog"
      aria-label="Photo review"
      className={`fixed inset-0 z-40 bg-black flex flex-col justify-between select-none overflow-hidden ${className}`}
    >
      {/* Top Minimal Chrome: Retake button + Metadata */}
      <header className="absolute top-0 left-0 right-0 p-safe pt-4 px-4 flex items-center justify-between pointer-events-none z-10">
        <button
          type="button"
          onClick={handleRetake}
          data-testid="review-top-retake-btn"
          aria-label="Discard photo and return to camera"
          className="pointer-events-auto bg-gray-950/85 border border-gray-800 px-3 py-1.5 backdrop-blur-sm shadow-scrim hud-label text-xs tracking-hud text-gray-200 hover:text-white transition-fade-120 cursor-pointer rounded-none"
        >
          ← RETAKE
        </button>

        <div className="pointer-events-auto flex items-center space-x-2">
          {feedbackMessage && (
            <span
              data-testid="review-feedback"
              className="bg-accent/20 border border-accent text-accent px-2.5 py-1 hud-label text-xs tracking-hud animate-in fade-in duration-150"
            >
              {feedbackMessage}
            </span>
          )}

          <div
            data-testid="review-metadata"
            className="bg-gray-950/85 border border-gray-800 px-3 py-1.5 backdrop-blur-sm shadow-scrim font-tabular text-xs text-gray-300 hud-label tracking-hud"
          >
            <span className="text-gray-100">{result.width}×{result.height}</span>
            <span className="text-gray-500 mx-1.5">|</span>
            <span className="text-gray-200">{aspectRatio}</span>
            <span className="text-gray-500 mx-1.5 hidden sm:inline">|</span>
            <span className="text-gray-400 hidden sm:inline">{result.filename}</span>
          </div>
        </div>
      </header>

      {/* Center Viewport: Full-Bleed Image or Interactive BeforeAfterSlider */}
      <main className="relative w-full h-full flex items-center justify-center overflow-hidden bg-[#0A0A0A]">
        {isComparing && rawUrl ? (
          <BeforeAfterSlider
            rawSrc={rawUrl}
            processedSrc={previewUrl}
            alt={result.filename}
          />
        ) : (
          <img
            src={previewUrl}
            alt={`Captured photo ${result.filename}`}
            data-testid="review-image"
            className="w-full h-full object-contain select-none pointer-events-none"
          />
        )}
      </main>

      {/* Bottom Minimal Action Bar */}
      <footer className="absolute bottom-0 left-0 right-0 pb-safe mb-6 flex items-center justify-center pointer-events-none z-10">
        <nav
          aria-label="Review Actions"
          className="pointer-events-auto flex items-center space-x-2 bg-gray-950/90 border border-gray-800 p-1.5 backdrop-blur-md shadow-scrim rounded-none"
        >
          {/* RETAKE */}
          <button
            type="button"
            onClick={handleRetake}
            data-testid="review-retake-btn"
            aria-label="Retake photo"
            className="px-3.5 py-2 hud-label text-xs tracking-hud uppercase text-gray-300 hover:text-white border border-transparent hover:border-gray-800 transition-fade-120 cursor-pointer rounded-none"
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
              className={`px-3.5 py-2 hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer rounded-none ${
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
            className="px-3.5 py-2 hud-label text-xs tracking-hud uppercase text-gray-300 hover:text-white border border-transparent hover:border-gray-800 transition-fade-120 cursor-pointer rounded-none"
          >
            EDIT
          </button>

          {/* SAVE */}
          <button
            type="button"
            onClick={handleSave}
            data-testid="review-save-btn"
            aria-label="Save photo"
            className="px-3.5 py-2 hud-label text-xs tracking-hud uppercase text-gray-300 hover:text-white border border-transparent hover:border-gray-800 transition-fade-120 cursor-pointer rounded-none"
          >
            SAVE
          </button>

          {/* DOWNLOAD */}
          <button
            type="button"
            onClick={handleDownload}
            data-testid="review-download-btn"
            aria-label="Download full resolution photo"
            className="px-4 py-2 hud-label text-xs tracking-hud uppercase bg-gray-100 text-gray-950 font-bold hover:bg-white border border-gray-100 transition-fade-120 cursor-pointer rounded-none"
          >
            DOWNLOAD
          </button>
        </nav>
      </footer>
    </div>
  );
};
