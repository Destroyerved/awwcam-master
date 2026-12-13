import { type FC, type ReactNode } from 'react';
import { useUIStore } from '../../stores/uiStore';
import { useCaptureStore } from '../../stores/captureStore';
import { useCameraStore, getZoomRange } from '../../stores/cameraStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { useFrameStore } from '../../stores/frameStore';
import { useSettingsStore, type VideoQuality } from '../../stores/settingsStore';
import { useCameraControls } from '../../camera/CameraControlsContext';
import { getLensOptions } from '../../camera/lenses';
import { canAdjustExposure, canTapToFocus } from '../../camera/focus';
import { formatZoom } from '../../camera/zoom';
import { isNativeApp } from '../../pwa/platform';
import { openAppSettings } from '../../native/nativeSystem';
import { useFullscreen } from '../../hooks/useFullscreen';
import type { OutputResolution } from '../../types/capture';

const Section: FC<{ title: string; children: ReactNode }> = ({ title, children }) => (
  <section className="mb-5">
    <h3 className="mb-1.5 px-1 font-mono text-[10px] font-bold tracking-[0.2em] text-white/45">{title}</h3>
    <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-white/[0.05]">{children}</div>
  </section>
);

const ToggleRow: FC<{
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  testId: string;
}> = ({ label, hint, checked, onChange, testId }) => (
  <label className="flex min-h-[3.25rem] cursor-pointer items-center justify-between gap-4 px-4 py-2.5">
    <span>
      <span className="block text-sm text-white/90">{label}</span>
      {hint && <span className="block text-[11px] leading-snug text-white/45">{hint}</span>}
    </span>
    <input
      type="checkbox"
      role="switch"
      data-testid={testId}
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
      className="peer sr-only"
    />
    <span
      aria-hidden="true"
      className={`relative h-6 w-10 shrink-0 rounded-full transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-amber-300 ${
        checked ? 'bg-amber-400' : 'bg-white/20'
      }`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-[1.125rem]' : 'translate-x-0.5'
        }`}
      />
    </span>
  </label>
);

function ChoiceRow<T extends string>({
  label,
  value,
  options,
  onChange,
  testId,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  testId: string;
}) {
  return (
    <div className="flex min-h-[3.25rem] items-center justify-between gap-3 px-4 py-2">
      <span className="text-sm text-white/90">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex rounded-full bg-black/40 p-0.5">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            data-testid={`${testId}-${option.value}`}
            onClick={() => onChange(option.value)}
            className={`rounded-full px-3 py-1 font-mono text-[11px] font-bold transition-colors ${
              value === option.value ? 'bg-white/15 text-amber-300' : 'text-white/60 hover:text-white'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const FeatureRow: FC<{ label: string; value: string; on: boolean }> = ({ label, value, on }) => (
  <div className="flex items-center justify-between px-4 py-2.5 text-sm">
    <span className="text-white/80">{label}</span>
    <span className={`font-mono text-[11px] font-bold ${on ? 'text-emerald-300' : 'text-white/40'}`}>{value}</span>
  </div>
);

/** Everything a camera app keeps in its settings, in one sheet opened from the gear button. */
export const CameraSettingsSheet: FC = () => {
  const activePanel = useUIStore((state) => state.activePanel);
  const setActivePanel = useUIStore((state) => state.setActivePanel);
  const soundEnabled = useUIStore((state) => state.soundEnabled);
  const setSoundEnabled = useUIStore((state) => state.setSoundEnabled);
  const setCurrentScreen = useUIStore((state) => state.setCurrentScreen);
  const outputResolution = useCaptureStore((state) => state.outputResolution);
  const setOutputResolution = useCaptureStore((state) => state.setOutputResolution);
  const camera = useCameraStore();
  const dateStamp = useDigicamStore((state) => state.digicamSettings?.dateStamp ?? false);
  const setDigicamSetting = useDigicamStore((state) => state.setDigicamSetting);
  const guideId = useFrameStore((state) => state.settings.activeGuideId);
  const setActiveGuideId = useFrameStore((state) => state.setActiveGuideId);
  const settings = useSettingsStore();
  const controls = useCameraControls();
  const native = isNativeApp();
  const fullscreen = useFullscreen();

  if (activePanel !== 'settings') return null;
  const close = () => setActivePanel('none');

  const lenses = [
    ...getLensOptions(camera.devices, 'environment'),
    ...getLensOptions(camera.devices, 'user'),
  ];
  const caps = camera.capabilities;
  const zoomRange = getZoomRange(caps);

  return (
    <div
      className="fixed inset-0 z-[55] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center"
      onClick={close}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Camera settings"
        data-testid="camera-settings-sheet"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-md flex-col rounded-t-3xl border border-white/10 bg-neutral-950 text-white shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between px-5 pb-2 pt-4">
          <h2 className="font-mono text-xs font-bold tracking-[0.25em] text-white/80">SETTINGS</h2>
          <button
            type="button"
            onClick={close}
            data-testid="settings-close-btn"
            aria-label="Close settings"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20"
          >
            ✕
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          <Section title="PHOTO">
            <ToggleRow
              label="Review each photo"
              hint="Off: photos save the moment you shoot, like a phone camera"
              checked={settings.reviewAfterCapture}
              onChange={settings.setReviewAfterCapture}
              testId="setting-review"
            />
            {native && (
              <ToggleRow
                label="Save to phone gallery"
                hint="Also put photos in Pictures › Awwcam (videos always go to Movies › Awwcam)"
                checked={settings.saveToPhoneGallery}
                onChange={settings.setSaveToPhoneGallery}
                testId="setting-phone-gallery"
              />
            )}
            <ChoiceRow<OutputResolution>
              label="Photo quality"
              value={outputResolution}
              options={[
                { value: 'standard', label: 'STD' },
                { value: 'high', label: 'HIGH' },
                { value: 'maximum', label: 'MAX' },
              ]}
              onChange={setOutputResolution}
              testId="setting-photo-quality"
            />
            <ToggleRow label="Shutter sound" checked={soundEnabled} onChange={setSoundEnabled} testId="setting-sound" />
            <ToggleRow
              label="Mirror selfies"
              hint="Save front-camera shots the way the preview shows them"
              checked={camera.mirrorSelfies}
              onChange={camera.setMirrorSelfies}
              testId="setting-mirror"
            />
          </Section>

          <Section title="VIDEO">
            <ChoiceRow<VideoQuality>
              label="Video quality"
              value={settings.videoQuality}
              options={[
                { value: '720p', label: '720p' },
                { value: '1080p', label: '1080p' },
              ]}
              onChange={settings.setVideoQuality}
              testId="setting-video-quality"
            />
            <ToggleRow
              label="Record sound"
              checked={settings.recordAudio}
              onChange={settings.setRecordAudio}
              testId="setting-record-audio"
            />
          </Section>

          <Section title="VIEWFINDER">
            <ToggleRow
              label="Grid"
              checked={guideId === 'rule_of_thirds'}
              onChange={(on) => setActiveGuideId(on ? 'rule_of_thirds' : 'none')}
              testId="setting-grid"
            />
            <ToggleRow
              label="Date stamp"
              hint="The orange film-camera date in the corner of photos and videos"
              checked={dateStamp}
              onChange={(on) => setDigicamSetting('dateStamp', on)}
              testId="setting-date-stamp"
            />
          </Section>

          {lenses.length > 0 && (
            <Section title="CAMERAS ON THIS PHONE">
              {lenses.map((lens) => {
                const selected = lens.deviceId === camera.activeDeviceId;
                return (
                  <button
                    key={lens.deviceId}
                    type="button"
                    data-testid={`settings-lens-${lens.deviceId}`}
                    aria-pressed={selected}
                    onClick={() => {
                      if (!selected) void controls?.switchDevice(lens.deviceId);
                    }}
                    className="flex w-full items-center justify-between px-4 py-3 text-left text-sm hover:bg-white/5"
                  >
                    <span className={selected ? 'text-amber-300' : 'text-white/85'}>
                      {lens.facingMode === 'user' ? 'Front · ' : 'Back · '}
                      {lens.name}
                    </span>
                    {selected && <span className="font-mono text-[10px] font-bold text-amber-300">IN USE</span>}
                  </button>
                );
              })}
            </Section>
          )}

          <Section title="THIS CAMERA">
            <FeatureRow
              label="Zoom"
              on={Boolean(caps.zoom)}
              value={
                caps.zoom
                  ? `HARDWARE ${formatZoom(zoomRange.min)}–${formatZoom(zoomRange.max)}`
                  : `DIGITAL UP TO ${formatZoom(zoomRange.max)}`
              }
            />
            <FeatureRow label="Tap to focus" on={canTapToFocus(caps)} value={canTapToFocus(caps) ? 'YES' : 'NOT OFFERED'} />
            <FeatureRow
              label="Brightness control"
              on={canAdjustExposure(caps)}
              value={caps.exposure ? `${caps.exposure.min} TO +${caps.exposure.max} EV` : 'NOT OFFERED'}
            />
            <FeatureRow label="Flash LED" on={caps.torch} value={caps.torch ? 'YES' : 'NOT OFFERED'} />
            {camera.trackResolution && (
              <FeatureRow
                label="Camera feed"
                on
                value={`${camera.trackResolution.width}×${camera.trackResolution.height}`}
              />
            )}
          </Section>

          <Section title="APP">
            {!native && fullscreen.isSupported && (
              <ToggleRow
                label="Full screen"
                hint="Hide the browser bars"
                checked={fullscreen.isFullscreen}
                onChange={() => void fullscreen.toggleFullscreen()}
                testId="setting-fullscreen"
              />
            )}
            <button
              type="button"
              data-testid="settings-collection-btn"
              onClick={() => {
                close();
                setCurrentScreen('landing');
              }}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-sm text-white/85 hover:bg-white/5"
            >
              Camera collection <span aria-hidden="true">›</span>
            </button>
            {native && (
              <button
                type="button"
                data-testid="settings-permissions-btn"
                onClick={() => void openAppSettings()}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-sm text-white/85 hover:bg-white/5"
              >
                Camera and microphone permissions <span aria-hidden="true">›</span>
              </button>
            )}
            <div className="flex items-center justify-between px-4 py-3 text-sm">
              <span className="text-white/60">Version</span>
              <span className="font-mono text-xs text-white/60">{__APP_VERSION__}</span>
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
};
