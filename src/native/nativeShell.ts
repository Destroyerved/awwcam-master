import { useUIStore } from '../stores/uiStore';
import { useCaptureStore } from '../stores/captureStore';
import { useDigicamStore } from '../stores/digicamStore';
import { isNativeApp } from '../pwa/platform';
import { NATIVE_RESUME_EVENT } from './events';

/**
 * Android app only: the hardware back button closes the open sheet, panel or review (the same
 * as Escape on desktop). With nothing open, on the camera or the landing screen, it sends the app
 * to the background like a phone camera, instead of killing it mid-session.
 *
 * It also re-broadcasts the activity's resume as a window event: the Android WebView can leave the
 * very first getUserMedia() call pending forever after the user grants camera access in the
 * system dialog, and the camera hook uses this event to retry.
 */
/** True when the camera shows nothing but the viewfinder and its controls. */
export function isCameraScreenClear(): boolean {
  const ui = useUIStore.getState();
  return (
    ui.activeSidebar === 'none' &&
    ui.activePanel === 'none' &&
    !ui.isFiltersSidebarOpen &&
    !ui.isPhotoModeSidebarOpen &&
    !ui.isAdjustOpen &&
    !useDigicamStore.getState().isDigicamSidebarOpen &&
    useCaptureStore.getState().flowState !== 'reviewing'
  );
}

export async function initNativeShell(): Promise<void> {
  if (!isNativeApp()) return;

  const { App } = await import('@capacitor/app');
  await App.addListener('backButton', () => {
    if (useUIStore.getState().currentScreen === 'landing' || isCameraScreenClear()) {
      void App.minimizeApp();
      return;
    }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
  await App.addListener('resume', () => {
    window.dispatchEvent(new Event(NATIVE_RESUME_EVENT));
  });
}
