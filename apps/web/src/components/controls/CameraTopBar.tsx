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
import { lookName } from '../../digicams/looks';
import { FlashIcon, TimerIcon } from '../icons/CameraIcons';
import { getPhotoModeById } from '../../photoModes';
import { isCloudSyncEnabled } from '../../services/api/syncConfig';

const WORKSPACES = [
  { id: 'camera', label: 'Camera' },
  { id: 'studio', label: 'Studio' },
  { id: 'gallery', label: 'Gallery' },
] as const;

const ICON_BUTTON =
  'flex h-11 min-w-[44px] items-center justify-center gap-0.5 rounded-full outline-none transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-35 cursor-pointer';
const TEXT_BUTTON =
  'h-10 items-center rounded-full px-3 text-[13px] font-semibold text-gray-300 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-accent cursor-pointer';

export interface CameraTopBarProps {
  className?: string;
}

export const CameraTopBar: FC<CameraTopBarProps> = ({ className = '' }) => {
  const {
    togglePanel,
    activePanel,
    activeSidebar,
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
  const { timerMode, flashMode, cycleFlashMode, aspectRatio } = useCaptureStore();
  const { capabilities, torchOn, setTorchOn } = useCameraStore();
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
  const activeLook = getDigicamById(activeDigicamId, customProfiles);
  const activeEffect = activePhotoModeId && activePhotoModeId !== 'none' ? getPhotoModeById(activePhotoModeId) : null;
  const inUse = activeEffect ? activeEffect.name : lookName(activeLook);

  const handleCycleFlash = () => {
    if (captureMode === 'video') {
      if (capabilities.torch) setTorchOn(!torchOn);
    } else {
      cycleFlashMode();
    }
  };

  const isGalleryOpen = activePanel === 'gallery';
  const isSettingsOpen = activePanel === 'settings';

  const flashOn = captureMode === 'video' ? torchOn : flashMode === 'on';
  const flashAuto = captureMode === 'photo' && flashMode === 'auto';

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-30 pt-[max(0.5rem,env(safe-area-inset-top))] px-2 sm:px-5 pb-2 flex items-center justify-between pointer-events-none select-none transition-[margin] duration-200 ${
        isSidebarOpen ? 'sm:mr-[320px] md:mr-[340px] lg:mr-[360px]' : ''
      } ${className}`}
    >
      <div className="flex items-center gap-2 sm:gap-4 pointer-events-auto">
        <button
          type="button"
          onClick={() => setCurrentScreen('landing')}
          data-testid="back-to-world-btn"
          aria-label="Awwcam start screen"
          className="flex short:hidden min-h-[44px] flex-col justify-center rounded-xl px-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
        >
          <h1 className="font-display text-[15px] sm:text-base font-bold leading-none text-foreground">awwcam</h1>
          <span data-testid="camera-state-summary" className="mt-1 text-[11px] leading-none text-gray-400 max-sm:sr-only">
            {inUse}
          </span>
        </button>

        {/* Workspaces on a computer */}
        {isDesktopStudio && (
          <div
            data-testid="desktop-mode-switcher"
            role="tablist"
            aria-label="Workspace Mode"
            className="hidden lg:flex items-center gap-1 rounded-full bg-surface p-1"
          >
            {WORKSPACES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={desktopWorkspaceMode === id}
                data-testid={`mode-switch-${id}`}
                onClick={() => setDesktopWorkspaceMode(id)}
                className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent cursor-pointer ${
                  desktopWorkspaceMode === id ? 'bg-blush text-ink' : 'text-gray-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-0.5 sm:gap-1.5 pointer-events-auto">
        {/* On a phone these three are up here; on a wider screen the shutter row has room for them */}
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
              : `Flash mode: ${flashMode}`
          }
          className={`${ICON_BUTTON} sm:hidden short:!flex ${flashOn || flashAuto ? 'text-amber-300' : 'text-white'}`}
        >
          <FlashIcon state={flashOn ? 'on' : flashAuto ? 'auto' : 'off'} className="h-[22px] w-[22px]" />
        </button>

        <button
          type="button"
          onClick={() => togglePanel('timer')}
          disabled={recording || captureMode === 'video'}
          data-testid="top-timer-btn"
          aria-label={`Timer mode: ${timerMode > 0 ? `${timerMode} seconds` : 'off'}`}
          aria-expanded={activePanel === 'timer'}
          className={`${ICON_BUTTON} sm:hidden short:!flex ${timerMode > 0 ? 'text-amber-300' : 'text-white'}`}
        >
          <TimerIcon className="h-[22px] w-[22px]" />
          {timerMode > 0 && <span className="text-[13px] font-bold tabular-nums">{timerMode}</span>}
        </button>

        <button
          type="button"
          onClick={() => togglePanel('aspect_ratio')}
          disabled={recording}
          data-testid="top-ratio-btn"
          aria-label={`Format: ${aspectRatio}. Choose another`}
          aria-expanded={activePanel === 'aspect_ratio'}
          className={`${ICON_BUTTON} sm:hidden short:!flex text-white`}
        >
          <span className="rounded-lg border-[1.5px] border-current px-1.5 py-0.5 text-[12px] font-bold leading-tight">
            {aspectRatio === 'original' ? 'Full' : aspectRatio === 'custom' ? 'Custom' : aspectRatio}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setDiagnosticsOpen(true)}
          data-testid="top-diagnostics-btn"
          aria-label="Device check: what this device can do"
          className={`${TEXT_BUTTON} hidden md:flex short:!hidden`}
        >
          Device check
        </button>

        {isCloudSyncEnabled() && (
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            data-testid="top-sync-btn"
            aria-label="Sync: optional account and backup"
            className={`${TEXT_BUTTON} hidden md:flex short:!hidden`}
          >
            Sync
          </button>
        )}

        {isDesktopStudio && (
          <button
            type="button"
            onClick={toggleShortcutHelp}
            data-testid="top-shortcuts-btn"
            aria-label="Keyboard shortcuts"
            className={`${TEXT_BUTTON} hidden lg:flex`}
          >
            Shortcuts
          </button>
        )}

        <button
          type="button"
          onClick={toggleFullscreen}
          data-testid="toggle-fullscreen-btn"
          aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
          className={`${TEXT_BUTTON} hidden sm:flex short:!hidden`}
        >
          {isFullscreen ? 'Exit full screen' : 'Full screen'}
        </button>

        <button
          type="button"
          onClick={() => togglePanel('gallery')}
          data-testid="toggle-gallery-btn"
          aria-label="Gallery: open your photos"
          aria-expanded={isGalleryOpen}
          className={`${TEXT_BUTTON} min-h-[38px] hidden sm:flex short:!hidden`}
        >
          Gallery
        </button>

        <button
          type="button"
          onClick={() => togglePanel('settings')}
          data-testid="open-settings-btn"
          aria-label="Camera settings"
          aria-expanded={isSettingsOpen}
          className={`${ICON_BUTTON} ${isSettingsOpen ? 'text-accent' : 'text-white'}`}
        >
          <svg className="h-[22px] w-[22px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h9M18 7h2M4 17h2M11 17h9" />
            <circle cx="15.5" cy="7" r="2.4" />
            <circle cx="8.5" cy="17" r="2.4" />
          </svg>
        </button>
      </div>
    </header>
  );
};
