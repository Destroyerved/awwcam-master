import { useUIStore } from '../stores/uiStore';
import { isNativeApp } from '../pwa/platform';
import { NATIVE_RESUME_EVENT } from './events';

/**
 * Android app only: the hardware back button closes the open sheet or panel (the same as
 * Escape on desktop) and steps back from the camera to the landing screen. From the landing
 * screen it sends the app to the background instead of killing it mid-session.
 *
 * It also re-broadcasts the activity's resume as a window event: the Android WebView can leave the
 * very first getUserMedia() call pending forever after the user grants camera access in the
 * system dialog, and the camera hook uses this event to retry.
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
  await App.addListener('resume', () => {
    window.dispatchEvent(new Event(NATIVE_RESUME_EVENT));
  });
}
