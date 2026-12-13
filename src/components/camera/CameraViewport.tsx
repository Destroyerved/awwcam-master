import { forwardRef, useRef, useImperativeHandle, type RefObject } from 'react';
import { CameraView, type CameraViewHandle, CountdownOverlay, FlashOverlay, CameraDateStamp, FramingGuide } from './index';
import { CameraFacingMode } from '../../types/camera';
import { useCaptureStore } from '../../stores/captureStore';
import { LiveFrameOverlay } from './LiveFrameOverlay';
import { ViewfinderGuidesOverlay } from './ViewfinderGuidesOverlay';

export interface CameraViewportProps {
  stream: MediaStream | null;
  facingMode?: CameraFacingMode;
  className?: string;
  videoRef?: RefObject<CameraViewHandle>;
}

export const CameraViewport = forwardRef<CameraViewHandle, CameraViewportProps>(
  ({ stream, facingMode = 'environment', className = '', videoRef }, ref) => {
    const localRef = useRef<CameraViewHandle>(null);
    const aspectRatio = useCaptureStore((state) => state.aspectRatio);

    useImperativeHandle(ref, () => localRef.current!, []);
    useImperativeHandle(videoRef, () => localRef.current!, []);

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
          ref={localRef}
          stream={stream}
          facingMode={facingMode}
          paused={false}
          className="w-full h-full"
        />
        <FramingGuide videoElement={localRef.current?.getVideoElement?.()} />
        {aspectRatio === 'original' && (
          <>
            <LiveFrameOverlay
              frameBounds={{
                left: 0,
                top: 0,
                width: typeof window !== 'undefined' ? window.innerWidth : 1920,
                height: typeof window !== 'undefined' ? window.innerHeight : 1080,
              }}
            />
            <ViewfinderGuidesOverlay />
          </>
        )}
        <CountdownOverlay />
        {/* With a format frame the date sits in the frame's corner (see FramingGuide) */}
        {aspectRatio === 'original' && <CameraDateStamp placement="screen" />}
      </div>
    );
  }
);

CameraViewport.displayName = 'CameraViewport';
