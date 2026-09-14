export class ThumbnailService {
  /**
   * Ensures a valid thumbnail buffer is present.
   * If thumbnailBuffer is supplied by client, returns it; otherwise falls back to image buffer.
   */
  public async ensureThumbnail(
    imageBuffer: Buffer,
    thumbnailBuffer?: Buffer
  ): Promise<Buffer> {
    if (thumbnailBuffer && thumbnailBuffer.length > 0) {
      return thumbnailBuffer;
    }
    return imageBuffer;
  }
}

export const thumbnailService = new ThumbnailService();
