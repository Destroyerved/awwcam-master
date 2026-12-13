import { useEffect, type FC } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

/**
 * Registers the service worker and tells the user when Awwcam is cached for offline use
 * or when a new version is waiting. Updates apply only when the user taps RELOAD.
 */
export const UpdateToast: FC = () => {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error) {
      console.debug('[PWA] Service worker registration failed:', error);
    },
  });

  useEffect(() => {
    if (!offlineReady) return;
    const timer = setTimeout(() => setOfflineReady(false), 4000);
    return () => clearTimeout(timer);
  }, [offlineReady, setOfflineReady]);

  if (!offlineReady && !needRefresh) return null;

  return (
    <aside
      role="status"
      aria-live="polite"
      data-testid="pwa-update-toast"
      className="fixed left-1/2 -translate-x-1/2 z-[70] flex items-center gap-3 px-3.5 py-2 bg-[#0A0A0A]/95 border border-white/15 rounded-full text-[#F5F5F0] shadow-2xl backdrop-blur-xl font-mono text-[10px] tracking-widest uppercase whitespace-nowrap"
      style={{ top: 'calc(env(safe-area-inset-top) + 0.75rem)' }}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-[#E8492A]" aria-hidden="true" />
      {needRefresh ? (
        <>
          <span>New version ready</span>
          <button
            type="button"
            onClick={() => updateServiceWorker(true)}
            className="px-2 py-0.5 bg-[#F5F5F0] text-black font-bold rounded-full cursor-pointer"
          >
            Reload
          </button>
          <button
            type="button"
            onClick={() => setNeedRefresh(false)}
            aria-label="Dismiss update"
            className="text-gray-400 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </>
      ) : (
        <span>Ready to work offline</span>
      )}
    </aside>
  );
};
