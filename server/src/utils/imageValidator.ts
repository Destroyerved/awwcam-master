import sharp from 'sharp';
import { AppError } from './errors.js';

export interface ValidatedImageInfo {
  format: 'jpeg' | 'png' | 'webp';
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  extension: 'jpg' | 'png' | 'webp';
  width: number;
  height: number;
  aspectRatio: string;
  size: number;
}

/**
 * Checks if the buffer starts with the magic bytes for JPEG, PNG, or WebP.
 * Strictly rejects SVG, HTML, scripts, executables, and arbitrary binary files.
 */
export function checkImageMagicBytes(buffer: Buffer): 'jpeg' | 'png' | 'webp' | null {
  if (!buffer || buffer.length < 12) {
    return null;
  }

  // 1. JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }

  // 2. PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }

  // 3. WebP: 'RIFF' .... 'WEBP'
  // Bytes 0-3: 52 49 46 46 (RIFF)
  // Bytes 8-11: 57 45 42 50 (WEBP)
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'webp';
  }

  return null;
}

/**
 * Validates the image buffer by inspecting its signature bytes and decoding its metadata with sharp.
 * Guarantees that the image is valid, non-corrupted, within format constraints, and extracts real dimensions.
 */
export async function validateAndInspectImage(
  buffer: Buffer,
  _declaredMimeType?: string
): Promise<ValidatedImageInfo> {
  if (!buffer || buffer.length === 0) {
    throw AppError.invalidImage('Image buffer is empty.');
  }

  // Step 1: Magic byte verification
  const magicFormat = checkImageMagicBytes(buffer);
  if (!magicFormat) {
    throw AppError.invalidImage(
      'Invalid image signature. Only JPEG, PNG, and WebP images are allowed. SVG, HTML, and arbitrary binaries are rejected.'
    );
  }

  // Step 2: Decodability and metadata extraction via Sharp
  try {
    const metadata = await sharp(buffer).metadata();

    if (!metadata.format || !metadata.width || !metadata.height || metadata.width <= 0 || metadata.height <= 0) {
      throw AppError.invalidImage('Corrupted image or unable to extract image dimensions.');
    }

    const formatStr = String(metadata.format || '').toLowerCase();
    const normalizedFormat = formatStr === 'jpg' ? 'jpeg' : formatStr;
    if (normalizedFormat !== 'jpeg' && normalizedFormat !== 'png' && normalizedFormat !== 'webp') {
      throw AppError.invalidImage(`Unsupported image format: ${metadata.format}. Only JPEG, PNG, and WebP are allowed.`);
    }

    // Determine MIME and extension
    let mimeType: 'image/jpeg' | 'image/png' | 'image/webp' = 'image/jpeg';
    let extension: 'jpg' | 'png' | 'webp' = 'jpg';

    if (normalizedFormat === 'png') {
      mimeType = 'image/png';
      extension = 'png';
    } else if (normalizedFormat === 'webp') {
      mimeType = 'image/webp';
      extension = 'webp';
    }

    // Format aspect ratio string e.g. 4:3, 16:9, 1:1 or float approximation
    const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
    const divisor = gcd(metadata.width, metadata.height);
    const simpleW = metadata.width / divisor;
    const simpleH = metadata.height / divisor;

    let aspectRatio = `${metadata.width}:${metadata.height}`;
    if (simpleW <= 32 && simpleH <= 32) {
      aspectRatio = `${simpleW}:${simpleH}`;
    } else {
      const ratioFloat = (metadata.width / metadata.height).toFixed(2);
      aspectRatio = `${ratioFloat}:1`;
    }

    return {
      format: normalizedFormat as 'jpeg' | 'png' | 'webp',
      mimeType,
      extension,
      width: metadata.width,
      height: metadata.height,
      aspectRatio,
      size: buffer.length,
    };
  } catch (err: any) {
    if (err instanceof AppError) throw err;
    throw AppError.invalidImage(`Failed to decode image data: ${err.message || 'Image corrupted'}`);
  }
}
