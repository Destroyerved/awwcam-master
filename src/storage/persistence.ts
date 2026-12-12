import { useEffect, useState } from 'react';

export interface DeviceStorageInfo {
  /** Bytes used by this app (photos, thumbnails, offline cache). */
  usage: number;
  /** Bytes the browser lets this app use. */
  quota: number;
  /** True when the browser promised not to evict data under storage pressure. */
  persisted: boolean;
}

let persistRequest: Promise<boolean> | null = null;

/**
 * Asks the browser to keep Awwcam's photos when the device is low on space.
 * Safari grants this to home-screen apps; Chromium grants it to installed or engaged sites.
 * Safe to call repeatedly: the request runs once per page load.
 */
export function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return Promise.resolve(false);
  }
  if (!persistRequest) {
    persistRequest = (async () => {
      try {
        if (await navigator.storage.persisted()) return true;
        return await navigator.storage.persist();
      } catch {
        return false;
      }
    })();
  }
  return persistRequest;
}

export async function getDeviceStorageInfo(): Promise<DeviceStorageInfo | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null;
  try {
    const [estimate, persisted] = await Promise.all([
      navigator.storage.estimate(),
      navigator.storage.persisted ? navigator.storage.persisted() : Promise.resolve(false),
    ]);
    return { usage: estimate.usage ?? 0, quota: estimate.quota ?? 0, persisted };
  } catch {
    return null;
  }
}

/** Re-reads storage usage whenever `refreshKey` changes (e.g. the photo count). */
export function useDeviceStorageInfo(refreshKey: unknown): DeviceStorageInfo | null {
  const [info, setInfo] = useState<DeviceStorageInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    getDeviceStorageInfo().then((next) => {
      if (!cancelled) setInfo(next);
    });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return info;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}
