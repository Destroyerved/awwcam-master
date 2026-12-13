import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import { LocalStorageProvider } from './LocalStorageProvider.js';

describe('LocalStorageProvider', () => {
  const testStorageDir = './data/test_uploads';
  let provider: LocalStorageProvider;

  beforeEach(() => {
    provider = new LocalStorageProvider(testStorageDir);
  });

  afterEach(async () => {
    try {
      await fs.rm(path.resolve(process.cwd(), testStorageDir), { recursive: true, force: true });
    } catch {
      // Ignore
    }
  });

  it('stores, checks existence, reads back and deletes a file', async () => {
    const key = 'clients/test-client/photos/photo1.jpg';
    const content = Buffer.from('fake-jpeg-binary-data');

    // 1. Put
    const storedKey = await provider.put(key, content, 'image/jpeg');
    expect(storedKey).toBe(key);

    // 2. Exists
    const exists = await provider.exists(key);
    expect(exists).toBe(true);

    // 3. Get
    const obj = await provider.get(key);
    expect(obj).not.toBeNull();
    expect(obj?.data.toString()).toBe('fake-jpeg-binary-data');
    expect(obj?.mimeType).toBe('image/jpeg');
    expect(obj?.size).toBe(content.length);

    // 4. Delete
    const deleted = await provider.delete(key);
    expect(deleted).toBe(true);

    const existsAfterDelete = await provider.exists(key);
    expect(existsAfterDelete).toBe(false);

    const getAfterDelete = await provider.get(key);
    expect(getAfterDelete).toBeNull();
  });

  it('rejects directory traversal attempts with an error', async () => {
    const maliciousKey = '../../etc/passwd';
    const content = Buffer.from('malicious');

    await expect(provider.put(maliciousKey, content, 'text/plain')).rejects.toThrow();
  });
});
