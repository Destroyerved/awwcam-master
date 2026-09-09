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
  actionLabel?: string;
  iconText: string;
  showAction: boolean;
}

const ERROR_CONFIGS: Record<ErrorStateVariant, StateConfig> = {
  denied: {
    title: 'CAMERA PERMISSION NEEDED',
    description:
      'Awwcam needs camera access to capture and preview monochrome photographs with real-time darkroom processing. Click the lock or camera icon in your address bar to allow access, or use the Demo Sensor below.',
    actionLabel: 'TRY AGAIN',
    iconText: '✕',
    showAction: true,
  },
  pending: {
    title: 'CAMERA ACCESS NEEDED',
    description:
      'Awwcam needs camera access to capture and preview monochrome photographs with real-time darkroom processing.',
    actionLabel: 'ENABLE CAMERA',
    iconText: '●',
    showAction: true,
  },
  'no-camera': {
    title: 'NO CAMERA DETECTED',
    description:
      'We couldn’t find an available camera sensor on this device. Please connect a camera or verify system drivers.',
    actionLabel: 'RESCAN SENSORS',
    iconText: 'Ø',
    showAction: true,
  },
  unavailable: {
    title: 'CAMERA CURRENTLY IN USE',
    description:
      'Another application or browser tab might be using your camera sensor. Close other camera apps and reconnect.',
    actionLabel: 'RECONNECT CAMERA',
    iconText: '!',
    showAction: true,
  },
  unsupported: {
    title: 'CAMERA NOT SUPPORTED',
    description:
      'Your browser does not support standard WebRTC camera video capture. Try opening Awwcam in Chrome, Safari, or Edge.',
    actionLabel: 'RETRY CONNECTION',
    iconText: '—',
    showAction: true,
  },
  'switch-failure': {
    title: 'UNABLE TO SWITCH CAMERA',
    description:
      'We couldn’t connect to the requested camera sensor. It might be unplugged, busy, or unsupported.',
    actionLabel: 'REVERT TO DEFAULT CAMERA',
    iconText: '⟳',
    showAction: true,
  },
  error: {
    title: 'CAMERA ENCOUNTERED AN ISSUE',
    description:
      'An unexpected problem occurred while streaming from your camera. Try initializing again.',
    actionLabel: 'TRY AGAIN',
    iconText: '!',
    showAction: true,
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
  const config = ERROR_CONFIGS[variant] || ERROR_CONFIGS.error;
  const isPending = variant === 'pending';

  return (
    <div
      className={`flex flex-col items-center justify-center p-8 text-center space-y-6 max-w-md ${className}`}
      role={isPending ? 'status' : 'alert'}
      aria-live="polite"
    >
      {/* Visual Badge Indicator */}
      <div className="relative flex items-center justify-center w-12 h-12 border border-gray-800 bg-gray-950">
        {isPending ? (
          <>
            <div className="absolute inset-0 border border-gray-700 animate-ping opacity-30" />
            <div className="w-3 h-3 bg-gray-100" />
          </>
        ) : (
          <span className="font-hud text-lg text-gray-300 select-none">
            {config.iconText}
          </span>
        )}
      </div>

      {/* Human-worded Title and Guidance */}
      <div className="space-y-2">
        <h2 className="hud-label text-xl tracking-hud-wide text-gray-100 uppercase">
          {config.title}
        </h2>
        <p className="text-xs text-gray-400 font-sans leading-relaxed">
          {customMessage || config.description}
        </p>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row items-center gap-2.5">
        {config.showAction && onAction && (
          <button
            type="button"
            onClick={onAction}
            data-testid="error-action-btn"
            className="px-6 py-2.5 bg-gray-100 text-gray-950 font-hud text-sm tracking-hud uppercase font-semibold hover:bg-gray-50 active:bg-gray-200 transition-fade-120 cursor-pointer"
          >
            {actionLabel || config.actionLabel}
          </button>
        )}

        {onSecondaryAction && (
          <button
            type="button"
            onClick={onSecondaryAction}
            data-testid="error-secondary-btn"
            className="px-5 py-2.5 bg-gray-900 border border-gray-700 text-gray-200 font-hud text-xs tracking-hud uppercase hover:bg-gray-800 hover:text-white transition-fade-120 cursor-pointer"
          >
            {secondaryActionLabel || 'USE DEMO SENSOR'}
          </button>
        )}
      </div>
    </div>
  );
};
