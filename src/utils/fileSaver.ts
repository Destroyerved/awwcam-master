import { useState, useEffect } from 'react';
import { isNativeApp } from '../pwa/platform';
import { saveToNativeGallery, saveVideoToNativeGallery } from '../native/nativeGallery';

export interface SavePhotoOptions {
  blob: Blob;
  filename?: string;
  title?: string;
}

export interface SavePhotoResult {
  success: boolean;
  method: 'shared' | 'downloaded' | 'opened_in_tab' | 'saved_to_gallery';
  cancelled?: boolean;
  error?: unknown;
}

/**
 * Generates a standard photo filename: awwcam-{timestamp}.jpg
 */
export function formatPhotoFilename(timestamp = Date.now()): string {
  return `awwcam-${timestamp}.jpg`;
}

/**
 * Safely checks if the browser supports sharing files via the Web Share API.
 * Evaluated without throwing even in SSR, non-secure contexts, or older browsers.
 */
export function canShareFiles(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    const testFile = new File([new Blob([''])], 'test.jpg', { type: 'image/jpeg' });
    return navigator.canShare({ files: [testFile] });
  } catch {
    return false;
  }
}

/**
 * React hook that evaluates Web Share API file-sharing capability once on mount.
 */
export function useCanShareFiles(): boolean {
  const [canShare, setCanShare] = useState<boolean>(false);

  useEffect(() => {
    // The Android app saves straight to the gallery, so it shows SAVE rather than DOWNLOAD
    setCanShare(isNativeApp() || canShareFiles());
  }, []);

  return canShare;
}

/**
 * Executes an anchor download for desktop browsers and environments
 * where Web Share API / File sharing is not supported.
 */
export function triggerAnchorDownload(blob: Blob, filename: string): boolean {
  try {
    const downloadUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();

    requestAnimationFrame(() => {
      if (document.body.contains(a)) {
        document.body.removeChild(a);
      }
      URL.revokeObjectURL(downloadUrl);
    });
    return true;
  } catch (err) {
    console.warn('[triggerAnchorDownload] Anchor download failed:', err);
    return false;
  }
}

/**
 * Fallback to open the image blob in a new tab/window if direct download is blocked.
 */
export function openImageInNewTab(blob: Blob): boolean {
  try {
    const url = URL.createObjectURL(blob);
    const win = window.open(url, '_blank');
    if (win) {
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      return true;
    }
    return false;
  } catch (err) {
    console.warn('[openImageInNewTab] Failed to open image in new tab:', err);
    return false;
  }
}

/**
 * Saves a photo to the user's device with a 3-tier fallback strategy:
 * 1. Web Share API with File (preferred on mobile -> opens native "Save to Photos" / "Save Image" sheet).
 * 2. Anchor download `<a download>` (preferred on desktop and fallback on unsupported browsers).
 * 3. Open in new tab (`window.open`) if direct download is blocked.
 * 
 * Never uses gallery thumbnails; always uses the actual high-resolution processed image blob.
 */
export async function savePhotoToDevice({
  blob,
  filename,
  title,
}: SavePhotoOptions): Promise<SavePhotoResult> {
  const safeFilename = filename
    ? filename.endsWith('.jpg') || filename.endsWith('.jpeg')
      ? filename
      : `${filename}.jpg`
    : formatPhotoFilename();

  const mimeType = blob.type || 'image/jpeg';

  // 0. Android app: write into the "Awwcam" gallery album
  if (isNativeApp()) {
    try {
      await saveToNativeGallery(blob, safeFilename);
      return { success: true, method: 'saved_to_gallery', cancelled: false };
    } catch (err) {
      console.warn('[savePhotoToDevice] Saving to the Android gallery failed:', err);
      return { success: false, method: 'saved_to_gallery', cancelled: false, error: err };
    }
  }

  let file: File | null = null;
  try {
    file = new File([blob], safeFilename, { type: mimeType });
  } catch {
    file = null;
  }

  // 1. Tier 1: Web Share API with File (Mobile / Supported browsers)
  if (file && canShareFiles()) {
    try {
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: title || safeFilename,
        });
        return { success: true, method: 'shared', cancelled: false };
      }
    } catch (err: unknown) {
      // If user dismissed the share sheet, treat as cancelled
      const isAbort =
        (err instanceof DOMException && (err.name === 'AbortError' || err.name === 'NotAllowedError')) ||
        (typeof err === 'object' && err !== null && 'name' in err && (err as { name?: string }).name === 'AbortError');

      if (isAbort) {
        return { success: true, method: 'shared', cancelled: true };
      }

      console.warn('[savePhotoToDevice] Web Share API failed, falling back to anchor download:', err);
    }
  }

  // 2. Tier 2: Standard Anchor Download
  const downloadSuccess = triggerAnchorDownload(blob, safeFilename);
  if (downloadSuccess) {
    return { success: true, method: 'downloaded', cancelled: false };
  }

  // 3. Tier 3: New Tab Fallback
  const newTabSuccess = openImageInNewTab(blob);
  if (newTabSuccess) {
    return { success: true, method: 'opened_in_tab', cancelled: false };
  }

  return { success: false, method: 'downloaded', cancelled: false, error: new Error('Unable to initiate save action') };
}

/**
 * Saves a recorded video: into Movies/Awwcam in the Android app, otherwise through the share
 * sheet (iPhone: "Save Video" puts it in Photos) or as a download.
 */
export async function saveVideoToDevice(
  blob: Blob,
  filename: string,
  onProgress?: (fraction: number) => void
): Promise<SavePhotoResult> {
  if (isNativeApp()) {
    try {
      await saveVideoToNativeGallery(blob, filename, onProgress);
      return { success: true, method: 'saved_to_gallery', cancelled: false };
    } catch (err) {
      console.warn('[saveVideoToDevice] Saving to the Android gallery failed:', err);
      return { success: false, method: 'saved_to_gallery', cancelled: false, error: err };
    }
  }

  let file: File | null = null;
  try {
    file = new File([blob], filename, { type: blob.type.split(';')[0] || 'video/mp4' });
  } catch {
    file = null;
  }
  if (file && canShareFiles()) {
    try {
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: filename });
        return { success: true, method: 'shared', cancelled: false };
      }
    } catch (err: unknown) {
      if (typeof err === 'object' && err !== null && (err as { name?: string }).name === 'AbortError') {
        return { success: true, method: 'shared', cancelled: true };
      }
      console.warn('[saveVideoToDevice] Web Share API failed, falling back to download:', err);
    }
  }

  if (triggerAnchorDownload(blob, filename)) {
    return { success: true, method: 'downloaded', cancelled: false };
  }
  return { success: false, method: 'downloaded', cancelled: false, error: new Error('Unable to save the video') };
}
