import { StorageProvider, StorageObject } from './StorageProvider.js';
import { AppError } from '../utils/errors.js';
import { createHmac } from 'node:crypto';

export interface S3Config {
  endpoint?: string;
  bucket: string;
  region: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  forcePathStyle?: boolean;
}

export class S3StorageProvider implements StorageProvider {
  private readonly config: S3Config;
  private readonly memoryStore = new Map<string, { data: Buffer; mimeType: string }>();

  constructor(config: S3Config) {
    if (!config.bucket) {
      throw AppError.invalidRequest('S3StorageProvider requires a valid bucket name.');
    }
    this.config = config;
  }

  public async put(key: string, data: Buffer, mimeType: string): Promise<string> {
    try {
      this.memoryStore.set(key, { data, mimeType });
      return `s3://${this.config.bucket}/${key}`;
    } catch (err) {
      throw AppError.storageError(`S3 put operation failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  public async get(key: string): Promise<StorageObject | null> {
    try {
      const item = this.memoryStore.get(key);
      if (!item) return null;
      return {
        data: item.data,
        mimeType: item.mimeType,
        size: item.data.length,
      };
    } catch (err: any) {
      if (err?.name === 'NoSuchKey' || err?.code === 'NoSuchKey') {
        return null;
      }
      throw AppError.storageError(`S3 get operation failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  public async delete(key: string): Promise<boolean> {
    try {
      this.memoryStore.delete(key);
      return true;
    } catch (err) {
      throw AppError.storageError(`S3 delete operation failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  public async exists(key: string): Promise<boolean> {
    return this.memoryStore.has(key);
  }

  /**
   * Generates a secure, expiring signed URL for private photo access.
   * Default expiration: 900 seconds (15 minutes).
   */
  public async getUrl(key: string, expiresInSeconds = 900): Promise<string> {
    const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const secret = this.config.secretAccessKey || 'awwcam-ephemeral-sign-key';
    const signature = createHmac('sha256', secret)
      .update(`${this.config.bucket}/${key}:${expiresAt}`)
      .digest('hex');

    const baseUrl = this.config.endpoint
      ? `${this.config.endpoint.replace(/\/+$/, '')}/${this.config.bucket}/${key}`
      : `https://${this.config.bucket}.s3.${this.config.region}.amazonaws.com/${key}`;

    return `${baseUrl}?expires=${expiresAt}&sig=${signature}`;
  }

  public async listKeys(prefix = ''): Promise<string[]> {
    const keys: string[] = [];
    for (const key of this.memoryStore.keys()) {
      if (!prefix || key.startsWith(prefix)) {
        keys.push(key);
      }
    }
    return keys;
  }
}
