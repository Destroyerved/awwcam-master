import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { photoRepository, generateThumbnail, StorageQuotaExceededError } from './photoRepository';
import * as dbModule from './db';
import { getDB, closeDB } from './db';
import { DEFAULT_ADJUSTMENT_VALUES } from '../types/filter';

describe('photoRepository', () => {
  beforeEach(async () => {
    const db = await getDB();
    await db.clear('photos');
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await closeDB();
  });

  it('saves a photo with auto-generated thumbnail, dimensions, and metadata', async () => {
    const photoBlob = new Blob(['sample-jpeg-bytes'], { type: 'image/jpeg' });

    const saved = await photoRepository.savePhoto({
      blob: photoBlob,
      filterId: 'noir',
      adjustments: { ...DEFAULT_ADJUSTMENT_VALUES, contrast: 25 },
      aspectRatio: '4:3',
      width: 1920,
      height: 1440,
      filename: 'mono-2026-09-08-12-00-00.jpg',
    });

    expect(saved.id).toBeDefined();
    expect(saved.id.startsWith('photo_')).toBe(true);
    expect(saved.blob).toBe(photoBlob);
    expect(saved.thumbnailBlob).toBeInstanceOf(Blob);
    expect(saved.filterId).toBe('noir');
    expect(saved.adjustments.contrast).toBe(25);
    expect(saved.aspectRatio).toBe('4:3');
    expect(saved.width).toBe(1920);
    expect(saved.height).toBe(1440);
    expect(saved.filename).toBe('mono-2026-09-08-12-00-00.jpg');

    // Verify stored in IDB
    const fetched = await photoRepository.getPhoto(saved.id);
    expect(fetched).toBeDefined();
    expect(fetched?.id).toBe(saved.id);
    expect(fetched?.filename).toBe('mono-2026-09-08-12-00-00.jpg');
  });

  it('retrieves all photos sorted in reverse chronological order', async () => {
    const photoBlob1 = new Blob(['photo-1'], { type: 'image/jpeg' });
    const photoBlob2 = new Blob(['photo-2'], { type: 'image/jpeg' });
    const photoBlob3 = new Blob(['photo-3'], { type: 'image/jpeg' });

    await photoRepository.savePhoto({
      blob: photoBlob1,
      timestamp: 1000,
      filterId: 'classic',
      adjustments: DEFAULT_ADJUSTMENT_VALUES,
      aspectRatio: '4:3',
      width: 1920,
      height: 1440,
      filename: 'mono-1.jpg',
    });

    await photoRepository.savePhoto({
      blob: photoBlob2,
      timestamp: 3000,
      filterId: 'noir',
      adjustments: DEFAULT_ADJUSTMENT_VALUES,
      aspectRatio: '1:1',
      width: 1440,
      height: 1440,
      filename: 'mono-2.jpg',
    });

    await photoRepository.savePhoto({
      blob: photoBlob3,
      timestamp: 2000,
      filterId: 'high-contrast',
      adjustments: DEFAULT_ADJUSTMENT_VALUES,
      aspectRatio: '16:9',
      width: 1920,
      height: 1080,
      filename: 'mono-3.jpg',
    });

    const all = await photoRepository.getAllPhotos();
    expect(all).toHaveLength(3);
    // Reverse chronological: timestamp 3000, then 2000, then 1000
    expect(all[0].filename).toBe('mono-2.jpg');
    expect(all[1].filename).toBe('mono-3.jpg');
    expect(all[2].filename).toBe('mono-1.jpg');
  });

  it('deletes a photo by ID', async () => {
    const saved = await photoRepository.savePhoto({
      blob: new Blob(['bytes'], { type: 'image/jpeg' }),
      filterId: 'classic',
      adjustments: DEFAULT_ADJUSTMENT_VALUES,
      aspectRatio: '4:3',
      width: 1920,
      height: 1440,
    });

    let fetched = await photoRepository.getPhoto(saved.id);
    expect(fetched).toBeDefined();

    await photoRepository.deletePhoto(saved.id);

    fetched = await photoRepository.getPhoto(saved.id);
    expect(fetched).toBeUndefined();
  });

  it('clears all photos', async () => {
    await photoRepository.savePhoto({
      blob: new Blob(['bytes-1'], { type: 'image/jpeg' }),
      filterId: 'classic',
      adjustments: DEFAULT_ADJUSTMENT_VALUES,
      aspectRatio: '4:3',
      width: 1920,
      height: 1440,
    });

    await photoRepository.savePhoto({
      blob: new Blob(['bytes-2'], { type: 'image/jpeg' }),
      filterId: 'noir',
      adjustments: DEFAULT_ADJUSTMENT_VALUES,
      aspectRatio: '1:1',
      width: 1000,
      height: 1000,
    });

    expect(await photoRepository.getAllPhotos()).toHaveLength(2);

    await photoRepository.clearAllPhotos();

    expect(await photoRepository.getAllPhotos()).toHaveLength(0);
  });

  it('generateThumbnail creates a scaled thumbnail Blob', async () => {
    const srcBlob = new Blob(['sample-image'], { type: 'image/jpeg' });
    const thumb = await generateThumbnail(srcBlob, 240);
    expect(thumb).toBeInstanceOf(Blob);
  });

  it('handles quota-exceeded errors gracefully by throwing StorageQuotaExceededError without retrying', async () => {
    const db = await getDB();
    const quotaError = new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    const putSpy = vi.spyOn(db, 'put').mockRejectedValueOnce(quotaError);

    await expect(
      photoRepository.savePhoto({
        blob: new Blob(['huge-bytes'], { type: 'image/jpeg' }),
        filterId: 'classic',
        adjustments: DEFAULT_ADJUSTMENT_VALUES,
        aspectRatio: '4:3',
        width: 1920,
        height: 1440,
      })
    ).rejects.toThrow(StorageQuotaExceededError);

    // Quota errors shouldn't be retried
    expect(putSpy).toHaveBeenCalledTimes(1);
  });

  it('retries on transient database error and succeeds on subsequent attempt', async () => {
    const db = await getDB();
    const transientError = new Error('TransactionInactiveError');

    vi.spyOn(db, 'put').mockRejectedValueOnce(transientError);

    const saved = await photoRepository.savePhoto({
      blob: new Blob(['retry-bytes'], { type: 'image/jpeg' }),
      filterId: 'classic',
      adjustments: DEFAULT_ADJUSTMENT_VALUES,
      aspectRatio: '4:3',
      width: 1920,
      height: 1440,
    });

    expect(saved).toBeDefined();
    expect(saved.id).toBeDefined();

    // Verify record was persisted on subsequent attempt
    const fetched = await photoRepository.getPhoto(saved.id);
    expect(fetched).toBeDefined();
    expect(fetched?.id).toBe(saved.id);
  });

  it('throws error when all retry attempts fail', async () => {
    const persistentError = new Error('Persistent IDB failure');
    vi.spyOn(dbModule, 'getDB').mockImplementation(async () => {
      return {
        put: vi.fn().mockRejectedValue(persistentError),
      } as any;
    });
    vi.spyOn(dbModule, 'closeDB').mockResolvedValue();

    await expect(
      photoRepository.savePhoto(
        {
          blob: new Blob(['fail-bytes'], { type: 'image/jpeg' }),
          filterId: 'classic',
          adjustments: DEFAULT_ADJUSTMENT_VALUES,
          aspectRatio: '4:3',
          width: 1920,
          height: 1440,
        },
        2
      )
    ).rejects.toThrow('Persistent IDB failure');
  });

  it('retains monochrome color treatment metadata and omits redundant null/duotone fields', async () => {
    const photoBlob = new Blob(['mono-bytes'], { type: 'image/jpeg' });
    const saved = await photoRepository.savePhoto({
      blob: photoBlob,
      filterId: 'classic',
      adjustments: DEFAULT_ADJUSTMENT_VALUES,
      aspectRatio: '4:3',
      width: 1920,
      height: 1440,
      colorTreatmentType: 'monochrome',
      monochromeColor: '#829CB8',
      monochromeStrength: 0.85,
    });

    expect(saved.colorTreatmentType).toBe('monochrome');
    expect(saved.monochromeColor).toBe('#829CB8');
    expect(saved.monochromeStrength).toBe(0.85);
    // Crucial: no redundant null/undefined duotone fields
    expect(saved.duotoneShadowColor).toBeUndefined();
    expect(saved.duotoneHighlightColor).toBeUndefined();
    expect(saved.duotoneStrength).toBeUndefined();
    expect(saved.duotoneMidpoint).toBeUndefined();

    const fetched = await photoRepository.getPhoto(saved.id);
    expect(fetched?.colorTreatmentType).toBe('monochrome');
    expect(fetched?.monochromeColor).toBe('#829CB8');
    expect(fetched?.monochromeStrength).toBe(0.85);
    expect(fetched?.duotoneShadowColor).toBeUndefined();
  });

  it('retains duotone color treatment metadata and omits redundant null/monochrome fields', async () => {
    const photoBlob = new Blob(['duo-bytes'], { type: 'image/jpeg' });
    const saved = await photoRepository.savePhoto({
      blob: photoBlob,
      filterId: 'classic',
      adjustments: DEFAULT_ADJUSTMENT_VALUES,
      aspectRatio: '16:9',
      width: 1920,
      height: 1080,
      colorTreatmentType: 'duotone',
      duotoneShadowColor: '#0A1B2C',
      duotoneHighlightColor: '#F4E8D0',
      duotoneStrength: 0.9,
      duotoneMidpoint: 0.45,
    });

    expect(saved.colorTreatmentType).toBe('duotone');
    expect(saved.duotoneShadowColor).toBe('#0A1B2C');
    expect(saved.duotoneHighlightColor).toBe('#F4E8D0');
    expect(saved.duotoneStrength).toBe(0.9);
    expect(saved.duotoneMidpoint).toBe(0.45);
    // Crucial: no redundant null/undefined monochrome fields
    expect(saved.monochromeColor).toBeUndefined();
    expect(saved.monochromeStrength).toBeUndefined();

    const fetched = await photoRepository.getPhoto(saved.id);
    expect(fetched?.colorTreatmentType).toBe('duotone');
    expect(fetched?.duotoneShadowColor).toBe('#0A1B2C');
    expect(fetched?.duotoneHighlightColor).toBe('#F4E8D0');
    expect(fetched?.monochromeColor).toBeUndefined();
  });
});
