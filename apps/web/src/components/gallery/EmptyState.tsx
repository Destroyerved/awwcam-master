import type { FC } from 'react';
import { ACTION } from '../common/PhotoTools';

export interface EmptyStateProps {
  onCapture?: () => void;
  className?: string;
}

export const EmptyState: FC<EmptyStateProps> = ({ onCapture, className = '' }) => {
  return (
    <div
      data-testid="gallery-empty-state"
      className={`m-auto flex max-w-sm select-none flex-col items-center p-8 text-center ${className}`}
    >
      {/* Three prints waiting for a picture */}
      <div aria-hidden="true" className="relative mb-10 h-32 w-44">
        {['left-0 -rotate-12 bg-butter', 'right-0 rotate-12 bg-accent', 'left-1/2 -translate-x-1/2 bg-blush'].map((place) => (
          <span key={place} className={`absolute top-0 h-32 w-24 rounded-lg p-2 pb-7 shadow-scrim-lg ${place}`}>
            <span className="block h-full rounded bg-ink/90" />
          </span>
        ))}
      </div>
      <h2 className="font-display text-2xl font-bold">No photos yet</h2>
      <p data-testid="storage-disclosure-badge" className="mt-3 text-base text-gray-300">
        Your photos stay on this device.
      </p>
      {onCapture && (
        <button
          type="button"
          onClick={onCapture}
          data-testid="empty-capture-btn"
          aria-label="Take your first photo"
          className={`${ACTION} mt-8 bg-accent-deep px-8 text-white hover:brightness-110`}
        >
          Take your first photo
        </button>
      )}
    </div>
  );
};
