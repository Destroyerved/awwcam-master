import { useRef, useEffect, useCallback, useMemo } from 'react';
import { CameraExperienceShell, PermissionGate } from './components/camera';
import { DesktopStudioWorkspace } from './components/studio';
import { LandingView } from './components/landing';
import { useCameraStream } from './hooks/useCameraStream';
import { usePreferencesSync } from './hooks/usePreferencesSync';
import { usePlatformExperience } from './hooks/usePlatformExperience';
import { useUIStore } from './stores/uiStore';
import { useDigicamStore } from './stores/digicamStore';
import { useCameraStore } from './stores/cameraStore';
import { useCaptureStore } from './stores/captureStore';
import { isDemoCamera } from './capture/demoCamera';
import { CameraControlsProvider, type CameraControls } from './camera/CameraControlsContext';

const IDLE_TIMEOUT_MS = 3500;

export default function App() {
  usePreferencesSync();

  const currentScreen = useUIStore((state) => state.currentScreen);
  const desktopWorkspaceMode = useUIStore((state) => state.desktopWorkspaceMode);
  const { isDesktopStudio } = usePlatformExperience();

  const isStudioMode = isDesktopStudio && desktopWorkspaceMode === 'studio';

  const {
    stream,
    status,
    errorMessage,
    retry,
    startDemoCamera,
    facingMode,
    toggleFacing,
    switchDevice,
  } = useCameraStream({
    enabled: currentScreen === 'camera' && !isStudioMode,
  });

  const cameraControls = useMemo<CameraControls>(
    () => ({
      stream,
      toggleFacing,
      switchDevice,
      retry,
      useDemoSensor: () => startDemoCamera(),
    }),
    [stream, toggleFacing, switchDevice, retry, startDemoCamera]
  );

  const {
    activePanel,
    closeAllPanels,
    setCurrentScreen,
    setSkipLanding,
    isPhotoModeSidebarOpen,
    isAdjustOpen,
    isFiltersSidebarOpen,
    activeSidebar,
  } = useUIStore();
  const isDigicamSidebarOpen = useDigicamStore((state) => state.isDigicamSidebarOpen);

  const activeDeviceId = useCameraStore((state) => state.activeDeviceId);
  const { flowState, lastCapturedResult } = useCaptureStore();

  const isGalleryOpen = activePanel === 'gallery';
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Idle-Fade "Clean View" ──────────────────────────────────────────
  const resetIdleTimer = useCallback(() => {
    useUIStore.getState().setHudVisible(true);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      useUIStore.getState().setHudVisible(false);
    }, IDLE_TIMEOUT_MS);
  }, []);

  useEffect(() => {
    if (currentScreen !== 'camera' || isStudioMode) return;

    const hasOverlay =
      isDemoCamera(activeDeviceId) ||
      (typeof window !== 'undefined' && window.location.search.includes('hud=always')) ||
      activePanel !== 'none' ||
      activeSidebar !== 'none' ||
      isDigicamSidebarOpen ||
      isFiltersSidebarOpen ||
      isPhotoModeSidebarOpen ||
      isAdjustOpen ||
      flowState === 'reviewing' ||
      isGalleryOpen;

    if (hasOverlay) {
      useUIStore.getState().setHudVisible(true);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      return;
    }

    resetIdleTimer();

    const events = ['pointermove', 'pointerdown', 'keydown', 'touchstart'] as const;
    events.forEach((evt) => window.addEventListener(evt, resetIdleTimer, { passive: true }));

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, resetIdleTimer));
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [
    currentScreen,
    isStudioMode,
    activeDeviceId,
    activePanel,
    activeSidebar,
    isDigicamSidebarOpen,
    isFiltersSidebarOpen,
    isPhotoModeSidebarOpen,
    isAdjustOpen,
    flowState,
    isGalleryOpen,
    resetIdleTimer,
  ]);

  // Global Escape keydown handler
  useEffect(() => {
    if (currentScreen !== 'camera' || isStudioMode) return;

    const handleGlobalKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (useUIStore.getState().activeSidebar !== 'none') {
          useUIStore.getState().setActiveSidebar('none');
        } else if (useDigicamStore.getState().isDigicamSidebarOpen) {
          useDigicamStore.getState().setDigicamSidebarOpen(false);
        } else if (isFiltersSidebarOpen) {
          useUIStore.getState().setFiltersSidebarOpen(false);
        } else if (isPhotoModeSidebarOpen) {
          useUIStore.getState().setPhotoModeSidebarOpen(false);
        } else if (isAdjustOpen) {
          useUIStore.getState().setAdjustOpen(false);
        } else if (activePanel !== 'none') {
          closeAllPanels();
        } else if (!lastCapturedResult) {
          setCurrentScreen('landing');
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [
    currentScreen,
    isStudioMode,
    activePanel,
    isFiltersSidebarOpen,
    isPhotoModeSidebarOpen,
    isAdjustOpen,
    lastCapturedResult,
    closeAllPanels,
    setCurrentScreen,
  ]);

  // 1. Browse all effects
  if (currentScreen === 'landing') {
    return (
      <main className="fixed inset-0 w-full h-full h-dvh-screen min-h-dvh-screen overflow-y-auto bg-background select-none">
        <LandingView
          onEnterCamera={({ dontShowAgain } = {}) => {
            if (dontShowAgain) {
              setSkipLanding(true);
            }
            setCurrentScreen('camera');
          }}
        />
      </main>
    );
  }

  // 2. Desktop Studio Mode (3-pane dedicated desktop photography workspace)
  if (isStudioMode) {
    return (
      <main className="fixed inset-0 w-full h-full bg-background text-foreground select-none overflow-hidden">
        <DesktopStudioWorkspace />
      </main>
    );
  }

  // 3. Camera Viewfinder & Gallery Shell
  return (
    <main
      className="camera-viewport-fullscreen h-dvh-screen bg-background text-foreground select-none"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100dvh',
        overflow: 'hidden',
      }}
    >
      <CameraControlsProvider value={cameraControls}>
        <PermissionGate
          status={status}
          errorMessage={errorMessage}
          onRetry={retry}
          onUseDemoSensor={() => startDemoCamera()}
        >
          <CameraExperienceShell
            stream={stream}
            facingMode={facingMode}
            onToggleFacing={toggleFacing}
          />
        </PermissionGate>
      </CameraControlsProvider>
    </main>
  );
}
