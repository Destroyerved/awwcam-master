import { StorageProvider, StorageObject } from '../storage/StorageProvider.js';
import { LocalStorageProvider } from '../storage/LocalStorageProvider.js';
import { S3StorageProvider } from '../storage/S3StorageProvider.js';
import { env } from '../config/env.js';

export class StorageService {
  private provider: StorageProvider;

  constructor(customProvider?: StorageProvider) {
    if (customProvider) {
      this.provider = customProvider;
    } else if (env.STORAGE_PROVIDER === 's3') {
      this.provider = new S3StorageProvider({
        endpoint: env.S3_ENDPOINT,
        bucket: env.S3_BUCKET || 'awwcam-photos',
        region: env.S3_REGION,
        accessKeyId: env.S3_ACCESS_KEY,
        secretAccessKey: env.S3_SECRET_KEY,
        forcePathStyle: env.S3_FORCE_PATH_STYLE,
      });
    } else {
      this.provider = new LocalStorageProvider(env.STORAGE_PATH);
    }
  }

  public getProvider(): StorageProvider {
    return this.provider;
  }

  public setProvider(provider: StorageProvider): void {
    this.provider = provider;
  }

  public generatePhotoKey(userId: string, photoId: string, extension = 'jpg'): string {
    return `users/${userId}/photos/${photoId}.${extension}`;
  }

  public generateOriginalKey(userId: string, photoId: string, extension = 'jpg'): string {
    return `users/${userId}/originals/${photoId}.${extension}`;
  }

  public generateThumbnailKey(userId: string, photoId: string, extension = 'jpg'): string {
    return `users/${userId}/thumbnails/${photoId}.${extension}`;
  }

  public generateChunkKey(userId: string, uploadId: string, chunkIndex: number): string {
    return `users/${userId}/chunks/${uploadId}/${chunkIndex}.part`;
  }

  public async savePhoto(
    userId: string,
    photoId: string,
    imageBuffer: Buffer,
    mimeType: string,
    extension = 'jpg'
  ): Promise<string> {
    const key = this.generatePhotoKey(userId, photoId, extension);
    return this.provider.put(key, imageBuffer, mimeType);
  }

  public async saveOriginal(
    userId: string,
    photoId: string,
    imageBuffer: Buffer,
    mimeType: string,
    extension = 'jpg'
  ): Promise<string> {
    const key = this.generateOriginalKey(userId, photoId, extension);
    return this.provider.put(key, imageBuffer, mimeType);
  }

  public async saveThumbnail(
    userId: string,
    photoId: string,
    thumbnailBuffer: Buffer,
    mimeType: string,
    extension = 'jpg'
  ): Promise<string> {
    const key = this.generateThumbnailKey(userId, photoId, extension);
    return this.provider.put(key, thumbnailBuffer, mimeType);
  }

  public async saveChunk(
    userId: string,
    uploadId: string,
    chunkIndex: number,
    chunkBuffer: Buffer
  ): Promise<string> {
    const key = this.generateChunkKey(userId, uploadId, chunkIndex);
    return this.provider.put(key, chunkBuffer, 'application/octet-stream');
  }

  public async getObject(key: string): Promise<StorageObject | null> {
    return this.provider.get(key);
  }

  public async deleteObject(key: string): Promise<boolean> {
    return this.provider.delete(key);
  }

  public async exists(key: string): Promise<boolean> {
    return this.provider.exists(key);
  }

  public async getUrl(key: string): Promise<string> {
    return this.provider.getUrl(key);
  }

  public async listKeys(prefix = ''): Promise<string[]> {
    return this.provider.listKeys(prefix);
  }
}

export const storageService = new StorageService();
