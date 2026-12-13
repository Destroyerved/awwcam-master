import { type FC, type ReactNode } from 'react';
import { useUIStore } from '../../stores/uiStore';
import { useCaptureStore } from '../../stores/captureStore';
import { useCameraStore } from '../../stores/cameraStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { useRecordingStore } from '../../stores/recordingStore';
import { getFormatPreset } from '../../capture/formatPresets';

export interface CameraTopBarProps {
  className?: string;
}

const TopButton: FC<{
  onClick: () => void;
  testId: string;
  label: string;
  active?: boolean;
  disabled?: boolean;
  children: ReactNode;
}> = ({ onClick, testId, label, active = false, disabled = false, children }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    data-testid={testId}
    aria-label={label}
    className={`flex h-10 min-w-10 items-center justify-center gap-1 rounded-full px-2.5 font-mono text-[11px] font-bold tracking-wider backdrop-blur-md transition-colors disabled:opacity-35 ${
      active ? 'bg-amber-400 text-black' : 'bg-black/45 text-white hover:bg-black/65'
    }`}
  >
    {children}
  </button>
);

const BoltIcon = () => (
  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M7 2v11h3v9l7-12h-4l4-8z" />
  </svg>
);

/**
 * Top controls: flash (a steady light in video mode), self-timer and photo format on the left,
 * settings on the right. Everything else lives in the settings sheet or the bottom controls.
 */
export const CameraTopBar: FC<CameraTopBarProps> = ({ className = '' }) => {
  const togglePanel = useUIStore((state) => state.togglePanel);
  const activeSidebar = useUIStore((state) => state.activeSidebar);
  const { timerMode, setTimerMode, flashMode, cycleFlashMode, aspectRatio } = useCaptureStore();
  const torchAvailable = useCameraStore((state) => state.capabilities.torch);
  const torchOn = useCameraStore((state) => state.torchOn);
  const setTorchOn = useCameraStore((state) => state.setTorchOn);
  const captureMode = useSettingsStore((state) => state.captureMode);
  const recording = useRecordingStore((state) => state.status !== 'idle');

  const cycleTimer = () => setTimerMode(timerMode === 0 ? 3 : timerMode === 3 ? 10 : 0);
  const formatLabel =
    aspectRatio === 'original' ? 'FULL' : getFormatPreset(aspectRatio)?.ratio ?? String(aspectRatio).toUpperCase();

  return (
    <header
      data-testid="camera-top-bar"
      className={`fixed inset-x-0 top-0 z-30 flex items-center justify-between px-3 pb-2 pt-[max(0.6rem,env(safe-area-inset-top))] pointer-events-none select-none transition-[margin] duration-200 ${
        activeSidebar !== 'none' ? 'sm:mr-[320px] md:mr-[340px] lg:mr-[360px]' : ''
      } ${className}`}
    >
      <div className="flex items-center gap-1.5 pointer-events-auto">
        {captureMode === 'video' ? (
          <TopButton
            onClick={() => setTorchOn(!torchOn)}
            testId="top-flash-btn"
            label={torchAvailable ? `Light: ${torchOn ? 'on' : 'off'}` : 'Light not available on this camera'}
            active={torchOn}
            disabled={!torchAvailable}
          >
            <BoltIcon />
            <span>{torchOn ? 'ON' : 'OFF'}</span>
          </TopButton>
        ) : (
          <TopButton onClick={cycleFlashMode} testId="top-flash-btn" label={`Flash: ${flashMode}`} active={flashMode === 'on'}>
            <BoltIcon />
            <span>{flashMode.toUpperCase()}</span>
          </TopButton>
        )}

        {captureMode === 'photo' && (
          <TopButton
            onClick={cycleTimer}
            testId="top-timer-btn"
            label={`Self-timer: ${timerMode > 0 ? `${timerMode} seconds` : 'off'}`}
            active={timerMode > 0}
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="12" cy="13" r="8" />
              <path d="M12 9v4l2.5 2.5M12 2v3M9 2h6" />
            </svg>
            {timerMode > 0 && <span>{timerMode}S</span>}
          </TopButton>
        )}

        <TopButton
          onClick={() => togglePanel('aspect_ratio')}
          testId="toggle-ratio-btn"
          label={`Format: ${formatLabel}. Change format`}
          disabled={recording}
        >
          <span>{formatLabel}</span>
        </TopButton>
      </div>

      <div className="pointer-events-auto">
        <TopButton onClick={() => togglePanel('settings')} testId="open-settings-btn" label="Settings">
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
          </svg>
        </TopButton>
      </div>
    </header>
  );
};
