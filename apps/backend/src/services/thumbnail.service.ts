import sharp from 'sharp';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export class ThumbnailService {
  private readonly defaultMaxEdge: number;
  private readonly maxConcurrentJobs: number;
  private activeJobs = 0;
  private queue: Array<() => void> = [];

  constructor(defaultMaxEdge = 800, maxConcurrentJobs = 4) {
    this.defaultMaxEdge = defaultMaxEdge;
    this.maxConcurrentJobs = maxConcurrentJobs;
  }

  /**
   * Concurrency-controlled execution of CPU/memory intensive Sharp tasks.
   */
  private async acquireSlot(): Promise<void> {
    if (this.activeJobs < this.maxConcurrentJobs) {
      this.activeJobs++;
      return;
    }
    return new Promise<void>((resolve) => {
      this.queue.push(() => {
        this.activeJobs++;
        resolve();
      });
    });
  }

  private releaseSlot(): void {
    this.activeJobs--;
    if (this.queue.length > 0) {
      const next = this.queue.shift();
      if (next) next();
    }
  }

  /**
   * Generates an aspect-ratio-preserving gallery thumbnail with longest edge capped to maxEdge (default 800px).
   * Does NOT alter or recompress the original image buffer.
   */
  public async generateThumbnail(
    imageBuffer: Buffer,
    format: 'jpeg' | 'png' | 'webp' = 'jpeg',
    maxEdge = this.defaultMaxEdge
  ): Promise<Buffer> {
    await this.acquireSlot();
    try {
      let pipeline = sharp(imageBuffer, {
        limitInputPixels: env.MAX_IMAGE_PIXELS,
      })
        .rotate()
        .resize({
          width: maxEdge,
          height: maxEdge,
          fit: 'inside',
          withoutEnlargement: true,
        });

      if (format === 'webp') {
        pipeline = pipeline.webp({ quality: 82 });
      } else if (format === 'png') {
        pipeline = pipeline.png({ compressionLevel: 7 });
      } else {
        pipeline = pipeline.jpeg({ quality: 82, mozjpeg: true });
      }

      return await pipeline.toBuffer();
    } catch (err: any) {
      logger.error('[ThumbnailService] Failed to generate thumbnail', {
        error: err.message || String(err),
      });
      throw AppError.storageError(`Failed to generate thumbnail: ${err.message || String(err)}`);
    } finally {
      this.releaseSlot();
    }
  }

  /**
   * Ensures a valid thumbnail buffer is present.
   * If thumbnailBuffer is provided and valid, returns it; otherwise generates one from imageBuffer.
   */
  public async ensureThumbnail(
    imageBuffer: Buffer,
    thumbnailBuffer?: Buffer,
    format: 'jpeg' | 'png' | 'webp' = 'jpeg'
  ): Promise<Buffer> {
    if (thumbnailBuffer && thumbnailBuffer.length > 0) {
      try {
        const meta = await sharp(thumbnailBuffer, {
          limitInputPixels: env.MAX_IMAGE_PIXELS,
        }).metadata();
        if (meta.width && meta.height && meta.width > 0 && meta.height > 0) {
          return thumbnailBuffer;
        }
      } catch {
        // Provided thumbnail was invalid, fall through to generate from imageBuffer
      }
    }

    return this.generateThumbnail(imageBuffer, format, this.defaultMaxEdge);
  }
}

export const thumbnailService = new ThumbnailService();
