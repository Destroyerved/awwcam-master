import { type FC } from 'react';
import { useUIStore } from '../../stores/uiStore';
import { useCaptureStore } from '../../stores/captureStore';
import { useCameraStore } from '../../stores/cameraStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { useFilterStore } from '../../stores/filterStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { useRecordingStore } from '../../stores/recordingStore';
import { useFullscreen } from '../../hooks/useFullscreen';
import { usePlatformExperience } from '../../hooks/usePlatformExperience';
import { getDigicamById } from '../../digicams/registry';
import { getPhotoModeById } from '../../photoModes';
import { isCloudSyncEnabled } from '../../services/api/syncConfig';

export interface CameraTopBarProps {
  className?: string;
  onToggleFacing?: () => void | Promise<void>;
}

export const CameraTopBar: FC<CameraTopBarProps> = ({ className = '', onToggleFacing }) => {
  const {
    togglePanel,
    activePanel,
    activeSidebar,
    hudVisible,
    setCurrentScreen,
    isPhotoModeSidebarOpen,
    isAdjustOpen,
    isFiltersSidebarOpen,
    desktopWorkspaceMode,
    setDesktopWorkspaceMode,
    toggleShortcutHelp,
    setDiagnosticsOpen,
    setAuthModalOpen,
  } = useUIStore();
  const { timerMode, setTimerMode, flashMode, cycleFlashMode } = useCaptureStore();
  const { facingMode, toggleFacingMode, capabilities, torchOn, setTorchOn } = useCameraStore();
  const { activeDigicamId, isDigicamSidebarOpen, customProfiles } = useDigicamStore();
  const { activePhotoModeId } = useFilterStore();
  const captureMode = useSettingsStore((state) => state.captureMode);
  const recording = useRecordingStore((state) => state.status !== 'idle');
  const { isFullscreen, toggleFullscreen } = useFullscreen();
  const { isDesktopStudio } = usePlatformExperience();

  const isSidebarOpen =
    activeSidebar !== 'none' ||
    isDigicamSidebarOpen ||
    isFiltersSidebarOpen ||
    isPhotoModeSidebarOpen ||
    isAdjustOpen;
  const activeDigicam = activeDigicamId ? getDigicamById(activeDigicamId, customProfiles) : null;
  const isPhotoModeActive = Boolean(activePhotoModeId && activePhotoModeId !== 'none');
  const activePhotoMode = isPhotoModeActive ? getPhotoModeById(activePhotoModeId) : null;

  const modeBadge = isPhotoModeActive
    ? `MODE · ${activePhotoMode?.shortLabel || activePhotoMode?.name || 'CUSTOM'}`
    : `CAMERA · ${activeDigicam?.icon || 'CCD 01'}`;

  const handleCycleTimer = () => {
    if (timerMode === 0) setTimerMode(3);
    else if (timerMode === 3) setTimerMode(10);
    else setTimerMode(0);
    togglePanel('timer');
  };

  const handleCycleFlash = () => {
    if (captureMode === 'video') {
      if (capabilities.torch) setTorchOn(!torchOn);
    } else {
      cycleFlashMode();
    }
  };

  const handleToggleLens = () => {
    if (onToggleFacing) {
      void onToggleFacing();
    } else {
      toggleFacingMode();
    }
  };

  const isGalleryOpen = activePanel === 'gallery';
  const isSettingsOpen = activePanel === 'settings';
  const isFront = facingMode === 'user';

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-30 pt-[max(0.6rem,env(safe-area-inset-top))] px-3 sm:px-6 pb-2.5 flex items-center justify-between pointer-events-none transition-all duration-200 select-none ${
        isSidebarOpen ? 'sm:mr-[320px] md:mr-[340px] lg:mr-[360px]' : ''
      } ${className}`}
      style={{
        opacity: hudVisible ? 1 : 0.15,
      }}
    >
      {/* ── LEFT CLUSTER: Brand & Optical Profile Readout ── */}
      <div className="flex items-center gap-2 sm:gap-3 pointer-events-auto">
        <button
          type="button"
          onClick={() => setCurrentScreen('landing')}
          data-testid="back-to-world-btn"
          aria-label="Back to cameras collection"
          className="flex items-center gap-2 px-2 py-1 -ml-2 rounded-lg hover:bg-white/10 transition-colors group cursor-pointer text-left"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#E8492A] animate-pulse" aria-hidden="true" />
          <div className="flex flex-col">
            <h1 className="font-mono text-xs sm:text-base font-black tracking-[0.2em] sm:tracking-[0.25em] text-[#F5F5F0] uppercase group-hover:text-amber-300 transition-colors">
              AWWCAM
            </h1>
            <span
              data-testid="camera-state-summary"
              className="font-mono text-[8px] sm:text-[10px] tracking-widest text-gray-400 uppercase mt-0.5"
            >
              {modeBadge}
            </span>
          </div>
        </button>

        {/* Desktop Mode Switcher: CAMERA | STUDIO | GALLERY */}
        {isDesktopStudio && (
          <div
            data-testid="desktop-mode-switcher"
            role="tablist"
            aria-label="Workspace Mode"
            className="hidden lg:flex items-center bg-black/75 backdrop-blur-xl border border-white/15 p-0.5 rounded-full"
          >
            <button
              type="button"
              role="tab"
              aria-selected={desktopWorkspaceMode === 'camera'}
              data-testid="mode-switch-camera"
              onClick={() => setDesktopWorkspaceMode('camera')}
              className={`px-2.5 py-1 rounded-full font-mono text-[9px] uppercase tracking-wider cursor-pointer ${
                desktopWorkspaceMode === 'camera'
                  ? 'bg-[#F5F5F0] text-black font-bold'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              CAMERA
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={desktopWorkspaceMode === 'studio'}
              data-testid="mode-switch-studio"
              onClick={() => setDesktopWorkspaceMode('studio')}
              className={`px-2.5 py-1 rounded-full font-mono text-[9px] uppercase tracking-wider cursor-pointer ${
                desktopWorkspaceMode === 'studio'
                  ? 'bg-[#E8492A] text-white font-bold'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              STUDIO
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={desktopWorkspaceMode === 'gallery'}
              data-testid="mode-switch-gallery"
              onClick={() => setDesktopWorkspaceMode('gallery')}
              className={`px-2.5 py-1 rounded-full font-mono text-[9px] uppercase tracking-wider cursor-pointer ${
                desktopWorkspaceMode === 'gallery'
                  ? 'bg-[#F5F5F0] text-black font-bold'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              GALLERY
            </button>
          </div>
        )}
      </div>

      {/* ── RIGHT CLUSTER: Minimal Camera Function Controls ── */}
      <div className="flex items-center gap-1 sm:gap-2 pointer-events-auto">
        {/* Flash / Video Light Toggle */}
        <button
          type="button"
          onClick={handleCycleFlash}
          disabled={captureMode === 'video' && !capabilities.torch}
          data-testid="top-flash-btn"
          aria-label={
            captureMode === 'video'
              ? capabilities.torch
                ? `Video light: ${torchOn ? 'on' : 'off'}`
                : 'Light unavailable'
              : `Flash mode: ${flashMode.toUpperCase()}`
          }
          className={`flex items-center justify-center gap-1 w-9 h-9 sm:w-auto sm:px-2.5 sm:py-1.5 rounded-full font-mono text-[10px] tracking-widest uppercase transition-all duration-150 border cursor-pointer min-h-[38px] disabled:opacity-35 ${
            (captureMode === 'video' ? torchOn : flashMode === 'on')
              ? 'bg-[#E8492A] text-white border-[#E8492A] shadow-md shadow-[#E8492A]/20'
              : flashMode === 'auto' && captureMode === 'photo'
              ? 'bg-black/50 text-amber-300 border-amber-400/40 hover:bg-black/80'
              : 'bg-black/40 text-gray-400 border-white/10 hover:text-gray-200 hover:border-white/20'
          }`}
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
            <path d="M7 2v11h3v9l7-12h-4l4-8z" />
          </svg>
          <span className="hidden sm:inline text-[9px]">
            {captureMode === 'video' ? (torchOn ? 'ON' : 'OFF') : flashMode}
          </span>
        </button>

        {/* Timer Toggle */}
        <button
          type="button"
          onClick={handleCycleTimer}
          disabled={recording || captureMode === 'video'}
          data-testid="top-timer-btn"
          aria-label={`Timer mode: ${timerMode > 0 ? `${timerMode} seconds` : 'OFF'}`}
          className={`flex items-center justify-center gap-1 w-9 h-9 sm:w-auto sm:px-2.5 sm:py-1.5 rounded-full font-mono text-[10px] tracking-widest uppercase transition-all duration-150 border cursor-pointer min-h-[38px] disabled:opacity-35 ${
            timerMode > 0
              ? 'bg-[#F5F5F0] text-black border-[#F5F5F0] font-bold shadow-md'
              : 'bg-black/40 text-gray-400 border-white/10 hover:text-gray-200 hover:border-white/20'
          }`}
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="13" r="8" />
            <path d="M12 9v4l2.5 2.5M12 2v3M9 2h6" />
          </svg>
          {timerMode > 0 ? (
            <span className="text-[9px] font-bold">{timerMode}S</span>
          ) : (
            <span className="hidden sm:inline text-[9px]">TIMER</span>
          )}
        </button>

        {/* Lens Switcher */}
        <button
          type="button"
          onClick={handleToggleLens}
          disabled={recording}
          data-testid="top-lens-btn"
          aria-label={`Switch camera. Currently ${isFront ? 'Front' : 'Rear'}`}
          className="flex items-center justify-center gap-1 w-9 h-9 sm:w-auto sm:px-2.5 sm:py-1.5 rounded-full font-mono text-[10px] tracking-widest uppercase bg-black/40 text-gray-300 border border-white/10 hover:text-white hover:border-white/20 hover:bg-black/60 transition-all duration-150 cursor-pointer min-h-[38px] disabled:opacity-35"
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M20 16v4h-4M4 8V4h4" />
            <path d="M4 16c1.5 2.5 4.5 4 8 4 4.5 0 8-3.5 8-8M20 8c-1.5-2.5-4.5-4-8-4-4.5 0-8 3.5-8 8" />
          </svg>
          <span className="hidden sm:inline text-[9px]">{isFront ? 'FRONT' : 'REAR'}</span>
        </button>

        {/* Diagnostics Button */}
        <button
          type="button"
          onClick={() => setDiagnosticsOpen(true)}
          data-testid="top-diagnostics-btn"
          aria-label="Open Device Capabilities & Diagnostics"
          className="hidden md:flex items-center gap-1 px-2.5 py-1.5 rounded-full font-mono text-[10px] tracking-widest uppercase bg-black/40 text-gray-300 border border-white/10 hover:text-white hover:border-white/20 transition-all cursor-pointer min-h-[38px]"
        >
          <span>DIAG</span>
        </button>

        {/* Optional Sync / Account Button */}
        {isCloudSyncEnabled() && (
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            data-testid="top-sync-btn"
            aria-label="Open Optional Account & Sync"
            className="hidden md:flex items-center gap-1 px-2.5 py-1.5 rounded-full font-mono text-[10px] tracking-widest uppercase bg-black/40 text-gray-300 border border-white/10 hover:text-white hover:border-white/20 transition-all cursor-pointer min-h-[38px]"
          >
            <span>SYNC</span>
          </button>
        )}

        {/* Keyboard Shortcuts Help (Desktop) */}
        {isDesktopStudio && (
          <button
            type="button"
            onClick={toggleShortcutHelp}
            data-testid="top-shortcuts-btn"
            aria-label="Open Keyboard Shortcuts"
            className="hidden lg:flex items-center justify-center w-9 h-9 rounded-full font-mono text-xs bg-black/40 text-gray-300 border border-white/10 hover:text-white hover:border-white/20 cursor-pointer"
          >
            ?
          </button>
        )}

        {/* Fullscreen Button */}
        <button
          type="button"
          onClick={toggleFullscreen}
          data-testid="toggle-fullscreen-btn"
          aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-full font-mono text-[10px] tracking-widest uppercase bg-black/40 text-gray-300 border border-white/10 hover:text-white hover:border-white/20 hover:bg-black/60 transition-all duration-150 cursor-pointer min-h-[38px]"
        >
          <span>{isFullscreen ? 'EXIT' : 'FS'}</span>
        </button>

        {/* Settings Sheet Button */}
        <button
          type="button"
          onClick={() => togglePanel('settings')}
          data-testid="open-settings-btn"
          aria-label="Open camera settings"
          className={`flex items-center justify-center w-9 h-9 min-h-[38px] rounded-full font-mono transition-all duration-150 border cursor-pointer ${
            isSettingsOpen
              ? 'bg-[#F5F5F0] text-black border-[#F5F5F0]'
              : 'bg-black/40 text-gray-300 border-white/10 hover:text-white hover:border-white/20 hover:bg-black/60'
          }`}
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
          </svg>
        </button>

        {/* Gallery Button */}
        <button
          type="button"
          onClick={() => togglePanel('gallery')}
          data-testid="toggle-gallery-btn"
          aria-label="Open photo gallery"
          className={`flex items-center justify-center gap-1.5 w-9 h-9 sm:w-auto sm:px-3 sm:py-1.5 min-h-[38px] rounded-full font-mono text-[10px] sm:text-xs tracking-widest uppercase transition-all duration-150 border cursor-pointer ${
            isGalleryOpen
              ? 'bg-[#F5F5F0] text-black border-[#F5F5F0] font-bold shadow-md'
              : 'bg-black/50 text-[#F5F5F0] border-white/15 hover:border-white/30 hover:bg-black/80'
          }`}
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="M21 15l-5-5L5 21" />
          </svg>
          <span className="hidden sm:inline">GALLERY</span>
        </button>
      </div>
    </header>
  );
};
