import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { syncQueueRepository } from './syncQueueRepository';
import { getDB, closeDB } from './db';

describe('syncQueueRepository', () => {
  beforeEach(async () => {
    const db = await getDB();
    await db.clear('syncQueue');
    await db.clear('photos');
  });

  afterEach(async () => {
    await closeDB();
  });

  it('enqueues items, peeks ready items based on timestamp, and removes them', async () => {
    const now = Date.now();

    // 1. Enqueue item ready now
    const item1 = await syncQueueRepository.enqueue({
      localId: 'photo-1',
      operation: 'upload',
      retryCount: 0,
      nextRetryAt: now - 1000, // Ready in the past
    });

    // 2. Enqueue item scheduled for the future
    const item2 = await syncQueueRepository.enqueue({
      localId: 'photo-2',
      operation: 'upload',
      retryCount: 1,
      nextRetryAt: now + 50000, // Not ready yet
    });

    // 3. Peek ready items
    const ready = await syncQueueRepository.peekReadyItems(now);
    expect(ready).toHaveLength(1);
    expect(ready[0].localId).toBe('photo-1');

    // 4. Update item2 to be ready now
    item2.nextRetryAt = now;
    await syncQueueRepository.updateItem(item2);

    const readyAfterUpdate = await syncQueueRepository.peekReadyItems(now);
    expect(readyAfterUpdate).toHaveLength(2);

    // 5. Remove items for photo
    await syncQueueRepository.removeItemsForPhoto('photo-1');
    const remaining = await syncQueueRepository.getAllItems();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].localId).toBe('photo-2');

    // 6. Clear queue
    await syncQueueRepository.clearQueue();
    expect(await syncQueueRepository.getAllItems()).toHaveLength(0);
  });
});
