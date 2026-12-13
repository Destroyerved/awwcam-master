/**
 * Android app only: saves photos to the shared Pictures/Awwcam folder (videos to Movies/Awwcam)
 * through the app's own
 * AwwcamGallery plugin (android/app/src/main/java/app/awwcam/camera/GallerySaverPlugin.java).
 * The Android WebView supports neither Web Share with files nor blob downloads, so the web
 * save path cannot work there. Photos saved this way stay on the phone if the app is removed.
 */
interface AwwcamGalleryPlugin {
  savePhoto(options: { data: string; fileName: string; mimeType: string }): Promise<{ uri: string }>;
  beginVideo(options: { fileName: string; mimeType: string }): Promise<{ id: string }>;
  appendVideo(options: { id: string; data: string }): Promise<void>;
  finishVideo(options: { id: string }): Promise<{ uri: string }>;
  abortVideo(options: { id: string }): Promise<void>;
}

/** Bytes per bridge call when sending a video (base64 makes each call about a third bigger) */
export const VIDEO_CHUNK_BYTES = 1024 * 1024;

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
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file'));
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

/**
 * Saves a recorded video to Movies/Awwcam. The file goes across in 1 MB pieces so a long clip
 * never has to exist as one giant string; `onProgress` gets 0..1 as it goes.
 */
export async function saveVideoToNativeGallery(
  blob: Blob,
  filename: string,
  onProgress?: (fraction: number) => void
): Promise<string> {
  const { gallery } = await loadPlugin();
  const { id } = await gallery.beginVideo({
    fileName: filename.replace(/[\\/]/g, '-'),
    mimeType: blob.type.split(';')[0] || 'video/mp4',
  });
  try {
    for (let offset = 0; offset < blob.size; offset += VIDEO_CHUNK_BYTES) {
      const chunk = blob.slice(offset, offset + VIDEO_CHUNK_BYTES);
      await gallery.appendVideo({ id, data: await blobToBase64(chunk) });
      onProgress?.(Math.min(1, (offset + VIDEO_CHUNK_BYTES) / blob.size));
    }
    const { uri } = await gallery.finishVideo({ id });
    return uri;
  } catch (err) {
    await gallery.abortVideo({ id }).catch(() => undefined);
    throw err;
  }
}
