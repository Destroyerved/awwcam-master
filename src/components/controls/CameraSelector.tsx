import { FC, useRef, useEffect, useCallback } from 'react';
import { CAMERA_REGISTRY } from '../common/cameraRegistry';
import { useFilterStore } from '../../stores/filterStore';

export interface CameraSelectorProps {
  className?: string;
  onCameraChange?: (cameraId: string) => void;
}

export const CameraSelector: FC<CameraSelectorProps> = ({
  className = '',
  onCameraChange,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Derive active camera from stores
  const activeFilterId = useFilterStore((state) => state.activeFilterId);
  const activePhotoModeId = useFilterStore((state) => state.activePhotoModeId);

  // Find which camera definition matches our current engine state
  let activeCameraId = CAMERA_REGISTRY[0].id; // Default classic
  
  if (activePhotoModeId && activePhotoModeId !== 'none') {
    const matchedMode = CAMERA_REGISTRY.find((c) => c.type === 'mode' && c.engineId === activePhotoModeId);
    if (matchedMode) {
      activeCameraId = matchedMode.id;
    }
  } else if (activeFilterId && activeFilterId !== 'none') {
    const matchedLook = CAMERA_REGISTRY.find((c) => c.type === 'look' && c.engineId === activeFilterId);
    if (matchedLook) {
      activeCameraId = matchedLook.id;
    }
  }

  const handleSelectCamera = useCallback((cameraId: string) => {
    const camera = CAMERA_REGISTRY.find((c) => c.id === cameraId);
    if (!camera) return;

    if (camera.type === 'look') {
      useFilterStore.getState().setActiveFilterId(camera.engineId as any);
      useFilterStore.getState().setActivePhotoModeId('none' as any);
    } else {
      useFilterStore.getState().setActivePhotoModeId(camera.engineId as any);
      useFilterStore.getState().setActiveFilterId('none' as any);
    }

    onCameraChange?.(cameraId);

    // Scroll into view safely
    const el = document.getElementById(`live-cam-${camera.id}`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [onCameraChange]);

  // Center the active camera on mount or change
  useEffect(() => {
    const el = document.getElementById(`live-cam-${activeCameraId}`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activeCameraId]);

  return (
    <div
      data-testid="camera-selector-rail"
      className={`w-full flex items-center justify-center relative select-none ${className}`}
    >
      <div 
        ref={scrollContainerRef}
        role="tablist"
        aria-label="Camera Selector Rail"
        className="flex items-center gap-2 sm:gap-4 overflow-x-auto snap-x snap-mandatory hide-scrollbar px-[40vw] sm:px-[45vw] w-full py-1"
        style={{ scrollBehavior: 'smooth' }}
      >
        {CAMERA_REGISTRY.map((camera) => {
          const isSelected = activeCameraId === camera.id;
          return (
            <button
              key={camera.id}
              id={`live-cam-${camera.id}`}
              role="tab"
              aria-selected={isSelected}
              data-testid={`camera-select-btn-${camera.id}`}
              type="button"
              onClick={() => handleSelectCamera(camera.id)}
              className={`snap-center shrink-0 px-3 sm:px-4 py-1.5 transition-all duration-150 cursor-pointer font-mono text-[10px] sm:text-xs tracking-hud uppercase flex flex-col items-center gap-1 outline-none ${
                isSelected 
                  ? 'text-[#F5F5F0] font-black scale-110' 
                  : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              <div className="flex items-center justify-center h-3">
                <span
                  className={`w-1.5 h-1.5 rounded-full transition-all duration-150 ${
                    isSelected ? 'bg-[#E8492A] opacity-100 scale-100' : 'opacity-0 scale-0'
                  }`}
                />
              </div>
              <span className="whitespace-nowrap">{camera.shortLabel}</span>
            </button>
          );
        })}
      </div>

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
