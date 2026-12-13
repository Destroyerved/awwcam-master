import { describe, it, expect } from 'vitest';
import { classifyLens, getLensOptions } from './lenses';

describe('lens detection', () => {
  it('recognises Safari lens names', () => {
    expect(classifyLens('Back Ultra Wide Camera', 'environment')).toBe('ultra-wide');
    expect(classifyLens('Back Telephoto Camera', 'environment')).toBe('telephoto');
    expect(classifyLens('Back Triple Camera', 'environment')).toBe('multi');
    expect(classifyLens('Back Camera', 'environment')).toBe('wide');
    expect(classifyLens('Front Camera', 'user')).toBe('front');
  });

  it('numbers Android cameras whose labels do not name the lens', () => {
    const options = getLensOptions(
      [
        { deviceId: 'a', label: 'camera2 0, facing back', facingMode: 'environment' },
        { deviceId: 'b', label: 'camera2 1, facing front', facingMode: 'user' },
        { deviceId: 'c', label: 'camera2 2, facing back', facingMode: 'environment' },
      ],
      'environment'
    );
    expect(options.map((o) => [o.deviceId, o.name])).toEqual([
      ['a', 'Back camera 1'],
      ['c', 'Back camera 2'],
    ]);
  });

  it('orders iPhone lenses ultra wide, wide, telephoto', () => {
    const options = getLensOptions(
      [
        { deviceId: 'tele', label: 'Back Telephoto Camera', facingMode: 'environment' },
        { deviceId: 'wide', label: 'Back Camera', facingMode: 'environment' },
        { deviceId: 'uw', label: 'Back Ultra Wide Camera', facingMode: 'environment' },
        { deviceId: 'front', label: 'Front Camera', facingMode: 'user' },
      ],
      'environment'
    );
    expect(options.map((o) => o.name)).toEqual(['Ultra wide', 'Wide', 'Telephoto']);
  });
});
