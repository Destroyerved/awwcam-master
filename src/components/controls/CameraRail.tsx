import { useRef, useEffect, useCallback, type FC } from 'react';
import { useFilterStore } from '../../stores/filterStore';
import { CAMERA_REGISTRY } from '../common/cameraRegistry';

export interface CameraRailProps {
  className?: string;
}

export const CameraRail: FC<CameraRailProps> = ({ className = '' }) => {
  const { activeFilterId, activePhotoModeId, setActiveFilterId, setActivePhotoModeId } = useFilterStore();
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Compute the current active camera from store state
  const activeCameraId = activePhotoModeId && activePhotoModeId !== 'none'
    ? CAMERA_REGISTRY.find(c => c.engineId === activePhotoModeId)?.id
    : CAMERA_REGISTRY.find(c => c.engineId === activeFilterId)?.id || CAMERA_REGISTRY[0].id;

  const handleSelectCamera = useCallback((cameraId: string) => {
    const camera = CAMERA_REGISTRY.find(c => c.id === cameraId);
    if (!camera) return;

    if (camera.type === 'look') {
      setActiveFilterId(camera.engineId);
      setActivePhotoModeId('none');
    } else if (camera.type === 'mode') {
      setActivePhotoModeId(camera.engineId);
      setActiveFilterId('classic');
    }

    const el = document.getElementById(`live-rail-cam-${camera.id}`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [setActiveFilterId, setActivePhotoModeId]);

  // Center active item on mount
  useEffect(() => {
    const el = document.getElementById(`live-rail-cam-${activeCameraId}`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activeCameraId]);

  const activeCamera = CAMERA_REGISTRY.find(c => c.id === activeCameraId);

  return (
    <div className={`w-full flex flex-col items-center select-none ${className}`}>
      {/* Current Camera Name Display */}
      {activeCamera && (
        <div className="mb-2 font-mono text-[10px] sm:text-xs tracking-widest uppercase text-[#F5F5F0] font-bold drop-shadow-md">
          {activeCamera.name}
        </div>
      )}

      {/* Horizontal Rail */}
      <div className="w-full max-w-md px-4 sm:px-8 relative">
        {/* Gradient fades for edges */}
        <div className="absolute left-0 top-0 bottom-0 w-8 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none" />
        <div className="absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none" />
        
        <div
          ref={scrollContainerRef}
          role="tablist"
          aria-label="Camera Rail"
          className="flex items-center gap-2 sm:gap-4 overflow-x-auto snap-x snap-mandatory hide-scrollbar py-2"
        >
          {/* Spacer items to allow centering the first/last elements */}
          <div className="shrink-0 w-[40vw] sm:w-[150px]" aria-hidden="true" />
          
          {CAMERA_REGISTRY.map((camera) => {
            const isSelected = activeCameraId === camera.id;
            return (
              <button
                key={camera.id}
                id={`live-rail-cam-${camera.id}`}
                role="tab"
                aria-selected={isSelected}
                type="button"
                onClick={() => handleSelectCamera(camera.id)}
                className={`snap-center shrink-0 px-2 sm:px-3 py-1.5 transition-all duration-200 font-mono text-[10px] tracking-hud uppercase flex items-center justify-center cursor-pointer ${
                  isSelected
                    ? 'text-[#F5F5F0] font-black scale-110 drop-shadow-md bg-white/10 rounded-sm'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                {camera.shortLabel}
              </button>
            );
          })}
          
          <div className="shrink-0 w-[40vw] sm:w-[150px]" aria-hidden="true" />
        </div>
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
