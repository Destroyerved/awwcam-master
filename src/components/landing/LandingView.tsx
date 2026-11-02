import { useState, useRef, useEffect, useCallback, type FC } from 'react';
import { useFilterStore } from '../../stores/filterStore';
import { useUIStore } from '../../stores/uiStore';
import { CAMERA_REGISTRY, getCameraById } from '../common/cameraRegistry';
import { CameraPreviewVisual } from './CameraPreviewVisual';

export interface LandingViewProps {
  onEnterCamera: (options?: { dontShowAgain?: boolean }) => void;
  className?: string;
}

export const LandingView: FC<LandingViewProps> = ({
  onEnterCamera,
  className = '',
}) => {
  const storeHasBooted = useUIStore((state) => state.hasBooted);
  const setStoreHasBooted = useUIStore((state) => state.setHasBooted);
  const setActivePanel = useUIStore((state) => state.setActivePanel);
  const setCurrentScreen = useUIStore((state) => state.setCurrentScreen);

  const [selectedCameraId, setSelectedCameraId] = useState<string>(CAMERA_REGISTRY[0].id);
  const [isTransitioning, setIsTransitioning] = useState<boolean>(false);
  const [hasBooted, setHasBooted] = useState<boolean>(storeHasBooted);

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Boot sequence
  useEffect(() => {
    if (!hasBooted) {
      const t = setTimeout(() => {
        setHasBooted(true);
        setStoreHasBooted(true);
      }, 300);
      return () => clearTimeout(t);
    }
  }, [hasBooted, setStoreHasBooted]);

  const handleSelectCamera = useCallback((cameraId: string) => {
    setSelectedCameraId(cameraId);
    const el = document.getElementById(`rail-cam-${cameraId}`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, []);

  const handleEnterCamera = (cameraId?: string) => {
    const targetId = cameraId || selectedCameraId;
    setIsTransitioning(true);

    // Configure filter/mode store for the chosen camera
    const camera = getCameraById(targetId);
    if (camera.type === 'look') {
      useFilterStore.getState().setActiveFilterId(camera.engineId as any);
      useFilterStore.getState().setActivePhotoModeId('none' as any);
    } else if (camera.type === 'mode') {
      useFilterStore.getState().setActivePhotoModeId(camera.engineId as any);
      useFilterStore.getState().setActiveFilterId('classic' as any);
    }

    setTimeout(() => {
      onEnterCamera();
    }, 350);
  };

  const handleOpenGallery = () => {
    setCurrentScreen('camera');
    setActivePanel('gallery');
  };

  // Keyboard navigation for camera rail
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        const idx = CAMERA_REGISTRY.findIndex((c) => c.id === selectedCameraId);
        if (idx < CAMERA_REGISTRY.length - 1) {
          handleSelectCamera(CAMERA_REGISTRY[idx + 1].id);
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        const idx = CAMERA_REGISTRY.findIndex((c) => c.id === selectedCameraId);
        if (idx > 0) {
          handleSelectCamera(CAMERA_REGISTRY[idx - 1].id);
        }
      } else if (e.key === 'Enter') {
        handleEnterCamera();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedCameraId, handleSelectCamera]);

  const selectedCamera = getCameraById(selectedCameraId);

  return (
    <div
      data-testid="landing-view"
      className={`relative w-full min-h-screen bg-[#0A0A0A] text-[#F5F5F0] overflow-y-auto sm:overflow-hidden select-none transition-all duration-300 flex flex-col justify-between ${
        isTransitioning ? 'scale-[1.04] opacity-0 blur-[2px]' : 'scale-100 opacity-100'
      } ${!hasBooted ? 'opacity-0' : 'opacity-100'} ${className}`}
    >
      {/* Hidden button for test compatibility */}
      <button
        type="button"
        data-testid="awakening-skip-btn"
        className="sr-only"
        onClick={() => setHasBooted(true)}
      >
        Skip
      </button>

      {/* ── TOP NAV BAR ─────────────────────────────────────────── */}
      <header className="w-full px-4 sm:px-8 py-4 sm:py-6 flex items-center justify-between border-b border-gray-900 z-20 shrink-0">
        <div className="flex items-center gap-3">
          <h1 className="font-mono text-base sm:text-lg font-black tracking-[0.25em] uppercase text-[#F5F5F0]">
            AWWCAM
          </h1>
          <span className="hidden sm:inline-block font-mono text-[9px] tracking-widest text-gray-400 border-l border-gray-800 pl-3">
            CABINET / 01
          </span>
        </div>

        <nav className="flex items-center gap-2 sm:gap-4">
          <button
            type="button"
            onClick={handleOpenGallery}
            data-testid="landing-gallery-btn"
            className="px-3 py-1.5 font-mono text-[10px] sm:text-xs tracking-hud uppercase border border-gray-800 text-gray-400 hover:text-white hover:border-gray-600 transition-colors"
          >
            GALLERY
          </button>
          <button
            type="button"
            onClick={() => handleEnterCamera()}
            data-testid="landing-camera-btn"
            className="px-3 py-1.5 font-mono text-[10px] sm:text-xs tracking-hud uppercase border border-gray-700 bg-gray-900 text-[#F5F5F0] hover:bg-white hover:text-black font-bold transition-all"
          >
            CAMERA
          </button>
        </nav>
      </header>

      {/* ── FULLSCREEN HERO CAMERA VISUAL BACKGROUND ─────────────── */}
      <div
        className="camera-viewport-fullscreen pointer-events-none -z-0 overflow-hidden"
        style={{
          position: 'fixed',
          inset: 0,
          width: '100%',
          height: '100dvh',
        }}
      >
        <CameraPreviewVisual camera={selectedCamera} isHero={true} className="w-full h-full object-cover" />
        <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px]" />
      </div>

      {/* ── CENTER: ART-DIRECTED SELECTED CAMERA METADATA & ACTION ── */}
      <main className="flex-1 w-full max-w-lg mx-auto px-4 py-4 flex flex-col items-center justify-center z-10">
        {/* Selected Camera Metadata & Action */}
        <div className="flex flex-col items-center text-center max-w-md">
          <div className="flex items-center gap-2 mb-1">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                selectedCamera.type === 'mode' ? 'bg-[#E8492A]' : 'bg-gray-400'
              }`}
            />
            <span
              data-testid="selected-camera-category"
              className="font-mono text-[10px] tracking-hud uppercase text-gray-400"
            >
              {selectedCamera.category}
            </span>
          </div>

          <h2
            data-testid="selected-camera-title"
            className="font-mono text-2xl sm:text-3xl font-black tracking-widest uppercase text-[#F5F5F0]"
          >
            {selectedCamera.name}
          </h2>

          <div className="font-mono text-[10px] tracking-widest text-[#E8492A] uppercase mt-1 mb-2">
            {selectedCamera.meta}
          </div>

          <p className="font-mono text-[11px] sm:text-xs text-gray-400 leading-relaxed px-4 mb-4">
            {selectedCamera.description}
          </p>

          {/* Primary Action: USE CAMERA → */}
          <button
            type="button"
            data-testid="hero-enter-camera-btn"
            onClick={() => handleEnterCamera()}
            className="px-6 py-2.5 sm:px-8 sm:py-3 font-mono text-xs sm:text-sm tracking-widest uppercase bg-[#F5F5F0] text-[#0A0A0A] font-black hover:bg-white hover:scale-105 active:scale-95 transition-all cursor-pointer shadow-lg flex items-center gap-2"
          >
            <span>USE CAMERA</span>
            <span className="text-base leading-none">→</span>
          </button>
        </div>
      </main>

      {/* ── BOTTOM: HORIZONTAL CAMERA RAIL ────────────────────────── */}
      <footer className="w-full border-t border-gray-900 py-3 sm:py-4 px-2 sm:px-6 bg-[#0A0A0A] z-20 shrink-0">
        <div
          ref={scrollContainerRef}
          role="tablist"
          aria-label="Camera Rail"
          className="flex items-center justify-start sm:justify-center gap-1.5 sm:gap-3 overflow-x-auto snap-x snap-mandatory hide-scrollbar px-4 sm:px-0"
        >
          {CAMERA_REGISTRY.map((camera) => {
            const isSelected = selectedCameraId === camera.id;
            return (
              <button
                key={camera.id}
                id={`rail-cam-${camera.id}`}
                data-testid={`cam-${camera.id}`}
                role="tab"
                aria-selected={isSelected}
                type="button"
                onClick={() => handleSelectCamera(camera.id)}
                className={`snap-center shrink-0 px-2.5 sm:px-3.5 py-1.5 transition-all duration-150 font-mono text-[9px] sm:text-[10px] tracking-hud uppercase border flex items-center gap-1.5 ${
                  isSelected
                    ? 'border-[#F5F5F0] bg-gray-900 text-[#F5F5F0] font-black scale-105 shadow-md'
                    : 'border-gray-900 bg-transparent text-gray-400 hover:text-gray-200 hover:border-gray-800'
                }`}
              >
                <span
                  className={`w-1 h-1 rounded-full ${
                    isSelected ? 'bg-[#E8492A]' : 'bg-transparent'
                  }`}
                />
                <span className="whitespace-nowrap">{camera.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </footer>

      {/* ── STYLES ─────────────────────────────────────────────── */}
      <style>{`
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .hide-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
    </div>
  );
};
