import { useState, useEffect } from 'react';

export interface SavePhotoOptions {
  blob: Blob;
  filename: string;
  title?: string;
}

export interface SavePhotoResult {
  success: boolean;
  method: 'shared' | 'downloaded';
  cancelled?: boolean;
  error?: unknown;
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
    setCanShare(canShareFiles());
  }, []);

  return canShare;
}

/**
 * Executes a fallback anchor download for desktop browsers and environments
 * where Web Share API / File sharing is not supported.
 */
export function triggerAnchorDownload(blob: Blob, filename: string): void {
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
}

/**
 * Saves a photo to the device:
 * 1. Web Share API with File (on mobile with share support) -> opens native "Save Image" / "Save to Photos" sheet.
 * 2. Anchor download `<a download>` fallback (on desktop / unsupported browsers).
 */
export async function savePhotoToDevice({
  blob,
  filename,
  title,
}: SavePhotoOptions): Promise<SavePhotoResult> {
  const mimeType = blob.type || 'image/jpeg';
  const safeFilename = filename.endsWith('.jpg') || filename.endsWith('.jpeg')
    ? filename
    : `${filename}.jpg`;

  let file: File | null = null;
  try {
    file = new File([blob], safeFilename, { type: mimeType });
  } catch {
    file = null;
  }

  // Check if Web Share API with files is available and supports this file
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
      // If user cancelled/dismissed the share sheet, treat as cancelled rather than error
      const isAbort =
        (err instanceof DOMException && (err.name === 'AbortError' || err.name === 'NotAllowedError')) ||
        (typeof err === 'object' && err !== null && 'name' in err && (err as { name?: string }).name === 'AbortError');

      if (isAbort) {
        return { success: true, method: 'shared', cancelled: true };
      }

      console.warn('[savePhotoToDevice] Web Share API failed, falling back to anchor download:', err);
      // Fallback to anchor download on non-abort share errors
      triggerAnchorDownload(blob, safeFilename);
      return { success: true, method: 'downloaded', cancelled: false };
    }
  }

  // Fallback for desktop / environments without Web Share file support
  triggerAnchorDownload(blob, safeFilename);
  return { success: true, method: 'downloaded', cancelled: false };
}
