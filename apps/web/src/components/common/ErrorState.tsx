import { type FC } from 'react';
import { ErrorStateVariant } from '../../types/camera';

export interface ErrorStateProps {
  variant: ErrorStateVariant;
  customMessage?: string | null;
  onAction?: () => void;
  actionLabel?: string;
  onSecondaryAction?: () => void;
  secondaryActionLabel?: string;
  className?: string;
}

interface StateConfig {
  title: string;
  description: string;
  actionLabel: string;
}

const CONFIGS: Record<ErrorStateVariant, StateConfig> = {
  denied: {
    title: 'Let Awwcam use your camera',
    description: 'The camera is switched off for this page. Tap the icon next to the web address and allow it.',
    actionLabel: 'Try again',
  },
  pending: {
    title: 'Let Awwcam use your camera',
    description: 'Your browser will ask once. Your photos stay on this device.',
    actionLabel: 'Turn on the camera',
  },
  'no-camera': {
    title: 'No camera found',
    description: 'Plug one in, or try the demo to see what the looks do.',
    actionLabel: 'Look again',
  },
  unavailable: {
    title: 'Another app is using the camera',
    description: 'Close the other app or tab, then come back here.',
    actionLabel: 'Reconnect camera',
  },
  unsupported: {
    title: 'This browser can’t use the camera',
    description: 'Open Awwcam in Chrome, Safari or Edge.',
    actionLabel: 'Try again',
  },
  'switch-failure': {
    title: 'Couldn’t switch camera',
    description: 'That camera is unplugged or busy.',
    actionLabel: 'Use the main camera',
  },
  error: {
    title: 'The camera stopped working',
    description: 'Try turning it on again.',
    actionLabel: 'Try again',
  },
};

export const ErrorState: FC<ErrorStateProps> = ({
  variant,
  customMessage,
  onAction,
  actionLabel,
  onSecondaryAction,
  secondaryActionLabel,
  className = '',
}) => {
  const config = CONFIGS[variant] ?? CONFIGS.error;
  const isPending = variant === 'pending';

  return (
    <div
      className={`flex w-full max-w-sm flex-col items-center text-center ${className}`}
      role={isPending ? 'status' : 'alert'}
      aria-live="polite"
    >
      <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-24 w-24 rounded-[28px]" />
      <h2 className="mt-7 font-display text-2xl font-bold leading-tight text-foreground">{config.title}</h2>
      <p className="mt-3 text-base leading-relaxed text-gray-300">{customMessage || config.description}</p>

      <div className="mt-7 flex w-full flex-col gap-3">
        {onAction && (
          <button
            type="button"
            onClick={onAction}
            data-testid="error-action-btn"
            className="h-14 w-full cursor-pointer rounded-full bg-accent-deep text-base font-bold text-white outline-none transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-blush focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {actionLabel || config.actionLabel}
          </button>
        )}
        {onSecondaryAction && (
          <button
            type="button"
            onClick={onSecondaryAction}
            data-testid="error-secondary-btn"
            className="h-14 w-full cursor-pointer rounded-full bg-gray-800 text-base font-bold text-foreground outline-none transition-colors hover:bg-gray-700 focus-visible:ring-2 focus-visible:ring-accent"
          >
            {secondaryActionLabel || 'Try the demo'}
          </button>
        )}
      </div>
    </div>
  );
};
