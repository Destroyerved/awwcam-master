import { type FC, type ReactNode } from 'react';
import { CameraStatus, ErrorStateVariant } from '../../types/camera';
import { ErrorState } from '../common/ErrorState';
import { isNativeApp } from '../../pwa/platform';
import { openAppSettings } from '../../native/nativeSystem';

interface PermissionGateProps {
  status: CameraStatus;
  errorMessage: string | null;
  onRetry: () => void;
  onUseDemoSensor?: () => void;
  children: ReactNode;
}

function mapStatusToVariant(status: CameraStatus): ErrorStateVariant {
  switch (status) {
    case 'denied':
      return 'denied';
    case 'no-camera-found':
      return 'no-camera';
    case 'unavailable':
      return 'unavailable';
    case 'unsupported':
      return 'unsupported';
    case 'switch-failure':
      return 'switch-failure';
    case 'error':
    default:
      return 'error';
  }
}

/**
 * Shows the camera UI as soon as possible and only interrupts it when the camera really failed.
 *
 * While the stream is starting ('idle' / 'requesting') the camera controls render over a dark
 * viewfinder, like a native camera app. Any permission prompt comes from the system itself, once;
 * the app never shows its own "access needed" screen in front of it.
 */
export const PermissionGate: FC<PermissionGateProps> = ({
  status,
  errorMessage,
  onRetry,
  onUseDemoSensor,
  children,
}) => {
  if (status === 'ready') {
    return <>{children}</>;
  }

  if (status === 'idle' || status === 'requesting') {
    return (
      <>
        {children}
        <div
          data-testid="camera-starting"
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[5] flex items-center justify-center pointer-events-none"
        >
          <span className="font-mono text-[10px] tracking-[0.3em] text-white/50 animate-pulse">
            STARTING CAMERA
          </span>
        </div>
      </>
    );
  }

  const variant = mapStatusToVariant(status);
  const nativeDenied = status === 'denied' && isNativeApp();

  return (
    <div className="flex items-center justify-center w-full h-full min-h-screen bg-background text-foreground p-safe">
      <div className="border border-gray-800 bg-gray-900/60 p-6 shadow-scrim">
        <ErrorState
          variant={variant}
          customMessage={
            nativeDenied
              ? 'Camera access is off for Awwcam. Open Settings › Permissions › Camera and choose "Allow only while using the app". You only need to do this once.'
              : errorMessage
          }
          onAction={nativeDenied ? () => void openAppSettings().catch(onRetry) : onRetry}
          actionLabel={nativeDenied ? 'OPEN SETTINGS' : undefined}
          onSecondaryAction={onUseDemoSensor}
          secondaryActionLabel="USE DEMO SENSOR"
        />
      </div>
    </div>
  );
};
