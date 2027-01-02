import { describe, it, expect } from 'vitest';
import { CAMERA_PAPERS } from '../frames/cameraPaper';
import { computeFrameGeometry, computeViewfinderLayout } from './frameGeometry';
import { computeCropRect } from './captureUtils';
import { FORMAT_PRESETS } from './formatPresets';

const PHONE = { width: 390, height: 844 };
const PORTRAIT_FEED = { width: 1080, height: 1920 };
const FORMATS = FORMAT_PRESETS.map((p) => p.id).filter((id) => id !== 'original' && id !== 'custom');

const SCREENS = [
  { name: 'upright phone', viewport: PHONE, video: PORTRAIT_FEED },
  { name: 'phone on its side', viewport: { width: 844, height: 390 }, video: { width: 1920, height: 1080 } },
  { name: 'laptop', viewport: { width: 1440, height: 900 }, video: { width: 1920, height: 1080 } },
  { name: '4:3 webcam', viewport: { width: 1920, height: 1080 }, video: { width: 1440, height: 1080 } },
];

describe('computeViewfinderLayout', () => {
  it('keeps every format clear of the controls', () => {
    const insets = { top: 60, right: 0, bottom: 250, left: 0 };
    for (const format of FORMATS) {
      const { feed, frame } = computeViewfinderLayout(PHONE, PORTRAIT_FEED, format, undefined, insets)!;
      for (const box of [feed, frame!]) {
        expect(box.top, format).toBeGreaterThanOrEqual(insets.top);
        expect(box.top + box.height, format).toBeLessThanOrEqual(PHONE.height - insets.bottom);
      }
      expect(frame!.top + frame!.height + frame!.bottom, format).toBe(PHONE.height);
    }
  });

  it('shows nothing when the controls leave no room', () => {
    const insets = { top: 400, right: 0, bottom: 500, left: 0 };
    expect(computeViewfinderLayout(PHONE, PORTRAIT_FEED, '1:1', undefined, insets)).toBeNull();
  });

  for (const { name, viewport, video } of SCREENS) {
    it(`shows every format whole and in the shape of the photo on a ${name}`, () => {
      for (const format of FORMATS) {
        const { feed, frame } = computeViewfinderLayout(viewport, video, format)!;
        const photo = computeCropRect(video.width, video.height, format);

        expect(frame!.width / frame!.height, format).toBeCloseTo(photo.sw / photo.sh, 1);
        for (const box of [feed, frame!]) {
          expect(box.left, format).toBeGreaterThanOrEqual(0);
          expect(box.top, format).toBeGreaterThanOrEqual(0);
          expect(box.left + box.width, format).toBeLessThanOrEqual(viewport.width);
          expect(box.top + box.height, format).toBeLessThanOrEqual(viewport.height);
        }

        // The feed is drawn object-fit: cover inside its box; the frame must hold exactly the
        // part of the camera picture that the photo keeps.
        const drawn = Math.max(feed.width / video.width, feed.height / video.height);
        expect(Math.abs(photo.sw * drawn - frame!.width), format).toBeLessThanOrEqual(1.5);
        expect(Math.abs(photo.sh * drawn - frame!.height), format).toBeLessThanOrEqual(1.5);
      }
    });
  }

  it('leaves room for the paper of a camera and puts the print in the middle', () => {
    const paper = CAMERA_PAPERS.instant.margins;
    for (const format of FORMATS) {
      const { feed, frame } = computeViewfinderLayout(PHONE, PORTRAIT_FEED, format, undefined, undefined, paper)!;
      const short = Math.min(frame!.width, frame!.height);
      const print = {
        left: frame!.left - paper.left * short,
        top: frame!.top - paper.top * short,
        right: frame!.left + frame!.width + paper.right * short,
        bottom: frame!.top + frame!.height + paper.bottom * short,
      };
      expect(print.left, format).toBeGreaterThanOrEqual(-1);
      expect(print.top, format).toBeGreaterThanOrEqual(-1);
      expect(print.right, format).toBeLessThanOrEqual(PHONE.width + 1);
      expect(print.bottom, format).toBeLessThanOrEqual(PHONE.height + 1);
      expect(Math.abs(print.top - (PHONE.height - print.bottom)), format).toBeLessThanOrEqual(2);
      // The feed stays under the picture
      expect(Math.abs(feed.left + feed.width / 2 - (frame!.left + frame!.width / 2)), format).toBeLessThanOrEqual(1);
      expect(Math.abs(feed.top + feed.height / 2 - (frame!.top + frame!.height / 2)), format).toBeLessThanOrEqual(1);
    }
  });

  it('draws a different frame for each format on an upright phone', () => {
    const heights = (['1:1', '4:3', '3:4', '16:9', '9:16'] as const).map(
      (format) => computeFrameGeometry(PHONE, PORTRAIT_FEED, format)!.height
    );
    expect(new Set(heights).size).toBe(heights.length);
  });

  it('keeps the feed filling the screen when the whole frame fits that way', () => {
    const { feed } = computeViewfinderLayout({ width: 1440, height: 900 }, { width: 1920, height: 1080 }, '1:1')!;
    expect(feed).toEqual({ left: 0, top: 0, width: 1440, height: 900 });
  });

  it('shows the uncropped feed whole, without a frame', () => {
    const { feed, frame } = computeViewfinderLayout(PHONE, PORTRAIT_FEED, 'original')!;
    expect(frame).toBeNull();
    expect(feed.width / feed.height).toBeCloseTo(1080 / 1920, 2);
  });

  it('has no layout before the sizes are known', () => {
    expect(computeViewfinderLayout(PHONE, { width: 0, height: 0 }, '4:3')).toBeNull();
    expect(computeFrameGeometry({ width: 0, height: 0 }, PORTRAIT_FEED, '4:3')).toBeNull();
  });
});
