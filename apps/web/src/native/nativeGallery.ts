/**
 * Legacy Capacitor gallery bridge stub. Native Android saving is handled directly via
 * MediaStore in `apps/android-native`; browsers use Web Share / anchor download.
 */
export async function saveToNativeGallery(_blob: Blob, _filename: string): Promise<string> {
  throw new Error('Native Capacitor bridge is not available in pure Web/PWA builds');
}
