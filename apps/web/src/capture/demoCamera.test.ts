import { describe, expect, it } from 'vitest';
import { demoCameraFor, demoView, isDemoCamera, isDemoRequested } from './demoCamera';

describe('demo camera', () => {
  it('starts from a link', () => {
    expect(isDemoRequested('?demo=1')).toBe(true);
    expect(isDemoRequested('?sensor=demo')).toBe(true);
    expect(isDemoRequested('?demo=0')).toBe(false);
    expect(isDemoRequested('')).toBe(false);
  });

  it('has a back and a front camera to switch between', () => {
    expect(demoCameraFor('environment').deviceId).toBe('demo-table');
    expect(demoCameraFor('user').deviceId).toBe('demo-street');
    expect(isDemoCamera('demo-street')).toBe(true);
    expect(isDemoCamera('a-real-camera')).toBe(false);
    expect(isDemoCamera(null)).toBe(false);
  });

  it.each([
    ['upright', { width: 1080, height: 1920 }],
    ['on its side', { width: 1920, height: 1080 }],
  ])('never moves past the edge of the scene with the phone %s', (_, frame) => {
    const scene = { width: 1600, height: 2000 };
    for (let seconds = 0; seconds < 120; seconds += 0.25) {
      const view = demoView(scene, frame, seconds);
      expect(view.x).toBeGreaterThanOrEqual(0);
      expect(view.y).toBeGreaterThanOrEqual(0);
      expect(view.x + view.width).toBeLessThanOrEqual(scene.width);
      expect(view.y + view.height).toBeLessThanOrEqual(scene.height);
      expect(view.width / view.height).toBeCloseTo(frame.width / frame.height, 5);
    }
  });
});
