import { useEffect, useState, type FC } from 'react';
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
 * iOS has no install API, so Safari users get Share → Add to Home Screen instructions;
 * Chromium browsers get a one-tap INSTALL button.
 */
export const InstallHint: FC = () => {
  const currentScreen = useUIStore((state) => state.currentScreen);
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

  if (dismissed || !canOffer || currentScreen !== 'landing' || isStandaloneDisplay() || isNativeApp()) {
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
      className="fixed left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-sm flex items-start gap-3 px-3.5 py-3 bg-[#0A0A0A]/95 border border-white/15 rounded-lg text-[#F5F5F0] shadow-2xl backdrop-blur-xl animate-in fade-in slide-in-from-bottom-2 duration-200"
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + 5.5rem)' }}
    >
      <img src="/pwa-64x64.png" alt="" className="w-10 h-10 rounded-md shrink-0" />

      <div className="flex-1 min-w-0">
        <p className="font-mono text-[11px] font-bold tracking-widest uppercase">Install Awwcam</p>
        {ios ? (
          <p data-testid="install-hint-ios-steps" className="mt-1 text-[11px] leading-snug text-gray-300">
            Tap <span className="font-semibold text-white">Share</span>{' '}
            <svg viewBox="0 0 16 16" className="inline w-3.5 h-3.5 -mt-0.5 fill-none stroke-current stroke-[1.5]" aria-hidden="true">
              <path d="M8 10V2M5 4.5 8 1.5l3 3M3.5 7H3v7.5h10V7h-.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>{' '}
            then <span className="font-semibold text-white">Add to Home Screen</span>. It opens full screen,
            works offline and keeps your photos on this phone.
          </p>
        ) : (
          <p className="mt-1 text-[11px] leading-snug text-gray-300">
            Full screen, works offline and keeps your photos on this device.
          </p>
        )}
        {!ios && (
          <button
            type="button"
            onClick={install}
            data-testid="install-hint-install-btn"
            className="mt-2 px-3 py-1.5 bg-[#F5F5F0] text-black font-mono text-[10px] font-bold tracking-widest uppercase rounded-sm cursor-pointer"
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
        className="text-gray-400 hover:text-white px-1 text-xs font-mono cursor-pointer"
      >
        ✕
      </button>
    </aside>
  );
};
