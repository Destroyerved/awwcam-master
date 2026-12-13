import { useEffect, useRef, type FC } from 'react';
import { DIGICAM_REGISTRY } from '../../digicams/registry';
import { useDigicamStore } from '../../stores/digicamStore';
import { useUIStore } from '../../stores/uiStore';
import { useRecordingStore } from '../../stores/recordingStore';
import { DigicamPreview } from '../digicams/DigicamPreviews';

/**
 * Swipeable row of cameras (digital compacts and film stocks) above the shutter: tap one to
 * shoot with its look. The EFFECTS button opens the full tools sheet (filters, photo modes,
 * frames, adjustments).
 */
export const CameraStrip: FC<{ className?: string }> = ({ className = '' }) => {
  const activeDigicamId = useDigicamStore((state) => state.activeDigicamId);
  const setActiveDigicamId = useDigicamStore((state) => state.setActiveDigicamId);
  const setActiveSidebar = useUIStore((state) => state.setActiveSidebar);
  const recording = useRecordingStore((state) => state.status !== 'idle');
  const listRef = useRef<HTMLDivElement>(null);

  // Keep the chosen camera in view, also after it was picked from the tools sheet
  useEffect(() => {
    const chip = listRef.current?.querySelector<HTMLElement>(`[data-camera-id="${activeDigicamId}"]`);
    chip?.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [activeDigicamId]);

  return (
    <div className={`flex w-full items-center gap-2 ${className}`} data-testid="camera-strip">
      <button
        type="button"
        onClick={() => setActiveSidebar('filters')}
        data-testid="open-tools-btn"
        aria-label="Effects: filters, photo modes, frames and adjustments"
        className="ml-3 flex h-[3.25rem] w-12 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl bg-black/55 text-white backdrop-blur-md hover:bg-black/70"
      >
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3" />
          <circle cx="4" cy="12" r="2" />
          <circle cx="12" cy="10" r="2" />
          <circle cx="20" cy="14" r="2" />
        </svg>
        <span className="font-mono text-[8px] font-bold tracking-wider">EFFECTS</span>
      </button>

      <div
        ref={listRef}
        role="radiogroup"
        aria-label="Camera look"
        className="hide-scrollbar flex flex-1 snap-x gap-2 overflow-x-auto pr-3 py-1"
      >
        {DIGICAM_REGISTRY.map((camera) => {
          const selected = camera.id === activeDigicamId;
          return (
            <button
              key={camera.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={camera.name}
              disabled={recording && !selected}
              data-camera-id={camera.id}
              data-testid={`strip-camera-${camera.id}`}
              onClick={() => setActiveDigicamId(camera.id)}
              className="flex shrink-0 snap-center flex-col items-center gap-1 disabled:opacity-40"
            >
              <span
                className={`block overflow-hidden rounded-lg transition-transform ${
                  selected ? 'scale-105 ring-2 ring-amber-400' : 'opacity-85'
                }`}
              >
                <DigicamPreview id={camera.id} isSelected={selected} />
              </span>
              <span
                className={`max-w-[4.5rem] truncate font-mono text-[9px] font-bold tracking-wide drop-shadow ${
                  selected ? 'text-amber-300' : 'text-white/80'
                }`}
              >
                {camera.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
