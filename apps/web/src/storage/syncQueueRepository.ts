import { getDB, SyncQueueItem } from './db';

export const syncQueueRepository = {
  /**
   * Enqueues or updates an operation in the persistent IndexedDB queue.
   */
  async enqueue(
    item: Omit<SyncQueueItem, 'id' | 'createdAt'> & { id?: string; createdAt?: number }
  ): Promise<SyncQueueItem> {
    const id = item.id ?? `queue_${item.localId}_${item.operation}`;
    const createdAt = item.createdAt ?? Date.now();

    const record: SyncQueueItem = {
      id,
      localId: item.localId,
      serverId: item.serverId,
      operation: item.operation,
      retryCount: item.retryCount ?? 0,
      nextRetryAt: item.nextRetryAt ?? Date.now(),
      createdAt,
      error: item.error,
    };

    const db = await getDB();
    await db.put('syncQueue', record);
    return record;
  },

  /**
   * Retrieves all items that are ready to be processed (nextRetryAt <= now).
   */
  async peekReadyItems(now = Date.now()): Promise<SyncQueueItem[]> {
    const db = await getDB();
    const all = await db.getAll('syncQueue');
    return all
      .filter((item) => item.nextRetryAt <= now)
      .sort((a, b) => a.nextRetryAt - b.nextRetryAt);
  },

  /**
   * Retrieves all items in the queue (regardless of retry timer).
   */
  async getAllItems(): Promise<SyncQueueItem[]> {
    const db = await getDB();
    return db.getAll('syncQueue');
  },

  /**
   * Retrieves a single queue item by ID.
   */
  async getItem(id: string): Promise<SyncQueueItem | undefined> {
    const db = await getDB();
    return db.get('syncQueue', id);
  },

  /**
   * Removes a specific item from the queue by ID.
   */
  async removeItem(id: string): Promise<void> {
    const db = await getDB();
    await db.delete('syncQueue', id);
  },

  /**
   * Removes all queue items associated with a given local photo ID.
   */
  async removeItemsForPhoto(localId: string): Promise<void> {
    const db = await getDB();
    const tx = db.transaction('syncQueue', 'readwrite');
    const index = tx.store.index('by-localId');
    let cursor = await index.openCursor(localId);

    while (cursor) {
      await cursor.delete();
      cursor = await cursor.continue();
    }
    await tx.done;
  },

  /**
   * Updates an existing queue item.
   */
  async updateItem(item: SyncQueueItem): Promise<void> {
    const db = await getDB();
    await db.put('syncQueue', item);
  },

  /**
   * Clears the entire sync queue.
   */
  async clearQueue(): Promise<void> {
    const db = await getDB();
    await db.clear('syncQueue');
  },
};
