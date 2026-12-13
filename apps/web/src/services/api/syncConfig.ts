/**
 * Cloud sync is optional. Photos always live on the device first; uploads only run when a
 * backend is configured at build time with VITE_API_URL (or in local dev, where the bundled
 * server listens on http://localhost:3000).
 *
 * Hosted PWA and APK builds without VITE_API_URL stay fully offline: nothing is queued,
 * no sync buttons are shown and no request ever leaves the device.
 */
export function isCloudSyncEnabled(): boolean {
  const env = import.meta.env;
  if (env.VITE_ENABLE_SYNC === 'false') return false;
  return Boolean(env.DEV || env.VITE_API_URL);
}
