import { describe, expect, it, vi } from 'vitest';
import { DATE_STAMP_AMBER, drawDateStamp, formatDateStamp } from './dateStamp';

/** Notes where the bars of the date end up on the picture. */
function recorder() {
  const points: [number, number][] = [];
  const colors: string[] = [];
  let origin = [0, 0];
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    transform: vi.fn(),
    translate: (x: number, y: number) => (origin = [x, y]),
    moveTo: (x: number, y: number) => points.push([origin[0] + x, origin[1] + y]),
    lineTo: (x: number, y: number) => points.push([origin[0] + x, origin[1] + y]),
    stroke() {
      colors.push(this.strokeStyle);
    },
    strokeStyle: '',
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, points, colors };
}

describe('date stamp', () => {
  it('writes the date like a film camera', () => {
    expect(formatDateStamp(new Date(2006, 6, 4))).toBe("'06 07 04");
  });

  it('sits in the lower right corner of every shape and stays as large on each', () => {
    for (const [width, height] of [[1500, 2000], [2000, 1500], [1500, 1500]]) {
      const { ctx, points } = recorder();
      drawDateStamp(ctx, width, height, "'06 07 04");
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      expect(Math.min(...xs)).toBeGreaterThan(width / 2);
      expect(Math.max(...xs)).toBeLessThan(width * 0.95);
      expect(Math.max(...ys)).toBeLessThan(height * 0.95);
      expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(1500 * 0.042);
    }
  });

  it('glows in the color of the camera', () => {
    const amber = recorder();
    drawDateStamp(amber.ctx, 900, 900, "'06 07 04");
    expect(amber.colors[0]).toBe(DATE_STAMP_AMBER);

    const white = recorder();
    drawDateStamp(white.ctx, 900, 900, "'06 07 04", '#F4F4F4');
    expect(white.colors[0]).toBe('#F4F4F4');
  });
});
