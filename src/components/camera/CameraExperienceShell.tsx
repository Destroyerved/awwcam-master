import { useRef, useEffect, type FC } from 'react';
import { CameraViewport } from './CameraViewport';
import type { CameraViewHandle } from './CameraView';
import { CameraTopBar } from '../controls/CameraTopBar';
import { CameraNavigationRail, type SidebarSection } from '../controls/CameraNavigationRail';
import { CameraBottomDock } from '../controls/CameraBottomDock';
import { ZoomControl } from '../controls/ZoomControl';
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
import { FirstTimeHint, DatamoshHint } from './index';
import { useUIStore, type ActiveSidebar } from '../../stores/uiStore';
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
    toggleSidebar,
    closeAllPanels,
    hudVisible,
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

  const handleToggleSidebar = (section: SidebarSection) => {
    toggleSidebar(section as ActiveSidebar);
  };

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

      {/* Pinch / wheel to zoom over the viewfinder, under every control */}
      <ViewfinderGestureLayer videoRef={cameraViewRef} />

      {/* Zoom steps and lens picker, then PHOTO / VIDEO, just above the shooting controls */}
      <ZoomControl className="fixed left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+8rem)] sm:bottom-[calc(env(safe-area-inset-bottom)+9.75rem)] z-30 pointer-events-auto" />
      <CaptureModeSwitch className="fixed left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+5.9rem)] sm:bottom-[calc(env(safe-area-inset-bottom)+7.6rem)] z-30 pointer-events-auto" />

      <RecordingIndicator />
      <CameraNotice />
      <VideoReadySheet />
      <CameraSettingsSheet />

      {/* ── A. TOP HEADER ── */}
      <CameraTopBar onToggleFacing={onToggleFacing} />

      {/* ── B. LEFT VERTICAL NAVIGATION RAIL ── */}
      <CameraNavigationRail
        activeSidebar={activeSidebar}
        onToggleSidebar={handleToggleSidebar}
      />

      {/* ── D. RIGHT CONTEXTUAL SIDEBAR (Independent overlay, live video uninterrupted) ── */}
      <CameraSidebarContainer
        activeSidebar={activeSidebar}
        onClose={handleCloseSidebar}
        rendererPush={(params, durationMs) => {
          cameraViewRef.current?.setToneParametersDirect(params, durationMs);
        }}
      />

      {/* ── E. BOTTOM SHOOTING CONTROLS DOCK ── */}
      <CameraBottomDock
        videoRef={cameraViewRef}
        onToggleFacing={onToggleFacing}
      />

      {/* ── FIRST TIME / DATAMOSH HINTS ── */}
      <div
        className="fixed bottom-20 sm:bottom-28 left-4 sm:left-12 pointer-events-none z-20 transition-opacity duration-200 max-h-[500px]:hidden"
        style={{ opacity: hudVisible ? 1 : 0 }}
      >
        <FirstTimeHint className="mb-2 pointer-events-auto" />
        <DatamoshHint className="pointer-events-auto" />
      </div>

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
