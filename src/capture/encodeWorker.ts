/**
 * Web Worker for encoding ImageBitmap to JPEG Blob off the main thread.
 * Uses OffscreenCanvas.convertToBlob() where supported (Chrome, Edge, Firefox 105+).
 *
 * Protocol:
 *   Main → Worker: { id, bitmap: ImageBitmap, quality: number }
 *   Worker → Main: { id, blob: Blob } | { id, error: string }
 */

self.onmessage = async (e: MessageEvent) => {
  const { id, bitmap, quality } = e.data as {
    id: number;
    bitmap: ImageBitmap;
    quality: number;
  };

  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get 2D context on OffscreenCanvas');
    }

    ctx.drawImage(bitmap, 0, 0);
    bitmap.close(); // Release the transferred bitmap immediately

    const blob = await canvas.convertToBlob({
      type: 'image/jpeg',
      quality,
    });

    self.postMessage({ id, blob });
  } catch (err) {
    // Close the bitmap even on failure to avoid leaks
    try {
      bitmap.close();
    } catch {
      // Already closed or invalid
    }

    self.postMessage({
      id,
      error: err instanceof Error ? err.message : 'Encoding failed',
    });
  }
};
