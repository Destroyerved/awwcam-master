import { useRef, useEffect, type FC } from 'react';
import { CameraViewport } from './CameraViewport';
import type { CameraViewHandle } from './CameraView';
import { CameraTopBar } from '../controls/CameraTopBar';
import { CameraBottomDock } from '../controls/CameraBottomDock';
import { ZoomControl } from '../controls/ZoomControl';
import { CameraStrip } from '../controls/CameraStrip';
import { CaptureModeSwitch } from '../controls/CaptureModeSwitch';
import { RecordingIndicator } from './RecordingIndicator';
import { VideoReadySheet } from './VideoReadySheet';
import { CameraNotice } from './CameraNotice';
import { CameraSettingsSheet } from './CameraSettingsSheet';
import { stopRecording } from '../../capture/recordingController';
import { ViewfinderGestureLayer } from './ViewfinderGestureLayer';
import { CameraSidebarContainer } from '../controls/CameraSidebarContainer';
import { AspectRatioControl, TimerControl, PrimaryImageControls } from '../controls';
import { ReviewScreen } from '../review';
import { GalleryView } from '../gallery';
import { DatamoshHint } from './index';
import { useUIStore } from '../../stores/uiStore';
import { useCaptureStore } from '../../stores/captureStore';
import { CameraFacingMode } from '../../types/camera';

export interface CameraExperienceShellProps {
  stream: MediaStream | null;
  facingMode?: CameraFacingMode;
  onToggleFacing?: () => void | Promise<void>;
  className?: string;
}

export const CameraExperienceShell: FC<CameraExperienceShellProps> = ({
  stream,
  facingMode = 'environment',
  onToggleFacing,
  className = '',
}) => {
  const cameraViewRef = useRef<CameraViewHandle>(null);

  const {
    activePanel,
    activeSidebar,
    setActiveSidebar,
    closeAllPanels,
  } = useUIStore();

  const { flowState, lastCapturedResult } = useCaptureStore();
  const isGalleryOpen = activePanel === 'gallery';

  // Support URL query parameters for direct sidebar QA testing
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const sb = params.get('sidebar');
      if (sb === 'digicam') {
        setActiveSidebar('digicam');
      } else if (sb === 'filters' || sb === 'filter' || sb === 'look') {
        setActiveSidebar('filters');
      } else if (sb === 'photo-mode' || sb === 'photomode') {
        setActiveSidebar('photo-mode');
      } else if (sb === 'adjust') {
        setActiveSidebar('adjust');
      } else if (sb === 'frames' || sb === 'frame') {
        setActiveSidebar('frames');
      } else if (sb === 'gallery') {
        setActiveSidebar('gallery');
      }
    }
  }, [setActiveSidebar]);

  // A recording stops and saves when the app goes to the background or this screen closes,
  // like a phone camera; the camera is released in the background anyway
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) void stopRecording();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      void stopRecording();
    };
  }, []);

  const handleCloseSidebar = () => {
    setActiveSidebar('none');
  };

  return (
    <div
      data-testid="camera-experience-shell"
      className={`camera-viewport-fullscreen relative w-full h-full overflow-hidden select-none ${className}`}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100dvh',
      }}
    >
      {/* ── C. FULLSCREEN CAMERA VIEWFINDER (WebGL canvas occupying entire background) ── */}
      <CameraViewport
        ref={cameraViewRef}
        stream={stream}
        facingMode={facingMode}
        className={isGalleryOpen ? 'opacity-25' : 'opacity-100'}
      />

      {/* Pinch to zoom, tap to focus, double tap to flip: over the viewfinder, under every control */}
      <ViewfinderGestureLayer videoRef={cameraViewRef} />

      <RecordingIndicator />
      <CameraNotice />

      {/* ── TOP: flash, timer, format, settings ── */}
      <CameraTopBar />

      {/* Datamosh needs a moment of motion before it shows anything; say so */}
      <div className="fixed left-3 top-[calc(env(safe-area-inset-top)+3.75rem)] z-20 pointer-events-none">
        <DatamoshHint className="pointer-events-auto" />
      </div>

      {/* ── BOTTOM: zoom, camera looks, photo/video, then gallery · shutter · flip ── */}
      <div
        data-testid="camera-controls"
        className={`fixed inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-6 bg-gradient-to-t from-black/70 via-black/35 to-transparent pointer-events-none select-none transition-[margin] duration-200 ${
          activeSidebar !== 'none' ? 'sm:mr-[320px] md:mr-[340px] lg:mr-[360px]' : ''
        }`}
      >
        <ZoomControl className="relative pointer-events-auto" />
        <CameraStrip className="max-w-xl pointer-events-auto" />
        <CaptureModeSwitch className="pointer-events-auto" />
        <CameraBottomDock videoRef={cameraViewRef} onToggleFacing={onToggleFacing} className="pointer-events-auto" />
      </div>

      {/* ── EFFECTS SHEET: camera looks, filters, photo modes, frames, adjust (live view keeps running) ── */}
      <CameraSidebarContainer
        activeSidebar={activeSidebar}
        onClose={handleCloseSidebar}
        rendererPush={(params, durationMs) => {
          cameraViewRef.current?.setToneParametersDirect(params, durationMs);
        }}
      />

      <VideoReadySheet />
      <CameraSettingsSheet />

      {/* ── QUICK POPUP PANELS ── */}
      {activePanel === 'aspect_ratio' && (
        <div
          className="fixed top-14 sm:top-16 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-24 md:right-32 z-30 pointer-events-auto"
          data-testid="ratio-container"
        >
          <AspectRatioControl onClose={closeAllPanels} />
        </div>
      )}

      {activePanel === 'timer' && (
        <div
          className="fixed top-16 right-12 sm:right-24 z-30 pointer-events-auto"
          data-testid="timer-container"
        >
          <TimerControl onClose={closeAllPanels} />
        </div>
      )}

      {/* Dormant non-visual PrimaryImageControls container when adjust sidebar is closed */}
      {activeSidebar !== 'adjust' && (
        <div className="hidden" aria-hidden="true">
          <PrimaryImageControls />
        </div>
      )}

      {/* ── REVIEW MODAL ── */}
      {flowState === 'reviewing' && lastCapturedResult && (
        <ReviewScreen />
      )}

      {/* ── GALLERY MODAL OVERLAY ── */}
      {isGalleryOpen && (
        <GalleryView
          onBackToCamera={closeAllPanels}
          className="viewfinder-cover-enter"
        />
      )}
    </div>
  );
};
