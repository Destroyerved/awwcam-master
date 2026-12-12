/**
 * Android app only: saves photos to the shared Pictures/Awwcam folder through the app's own
 * AwwcamGallery plugin (android/app/src/main/java/app/awwcam/camera/GallerySaverPlugin.java).
 * The Android WebView supports neither Web Share with files nor blob downloads, so the web
 * save path cannot work there. Photos saved this way stay on the phone if the app is removed.
 */
interface AwwcamGalleryPlugin {
  savePhoto(options: { data: string; fileName: string; mimeType: string }): Promise<{ uri: string }>;
}

// The plugin is a Proxy that forwards every property to native code, `then` included, so it must
// never be the resolved value of a promise: `await` would call AwwcamGallery.then() and hang.
let loading: Promise<{ gallery: AwwcamGalleryPlugin }> | null = null;

function loadPlugin(): Promise<{ gallery: AwwcamGalleryPlugin }> {
  loading ??= import('@capacitor/core').then(({ registerPlugin }) => ({
    gallery: registerPlugin<AwwcamGalleryPlugin>('AwwcamGallery'),
  }));
  return loading;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      resolve(dataUrl.slice(dataUrl.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Could not read photo'));
    reader.readAsDataURL(blob);
  });
}

export async function saveToNativeGallery(blob: Blob, filename: string): Promise<string> {
  const { gallery } = await loadPlugin();
  const { uri } = await gallery.savePhoto({
    data: await blobToBase64(blob),
    fileName: filename.replace(/[\\/]/g, '-'),
    mimeType: blob.type || 'image/jpeg',
  });
  return uri;
}
