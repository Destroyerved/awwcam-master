import { describe, it, expect, vi, afterEach } from 'vitest';
import { formatBytes, getDeviceStorageInfo } from './persistence';
import { isCloudSyncEnabled } from '../services/api/syncConfig';

describe('formatBytes', () => {
  it('formats sizes the way the gallery meter shows them', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(34 * 1024 * 1024)).toBe('34.0 MB');
    expect(formatBytes(250 * 1024 * 1024)).toBe('250 MB');
    expect(formatBytes(3.2 * 1024 ** 3)).toBe('3.2 GB');
  });
});

describe('getDeviceStorageInfo', () => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'storage');

  afterEach(() => {
    if (original) Object.defineProperty(navigator, 'storage', original);
    else delete (navigator as { storage?: unknown }).storage;
  });

  it('reports usage, quota and persistence', async () => {
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: {
        estimate: vi.fn().mockResolvedValue({ usage: 2048, quota: 1_000_000 }),
        persisted: vi.fn().mockResolvedValue(true),
      },
    });

    await expect(getDeviceStorageInfo()).resolves.toEqual({ usage: 2048, quota: 1_000_000, persisted: true });
  });

  it('returns null where the Storage API is missing', async () => {
    Object.defineProperty(navigator, 'storage', { configurable: true, value: undefined });
    await expect(getDeviceStorageInfo()).resolves.toBeNull();
  });
});

describe('isCloudSyncEnabled', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('stays off in production builds without a backend URL', () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_API_URL', '');
    expect(isCloudSyncEnabled()).toBe(false);
  });

  it('turns on when a backend URL is configured', () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_API_URL', 'https://sync.example.com');
    expect(isCloudSyncEnabled()).toBe(true);
  });

  it('can be forced off even with a backend URL', () => {
    vi.stubEnv('VITE_API_URL', 'https://sync.example.com');
    vi.stubEnv('VITE_ENABLE_SYNC', 'false');
    expect(isCloudSyncEnabled()).toBe(false);
  });
});
