import type { FC } from 'react';

export interface EmptyStateProps {
  onCapture?: () => void;
  className?: string;
}

export const EmptyState: FC<EmptyStateProps> = ({ onCapture, className = '' }) => {
  return (
    <div
      data-testid="gallery-empty-state"
      className={`flex flex-col items-center justify-center text-center p-8 max-w-md mx-auto my-auto select-none ${className}`}
    >
      {/* Viewfinder / Aperture Icon Graphic */}
      <div className="relative w-24 h-24 mb-6 flex items-center justify-center border border-gray-800 bg-gray-950/60 rounded-full shadow-scrim">
        <svg
          className="w-10 h-10 text-gray-500"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
          <circle cx="12" cy="13" r="4" />
        </svg>

        {/* Decorative HUD Framing Corners */}
        <span className="absolute -top-1 -left-1 w-2.5 h-2.5 border-t-2 border-l-2 border-gray-600" />
        <span className="absolute -top-1 -right-1 w-2.5 h-2.5 border-t-2 border-r-2 border-gray-600" />
        <span className="absolute -bottom-1 -left-1 w-2.5 h-2.5 border-b-2 border-l-2 border-gray-600" />
        <span className="absolute -bottom-1 -right-1 w-2.5 h-2.5 border-b-2 border-r-2 border-gray-600" />
      </div>

      {/* Heading */}
      <h2 className="hud-label text-base tracking-hud-wide text-gray-100 font-bold uppercase mb-2">
        DARKROOM IS EMPTY
      </h2>

      {/* Description */}
      <p className="text-xs text-gray-400 leading-relaxed mb-6 font-mono">
        Photos captured with Awwcam are processed in-browser through the WebGL shader pipeline and stored
        exclusively on your device.
      </p>

      {/* Privacy Disclosure Label */}
      <div
        data-testid="storage-disclosure-badge"
        className="mb-6 px-3 py-1.5 bg-gray-950/90 border border-gray-800 text-[10px] text-gray-400 font-mono tracking-hud uppercase shadow-scrim"
      >
        <span>🔒 ON-DEVICE STORAGE • ZERO CLOUD SYNC</span>
      </div>

      {/* CTA Button */}
      {onCapture && (
        <button
          type="button"
          onClick={onCapture}
          data-testid="empty-capture-btn"
          aria-label="Take your first photo"
          className="px-5 py-2.5 hud-label text-xs tracking-hud uppercase bg-gray-100 text-gray-950 font-bold hover:bg-white border border-gray-100 transition-fade-120 cursor-pointer shadow-scrim rounded-none flex items-center space-x-2"
        >
          <span>TAKE YOUR FIRST PHOTO</span>
        </button>
      )}
    </div>
  );
};
