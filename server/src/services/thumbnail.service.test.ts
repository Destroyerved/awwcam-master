import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import { thumbnailService } from './thumbnail.service.js';

describe('Thumbnail Service', () => {
  it('generates a thumbnail downscaled to maxEdge (800px) preserving aspect ratio', async () => {
    // 1600 x 1200 image (4:3 aspect ratio)
    const largeImage = await sharp({
      create: { width: 1600, height: 1200, channels: 3, background: { r: 200, g: 100, b: 50 } },
    })
      .jpeg()
      .toBuffer();

    const thumbBuffer = await thumbnailService.generateThumbnail(largeImage, 'jpeg', 800);
    const meta = await sharp(thumbBuffer).metadata();

    expect(meta.width).toBe(800);
    expect(meta.height).toBe(600);
    expect(meta.format).toBe('jpeg');
  });

  it('does not enlarge images smaller than maxEdge', async () => {
    const smallImage = await sharp({
      create: { width: 400, height: 300, channels: 3, background: { r: 50, g: 150, b: 200 } },
    })
      .png()
      .toBuffer();

    const thumbBuffer = await thumbnailService.generateThumbnail(smallImage, 'png', 800);
    const meta = await sharp(thumbBuffer).metadata();

    expect(meta.width).toBe(400);
    expect(meta.height).toBe(300);
  });
});
