import { useEffect, useState, type FC } from 'react';
import { isDemoCamera } from '../capture/demoCamera';
import { useCameraStore } from '../stores/cameraStore';
import { useCaptureStore } from '../stores/captureStore';
import { useUIStore } from '../stores/uiStore';
import { isIosDevice, isNativeApp, isStandaloneDisplay } from './platform';

const DISMISSED_KEY = 'awwcam.installHintDismissed';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function writeDismissed(): void {
  try {
    localStorage.setItem(DISMISSED_KEY, '1');
  } catch {
    // Private mode or blocked storage: the hint simply shows again next visit
  }
}

/**
 * Invites the user to install Awwcam on the home screen.
 * A phone sees it on the camera right after the swipe hint, because an iPhone keeps the photos taken
 * in Safari apart from those of the installed app. The demo is left alone.
 * iOS has no install API, so Safari users get Share → Add to Home Screen instructions;
 * Chromium browsers get a one-tap INSTALL button.
 */
export const InstallHint: FC = () => {
  const currentScreen = useUIStore((state) => state.currentScreen);
  const swipeHintDone = useUIStore((state) => state.hasSeenFirstTimeHint);
  const somethingIsOpen = useUIStore((state) => state.activePanel === 'gallery' || state.activeSidebar !== 'none');
  const showsPhoto = useCaptureStore((state) => state.flowState !== 'idle');
  const showsDemo = useCameraStore((state) => isDemoCamera(state.activeDeviceId));
  const [dismissed, setDismissed] = useState(readDismissed);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => setInstallEvent(null);

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const ios = isIosDevice();
  const canOffer = ios || installEvent !== null;
  const isPhone = ios || (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  const onCamera = currentScreen === 'camera' && isPhone && swipeHintDone && !showsDemo && !somethingIsOpen && !showsPhoto;

  if (dismissed || !canOffer || !(currentScreen === 'landing' || onCamera) || isStandaloneDisplay() || isNativeApp()) {
    return null;
  }

  const dismiss = () => {
    writeDismissed();
    setDismissed(true);
  };

  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  };

  return (
    <aside
      role="dialog"
      aria-label="Install Awwcam"
      data-testid="install-hint"
      className="fixed left-1/2 z-[60] flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-start gap-3 rounded-3xl bg-blush py-3.5 pl-4 pr-2 text-ink shadow-2xl duration-200 animate-in fade-in"
      style={onCamera ? { top: 'calc(env(safe-area-inset-top) + 4.5rem)' } : { bottom: 'calc(env(safe-area-inset-bottom) + 5.5rem)' }}
    >
      <img src={`${import.meta.env.BASE_URL}pwa-64x64.png`} alt="" className="h-11 w-11 shrink-0 rounded-xl" />

      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold">{ios ? 'Put Awwcam on your home screen' : 'Install Awwcam'}</p>
        {ios ? (
          <p data-testid="install-hint-ios-steps" className="mt-1 text-[13px] leading-snug">
            Tap <span className="font-bold">Share</span>{' '}
            <svg viewBox="0 0 16 16" className="inline w-3.5 h-3.5 -mt-0.5 fill-none stroke-current stroke-[1.5]" aria-hidden="true">
              <path d="M8 10V2M5 4.5 8 1.5l3 3M3.5 7H3v7.5h10V7h-.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>{' '}
            then <span className="font-bold">Add to Home Screen</span>. Best before your first
            photos: the ones you take here stay in Safari.
          </p>
        ) : (
          <p className="mt-1 text-[13px] leading-snug">
            It opens full screen and works without internet.
          </p>
        )}
        {!ios && (
          <button
            type="button"
            onClick={install}
            data-testid="install-hint-install-btn"
            className="mt-2.5 cursor-pointer rounded-full bg-accent-deep px-4 py-2 text-[13px] font-bold text-white outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            Install
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={dismiss}
        data-testid="install-hint-dismiss-btn"
        aria-label="Dismiss install hint"
        className="cursor-pointer rounded-full px-3 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ink"
      >
        ✕
      </button>
    </aside>
  );
};
