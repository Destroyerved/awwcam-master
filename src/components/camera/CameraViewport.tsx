import { forwardRef, type RefObject } from 'react';
import { CameraView, type CameraViewHandle, CountdownOverlay, FlashOverlay, CameraDateStamp } from './index';
import { CameraFacingMode } from '../../types/camera';

export interface CameraViewportProps {
  stream: MediaStream | null;
  facingMode?: CameraFacingMode;
  className?: string;
  videoRef?: RefObject<CameraViewHandle>;
}

export const CameraViewport = forwardRef<CameraViewHandle, CameraViewportProps>(
  ({ stream, facingMode = 'environment', className = '', videoRef }, ref) => {
    const activeRef = ref || videoRef;

    return (
      <div
        className={`camera-viewport-fullscreen w-full h-full pointer-events-none select-none z-0 ${className}`}
        style={{
          position: 'fixed',
          inset: 0,
          width: '100%',
          height: '100dvh',
          margin: 0,
          padding: 0,
          overflow: 'hidden',
          backgroundColor: '#0A0A0A',
        }}
        data-testid="camera-viewport"
      >
        <FlashOverlay />
        <CameraView
          ref={activeRef}
          stream={stream}
          facingMode={facingMode}
          paused={false}
          className="w-full h-full"
        />
        <CountdownOverlay />
        <CameraDateStamp />
      </div>
    );
  }
);

CameraViewport.displayName = 'CameraViewport';
