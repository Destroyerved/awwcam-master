/**
 * Android app only: opens system screens the WebView cannot reach, through the app's own
 * AwwcamSystem plugin (android/app/src/main/java/app/awwcam/camera/SystemPlugin.java).
 */
interface AwwcamSystemPlugin {
  openAppSettings(): Promise<void>;
}

// Wrapped in an object: the plugin is a Proxy whose `then` is a native call, so it must never
// be the resolved value of a promise (see nativeGallery.ts).
let loading: Promise<{ system: AwwcamSystemPlugin }> | null = null;

function loadPlugin(): Promise<{ system: AwwcamSystemPlugin }> {
  loading ??= import('@capacitor/core').then(({ registerPlugin }) => ({
    system: registerPlugin<AwwcamSystemPlugin>('AwwcamSystem'),
  }));
  return loading;
}

/** Opens Awwcam's page in Android Settings so the user can allow the camera again. */
export async function openAppSettings(): Promise<void> {
  const { system } = await loadPlugin();
  await system.openAppSettings();
}
