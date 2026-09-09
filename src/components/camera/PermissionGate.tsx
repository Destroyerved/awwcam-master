import { type FC, type ReactNode } from 'react';
import { CameraStatus, ErrorStateVariant } from '../../types/camera';
import { ErrorState } from '../common/ErrorState';

interface PermissionGateProps {
  status: CameraStatus;
  errorMessage: string | null;
  onRetry: () => void;
  onUseDemoSensor?: () => void;
  children: ReactNode;
}

function mapStatusToVariant(status: CameraStatus): ErrorStateVariant {
  switch (status) {
    case 'idle':
    case 'requesting':
      return 'pending';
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

  const variant = mapStatusToVariant(status);

  return (
    <div className="flex items-center justify-center w-full h-full min-h-screen bg-background text-foreground p-safe">
      <div className="border border-gray-800 bg-gray-900/60 p-6 shadow-scrim">
        <ErrorState
          variant={variant}
          customMessage={errorMessage}
          onAction={onRetry}
          onSecondaryAction={onUseDemoSensor}
          secondaryActionLabel="USE DEMO SENSOR"
        />
      </div>
    </div>
  );
};
