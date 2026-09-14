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

  public generatePhotoKey(clientId: string, photoId: string, extension = 'jpg'): string {
    return `photos/${clientId}/${photoId}.${extension}`;
  }

  public generateThumbnailKey(clientId: string, photoId: string, extension = 'jpg'): string {
    return `thumbnails/${clientId}/${photoId}.${extension}`;
  }

  public async savePhoto(
    clientId: string,
    photoId: string,
    imageBuffer: Buffer,
    mimeType: string,
    extension = 'jpg'
  ): Promise<string> {
    const key = this.generatePhotoKey(clientId, photoId, extension);
    return this.provider.put(key, imageBuffer, mimeType);
  }

  public async saveThumbnail(
    clientId: string,
    photoId: string,
    thumbnailBuffer: Buffer,
    mimeType: string,
    extension = 'jpg'
  ): Promise<string> {
    const key = this.generateThumbnailKey(clientId, photoId, extension);
    return this.provider.put(key, thumbnailBuffer, mimeType);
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
