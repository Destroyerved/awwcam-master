import { useUIStore } from '../stores/uiStore';
import { isNativeApp } from '../pwa/platform';

/**
 * Android app only: the hardware back button closes the open sheet or panel (the same as
 * Escape on desktop) and steps back from the camera to the landing screen. From the landing
 * screen it sends the app to the background instead of killing it mid-session.
 */
export async function initNativeShell(): Promise<void> {
  if (!isNativeApp()) return;

  const { App } = await import('@capacitor/app');
  await App.addListener('backButton', () => {
    if (useUIStore.getState().currentScreen === 'landing') {
      void App.minimizeApp();
      return;
    }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
}
