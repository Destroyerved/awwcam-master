import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { importImageFiles } from './photoImporter';
import { getDB, closeDB } from '../storage/db';
import { useGalleryStore } from '../stores/galleryStore';

describe('photoImporter', () => {
  beforeEach(async () => {
    const db = await getDB();
    await db.clear('photos');
    useGalleryStore.getState().clearGallery();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await closeDB();
  });

  it('imports valid JPEG files into IndexedDB and galleryStore', async () => {
    const jpegFile = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], 'street-shot.jpg', {
      type: 'image/jpeg',
    });

    const result = await importImageFiles([jpegFile]);
    expect(result.imported).toHaveLength(1);
    expect(result.rejected).toHaveLength(0);
    expect(result.imported[0].rawBlob).toBe(jpegFile);
    expect(useGalleryStore.getState().photoMetadataList).toHaveLength(1);
  });

  it('honestly rejects unsupported camera RAW files with clear guidance', async () => {
    const rawFile = new File([new Uint8Array([1, 2, 3, 4])], 'IMG_0042.CR2', {
      type: 'image/x-canon-cr2',
    });
    const dngFile = new File([new Uint8Array([1, 2, 3, 4])], 'capture.dng', {
      type: 'image/x-adobe-dng',
    });

    const result = await importImageFiles([rawFile, dngFile]);
    expect(result.imported).toHaveLength(0);
    expect(result.rejected).toHaveLength(2);
    expect(result.rejected[0].isRaw).toBe(true);
    expect(result.rejected[0].reason.toLowerCase()).toContain('cannot be decoded natively');
  });
});
