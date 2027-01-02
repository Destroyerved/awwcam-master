import { useRef, useEffect, type FC } from 'react';
import { CameraViewport } from './CameraViewport';
import { HardwareCameraControls } from './HardwareCameraControls';
import type { CameraViewHandle } from './CameraView';
import { CameraTopBar } from '../controls/CameraTopBar';
import { CameraNavigationRail, type SidebarSection } from '../controls/CameraNavigationRail';
import { CameraBottomDock } from '../controls/CameraBottomDock';
import { LookStrip } from '../controls/LookStrip';
import { CameraSidebarContainer } from '../controls/CameraSidebarContainer';
import { ZoomControl } from '../controls/ZoomControl';
import { CaptureModeSwitch } from '../controls/CaptureModeSwitch';
import { RecordingIndicator } from './RecordingIndicator';
import { VideoReadySheet } from './VideoReadySheet';
import { CameraNotice } from './CameraNotice';
import { DemoNotice } from './DemoNotice';
import { CameraSettingsSheet } from './CameraSettingsSheet';
import { stopRecording } from '../../capture/recordingController';
import { AspectRatioControl, TimerControl, PrimaryImageControls } from '../controls';
import { ReviewScreen } from '../review';
import { GalleryView } from '../gallery';
import { FirstTimeHint, DatamoshHint } from './index';
import { ShortcutCheatsheetModal } from '../studio/ShortcutCheatsheetModal';
import { CapabilityDiagnosticsModal } from '../diagnostics/CapabilityDiagnosticsModal';
import { AuthSyncModal } from '../auth/AuthSyncModal';
import { useUIStore, type ActiveSidebar } from '../../stores/uiStore';
import { useCaptureStore } from '../../stores/captureStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { useViewfinderStore } from '../../stores/viewfinderStore';
import { usePlatformExperience } from '../../hooks/usePlatformExperience';
import { useViewfinderInsets } from '../../hooks/useViewfinderInsets';
import { useFormatFollowsScreen } from '../../hooks/useFormatFollowsScreen';
import { useStudioShortcuts } from '../../hooks/useStudioShortcuts';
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
  const deckRef = useRef<HTMLDivElement>(null);
  const picture = useViewfinderStore((state) => state.picture);
  useFormatFollowsScreen();

  const {
    activePanel,
    activeSidebar,
    setActiveSidebar,
    toggleSidebar,
    closeAllPanels,
    hudVisible,
    setDesktopWorkspaceMode,
    setStudioSelectedPhotoId,
    isShortcutHelpOpen,
    setShortcutHelpOpen,
    toggleShortcutHelp,
    isDiagnosticsOpen,
    setDiagnosticsOpen,
    isAuthModalOpen,
    setAuthModalOpen,
  } = useUIStore();

  const { flowState, lastCapturedResult } = useCaptureStore();
  const setActiveDigicamId = useDigicamStore((state) => state.setActiveDigicamId);
  const { isDesktopStudio } = usePlatformExperience();

  const isGalleryOpen = activePanel === 'gallery';
  useViewfinderInsets(deckRef, activeSidebar !== 'none');

  // Support URL query parameters for direct sidebar QA testing
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const sb = params.get('sidebar');
      if (sb === 'cameras' || sb === 'camera') {
        setActiveSidebar('cameras');
      } else if (sb === 'digicam') {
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

  // Stop and preserve video recording automatically when app is backgrounded or closed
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

  // Global desktop shortcuts while in Camera / Gallery view
  useStudioShortcuts({
    enabled: isDesktopStudio,
    onCapture: () => {
      if (!isGalleryOpen && flowState === 'idle') {
        const shutterBtn = document.querySelector('[data-testid="shutter-button"]') as HTMLButtonElement | null;
        shutterBtn?.click();
      }
    },
    onModeCamera: () => setDesktopWorkspaceMode('camera'),
    onModeStudio: () => setDesktopWorkspaceMode('studio'),
    onModeGallery: () =>
      setDesktopWorkspaceMode(isGalleryOpen ? 'camera' : 'gallery'),
    onSelectProfileByIndex: (id) => setActiveDigicamId(id),
    onToggleHelp: toggleShortcutHelp,
    onEscape: () => {
      if (isShortcutHelpOpen) setShortcutHelpOpen(false);
      else if (isDiagnosticsOpen) setDiagnosticsOpen(false);
      else if (isAuthModalOpen) setAuthModalOpen(false);
    },
  });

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
      {/* ── C. FULLSCREEN CAMERA VIEWFINDER ── */}
      <CameraViewport
        ref={cameraViewRef}
        stream={stream}
        facingMode={facingMode}
        className={isGalleryOpen ? 'opacity-25' : 'opacity-100'}
      />

      <RecordingIndicator />
      <CameraNotice />
      {hudVisible && activePanel === 'none' && <DemoNotice />}

      {/* ── A. TOP HEADER ── */}
      <CameraTopBar />

      {/* ── B. LEFT VERTICAL NAVIGATION RAIL ── */}
      <CameraNavigationRail
        activeSidebar={activeSidebar}
        onToggleSidebar={handleToggleSidebar}
      />

      {/* ── D. RIGHT CONTEXTUAL SIDEBAR ── */}
      <CameraSidebarContainer
        activeSidebar={activeSidebar}
        onClose={handleCloseSidebar}
        rendererPush={(params, durationMs) => {
          cameraViewRef.current?.setToneParametersDirect(params, durationMs);
        }}
      />

      {/* ── ZOOM (AND WHAT ELSE THE CAMERA CAN DO), ON THE PICTURE'S LOWER EDGE ── */}
      {activeSidebar === 'none' && (
        <div
          className="fixed z-20 flex -translate-x-1/2 -translate-y-full flex-col items-center gap-2 pb-3 pointer-events-none select-none"
          style={
            picture
              ? { left: picture.left + picture.width / 2, top: picture.top + picture.height }
              : { left: '50%', top: '70%' }
          }
        >
          <HardwareCameraControls stream={stream} />
          <ZoomControl className="relative pointer-events-auto" />
        </div>
      )}

      {/* ── LOOKS, PHOTO/VIDEO AND THE SHUTTER ── */}
      <div
        ref={deckRef}
        data-testid="camera-deck"
        className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-3xl flex-col items-center gap-2 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] select-none short:inset-x-auto short:inset-y-0 short:right-0 short:flex-row short:pb-0 short:pt-0 short:pl-2 short:pr-[max(0.75rem,env(safe-area-inset-right))]"
      >
        <LookStrip className="short:hidden" />
        <CaptureModeSwitch className="short:flex-col" />
        <CameraBottomDock videoRef={cameraViewRef} onToggleFacing={onToggleFacing} />
      </div>

      {/* ── FIRST TIME / DATAMOSH HINTS ── */}
      <div
        className="fixed inset-x-4 z-20 pointer-events-none transition-opacity duration-200 short:hidden"
        style={{ opacity: hudVisible ? 1 : 0, top: (picture?.top ?? 64) + 12 }}
      >
        <FirstTimeHint className="mb-2 pointer-events-auto" />
        <DatamoshHint className="pointer-events-auto" />
      </div>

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
      {flowState === 'reviewing' && lastCapturedResult && <ReviewScreen />}

      {/* ── GALLERY MODAL OVERLAY ── */}
      {isGalleryOpen && (
        <GalleryView
          onBackToCamera={closeAllPanels}
          onOpenInStudio={(photoId) => {
            setStudioSelectedPhotoId(photoId);
            setDesktopWorkspaceMode('studio');
          }}
          className="viewfinder-cover-enter"
        />
      )}

      <ShortcutCheatsheetModal
        isOpen={isShortcutHelpOpen}
        onClose={() => setShortcutHelpOpen(false)}
      />
      <CapabilityDiagnosticsModal
        isOpen={isDiagnosticsOpen}
        onClose={() => setDiagnosticsOpen(false)}
        stream={stream}
      />
      <AuthSyncModal isOpen={isAuthModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
};
