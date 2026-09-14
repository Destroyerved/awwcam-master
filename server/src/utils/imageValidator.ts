import sharp from 'sharp';
import { env } from '../config/env.js';
import { AppError } from './errors.js';

export interface ValidatedImageInfo {
  format: 'jpeg' | 'png' | 'webp';
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  extension: 'jpg' | 'png' | 'webp';
  width: number;
  height: number;
  aspectRatio: string;
  size: number;
  sanitizedBuffer?: Buffer;
}

const DANGEROUS_MIME_TYPES = new Set([
  'image/svg+xml',
  'text/html',
  'text/xml',
  'application/xml',
  'application/xhtml+xml',
  'application/pdf',
  'application/javascript',
  'application/x-javascript',
  'application/octet-stream',
  'application/x-msdownload',
  'application/x-sh',
]);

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
 * Validates the image buffer by inspecting its signature bytes, cross-checking declared MIME,
 * and decoding its metadata with Sharp with decompression-bomb protection (pixel count limits).
 * Guarantees that the image is valid, non-corrupted, within format & dimension constraints,
 * and extracts real dimensions.
 */
export async function validateAndInspectImage(
  buffer: Buffer,
  declaredMimeType?: string
): Promise<ValidatedImageInfo> {
  if (!buffer || buffer.length === 0) {
    throw AppError.invalidImage('Image buffer is empty.');
  }

  // Step 1: Reject explicitly dangerous or non-image declared MIME types
  if (declaredMimeType) {
    const cleanDeclared = declaredMimeType.toLowerCase().split(';')[0].trim();
    if (DANGEROUS_MIME_TYPES.has(cleanDeclared)) {
      throw AppError.invalidImage(`Forbidden MIME type '${declaredMimeType}'. Executables, SVGs, HTML, and PDFs are strictly prohibited.`);
    }
  }

  // Step 2: Magic byte verification (First Line of Defense)
  const magicFormat = checkImageMagicBytes(buffer);
  if (!magicFormat) {
    throw AppError.invalidImage(
      'Invalid image signature. Only JPEG, PNG, and WebP images are allowed. SVG, HTML, and arbitrary binaries are rejected.'
    );
  }

  // Step 3: Decodability, Decompression Bomb & Metadata extraction via Sharp
  try {
    // Sharp limitInputPixels defends against decompression bombs at the libvips level
    const imageInstance = sharp(buffer, {
      limitInputPixels: env.MAX_IMAGE_PIXELS,
      failOn: 'error',
    });

    const metadata = await imageInstance.metadata();

    if (!metadata.format || !metadata.width || !metadata.height || metadata.width <= 0 || metadata.height <= 0) {
      throw AppError.invalidImage('Corrupted image or unable to extract image dimensions.');
    }

    // Step 4: Reject animated images (GIF/WebP multi-page) to prevent animation-based DOS
    if (metadata.pages && metadata.pages > 1) {
      throw AppError.invalidImage('Animated images are not supported.');
    }

    // Step 5: Pixel count validation (DOS Protection)
    const totalPixels = metadata.width * metadata.height;
    if (totalPixels > env.MAX_IMAGE_PIXELS) {
      throw AppError.invalidImage(
        `Image dimensions exceed maximum pixel budget (${totalPixels} > ${env.MAX_IMAGE_PIXELS} pixels).`
      );
    }

    // Step 6: Single dimension limit
    if (metadata.width > env.MAX_IMAGE_DIMENSION || metadata.height > env.MAX_IMAGE_DIMENSION) {
      throw AppError.invalidImage(
        `Image dimension (${metadata.width}x${metadata.height}) exceeds maximum allowed dimension (${env.MAX_IMAGE_DIMENSION}px).`
      );
    }

    const formatStr = String(metadata.format || '').toLowerCase();
    const normalizedFormat = formatStr === 'jpg' ? 'jpeg' : formatStr;
    if (normalizedFormat !== 'jpeg' && normalizedFormat !== 'png' && normalizedFormat !== 'webp') {
      throw AppError.invalidImage(`Unsupported image format: ${metadata.format}. Only JPEG, PNG, and WebP are allowed.`);
    }

    // Step 7: Cross-verify with magic bytes
    if (magicFormat !== normalizedFormat) {
      throw AppError.invalidImage(`Image format mismatch: detected signature '${magicFormat}' does not match decoded format '${normalizedFormat}'.`);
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

/**
 * Strips privacy-sensitive metadata (GPS coordinates, camera device serials) from image buffer
 * by auto-orienting and re-encoding with stripped EXIF headers.
 */
export async function sanitizeImageBuffer(
  buffer: Buffer,
  format: 'jpeg' | 'png' | 'webp' = 'jpeg'
): Promise<Buffer> {
  try {
    let pipeline = sharp(buffer, { limitInputPixels: env.MAX_IMAGE_PIXELS }).rotate();

    if (format === 'webp') {
      pipeline = pipeline.webp({ quality: 90 });
    } else if (format === 'png') {
      pipeline = pipeline.png({ compressionLevel: 6 });
    } else {
      pipeline = pipeline.jpeg({ quality: 90, mozjpeg: true });
    }

    return await pipeline.toBuffer();
  } catch (err: any) {
    throw AppError.invalidImage(`Failed to sanitize image metadata: ${err.message || String(err)}`);
  }
}
