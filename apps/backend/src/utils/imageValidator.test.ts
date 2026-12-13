import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import {
  checkImageMagicBytes,
  validateAndInspectImage,
  sanitizeImageBuffer,
} from './imageValidator.js';
import { AppError } from './errors.js';

describe('Image Validator Module', () => {
  it('detects magic bytes for JPEG, PNG, and WebP correctly', async () => {
    const jpegBuffer = await sharp({
      create: { width: 10, height: 10, channels: 3, background: { r: 255, g: 0, b: 0 } },
    })
      .jpeg()
      .toBuffer();

    const pngBuffer = await sharp({
      create: { width: 10, height: 10, channels: 4, background: { r: 0, g: 255, b: 0, alpha: 1 } },
    })
      .png()
      .toBuffer();

    const webpBuffer = await sharp({
      create: { width: 10, height: 10, channels: 3, background: { r: 0, g: 0, b: 255 } },
    })
      .webp()
      .toBuffer();

    expect(checkImageMagicBytes(jpegBuffer)).toBe('jpeg');
    expect(checkImageMagicBytes(pngBuffer)).toBe('png');
    expect(checkImageMagicBytes(webpBuffer)).toBe('webp');
  });

  it('rejects text, HTML, SVG, and arbitrary binaries', () => {
    const textBuffer = Buffer.from('Hello world this is not an image');
    const svgBuffer = Buffer.from('<svg><circle cx="50" cy="50" r="40"/></svg>');
    const htmlBuffer = Buffer.from('<!DOCTYPE html><html><body></body></html>');
    const randomBinary = Buffer.from([0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b]);

    expect(checkImageMagicBytes(textBuffer)).toBeNull();
    expect(checkImageMagicBytes(svgBuffer)).toBeNull();
    expect(checkImageMagicBytes(htmlBuffer)).toBeNull();
    expect(checkImageMagicBytes(randomBinary)).toBeNull();
  });

  it('validates and extracts dimensions and aspect ratio from a real image buffer', async () => {
    const buffer = await sharp({
      create: { width: 1200, height: 900, channels: 3, background: { r: 100, g: 150, b: 200 } },
    })
      .jpeg()
      .toBuffer();

    const result = await validateAndInspectImage(buffer);
    expect(result.format).toBe('jpeg');
    expect(result.mimeType).toBe('image/jpeg');
    expect(result.extension).toBe('jpg');
    expect(result.width).toBe(1200);
    expect(result.height).toBe(900);
    expect(result.aspectRatio).toBe('4:3');
    expect(result.size).toBe(buffer.length);
  });

  it('rejects corrupted image bytes that mimic magic bytes but fail to decode', async () => {
    const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x99, 0x88]);
    await expect(validateAndInspectImage(fakeJpeg)).rejects.toThrow(AppError);
  });

  it('rejects animated multi-frame WebP images', async () => {
    const frame1 = await sharp({
      create: { width: 20, height: 20, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 1 } },
    })
      .raw()
      .toBuffer();
    const frame2 = await sharp({
      create: { width: 20, height: 20, channels: 4, background: { r: 0, g: 0, b: 255, alpha: 1 } },
    })
      .raw()
      .toBuffer();

    const stacked = Buffer.concat([frame1, frame2]);
    const animatedWebp = await sharp(stacked, {
      raw: { width: 20, height: 40, channels: 4, pageHeight: 20 } as any,
    })
      .webp()
      .toBuffer();

    await expect(validateAndInspectImage(animatedWebp)).rejects.toThrow(/Animated images/i);
  });

  it('strips EXIF metadata cleanly using sanitizeImageBuffer', async () => {
    const withExif = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 10, g: 20, b: 30 } },
    })
      .jpeg()
      .withMetadata({ exif: { IFD0: { Make: 'SecretCam' } } })
      .toBuffer();

    expect((await sharp(withExif).metadata()).exif).toBeDefined();
    const clean = await sanitizeImageBuffer(withExif, 'jpeg');
    expect((await sharp(clean).metadata()).exif).toBeUndefined();
  });
});
