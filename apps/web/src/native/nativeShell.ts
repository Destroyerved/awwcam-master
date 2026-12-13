/**
 * Web/PWA build no longer embeds a Capacitor Android WebView shell; Android ships natively
 * in `apps/android-native`. This stub remains as a clean initialization hook for PWA lifecycle
 * wiring without importing Capacitor packages.
 */
export async function initNativeShell(): Promise<void> {
  // No-op in pure PWA/browser mode.
}
