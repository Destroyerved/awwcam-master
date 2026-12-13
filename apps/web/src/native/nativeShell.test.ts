import { describe, it, expect, beforeEach } from 'vitest';
import { initNativeShell } from './nativeShell';
import { saveToNativeGallery } from './nativeGallery';

describe('Web PWA native bridge fallback', () => {
  beforeEach(() => {
    delete (window as Window & { Capacitor?: unknown }).Capacitor;
  });

  it('initNativeShell resolves cleanly in pure PWA mode', async () => {
    await expect(initNativeShell()).resolves.toBeUndefined();
  });

  it('saveToNativeGallery fails honestly when native bridge is absent', async () => {
    await expect(
      saveToNativeGallery(new Blob(['jpeg'], { type: 'image/jpeg' }), 'awwcam.jpg')
    ).rejects.toThrow();
  });
});
