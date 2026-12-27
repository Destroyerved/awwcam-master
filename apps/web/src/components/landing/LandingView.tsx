import { useState, useEffect, useCallback, type FC } from 'react';
import { useFilterStore } from '../../stores/filterStore';
import { useUIStore } from '../../stores/uiStore';
import { DEFAULT_FILTER_ID } from '../../filters/registry';
import { ACTION, CHIP, CHIP_ON, FOCUS } from '../common/PhotoTools';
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
      useFilterStore.getState().setActiveFilterId(DEFAULT_FILTER_ID);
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
      className={`safe-pt safe-pb mx-auto flex h-full min-h-[34rem] w-full max-w-5xl select-none flex-col bg-background text-foreground transition-opacity duration-300 ${
        isTransitioning || !hasBooted ? 'opacity-0' : 'opacity-100'
      } ${className}`}
    >
      {/* Hidden button for test compatibility */}
      <button type="button" data-testid="awakening-skip-btn" className="sr-only" onClick={() => setHasBooted(true)}>
        Skip
      </button>

      <header className="flex shrink-0 items-center justify-between px-5 py-4">
        <h1 className="font-display text-lg font-bold">awwcam</h1>
        <nav className="flex gap-2">
          <button type="button" onClick={handleOpenGallery} data-testid="landing-gallery-btn" className={CHIP}>
            Gallery
          </button>
          <button type="button" onClick={() => onEnterCamera()} data-testid="landing-camera-btn" className={CHIP}>
            Back to camera
          </button>
        </nav>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-5 px-5 sm:flex-row sm:items-center sm:gap-10">
        <CameraPreviewVisual
          camera={selectedCamera}
          className="min-h-0 w-full flex-1 rounded-3xl bg-surface sm:h-full sm:max-h-[40rem]"
        />
        <div className="shrink-0 sm:flex-1">
          <span data-testid="selected-camera-category" className="text-sm font-semibold text-accent">
            {selectedCamera.category}
          </span>
          <h2 data-testid="selected-camera-title" className="font-display text-3xl font-bold leading-tight sm:text-5xl">
            {selectedCamera.name}
          </h2>
          <p className="mt-2 max-w-sm text-base text-gray-300">{selectedCamera.description}</p>
          <button
            type="button"
            data-testid="hero-enter-camera-btn"
            onClick={() => handleEnterCamera()}
            className={`${ACTION} mt-5 w-full bg-accent-deep px-10 text-white hover:brightness-110 sm:w-auto`}
          >
            Shoot with it
          </button>
        </div>
      </main>

      <footer className="shrink-0 py-4">
        <div role="tablist" aria-label="Effects" className="hide-scrollbar flex gap-2 overflow-x-auto px-5">
          {CAMERA_REGISTRY.map((camera) => (
            <button
              key={camera.id}
              id={`rail-cam-${camera.id}`}
              data-testid={`cam-${camera.id}`}
              role="tab"
              aria-selected={selectedCameraId === camera.id}
              type="button"
              onClick={() => handleSelectCamera(camera.id)}
              className={`${CHIP} ${FOCUS} ${selectedCameraId === camera.id ? CHIP_ON : ''}`}
            >
              {camera.shortLabel}
            </button>
          ))}
        </div>
      </footer>
    </div>
  );
};
