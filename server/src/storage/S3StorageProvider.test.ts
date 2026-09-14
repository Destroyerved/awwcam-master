import { describe, it, expect, beforeEach } from 'vitest';
import { S3StorageProvider } from './S3StorageProvider.js';

describe('S3StorageProvider (Object Storage Abstraction)', () => {
  let provider: S3StorageProvider;

  beforeEach(() => {
    provider = new S3StorageProvider({
      bucket: 'test-bucket',
      region: 'us-east-1',
      endpoint: 'https://s3.custom-domain.com',
    });
  });

  it('puts, retrieves, checks existence, and deletes objects in object storage', async () => {
    const key = 'clients/test-client/photos/test-photo-1.jpg';
    const buffer = Buffer.from('mock-s3-binary-payload');

    // 1. Put
    const uri = await provider.put(key, buffer, 'image/jpeg');
    expect(uri).toBe('s3://test-bucket/clients/test-client/photos/test-photo-1.jpg');

    // 2. Exists
    expect(await provider.exists(key)).toBe(true);
    expect(await provider.exists('non-existent-key')).toBe(false);

    // 3. Get
    const obj = await provider.get(key);
    expect(obj).not.toBeNull();
    expect(obj?.data.toString()).toBe('mock-s3-binary-payload');
    expect(obj?.mimeType).toBe('image/jpeg');

    // 4. Get URL (signed URL with signature and expiration)
    const url = await provider.getUrl(key);
    expect(url).toContain('https://s3.custom-domain.com/test-bucket/clients/test-client/photos/test-photo-1.jpg');
    expect(url).toContain('expires=');
    expect(url).toContain('sig=');

    // 5. List keys
    const keys = await provider.listKeys('clients/test-client');
    expect(keys).toContain(key);

    // 6. Delete
    const deleted = await provider.delete(key);
    expect(deleted).toBe(true);
    expect(await provider.exists(key)).toBe(false);
  });
});
