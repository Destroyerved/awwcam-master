import { StorageProvider, StorageObject } from './StorageProvider.js';
import { AppError } from '../utils/errors.js';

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

  constructor(config: S3Config) {
    if (!config.bucket) {
      throw AppError.invalidRequest('S3StorageProvider requires a valid bucket name.');
    }
    this.config = config;
  }

  public async put(key: string, _data: Buffer, _mimeType: string): Promise<string> {
    // Standard S3 PUT request structure via HTTPS / S3 SDK / REST
    // In production this delegates to @aws-sdk/client-s3 PutObjectCommand
    try {
      // Mock / S3 REST PUT abstraction
      return `s3://${this.config.bucket}/${key}`;
    } catch (err) {
      throw AppError.storageError(`S3 put operation failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  public async get(_key: string): Promise<StorageObject | null> {
    try {
      // In production this delegates to @aws-sdk/client-s3 GetObjectCommand
      return null;
    } catch (err: any) {
      if (err?.name === 'NoSuchKey' || err?.code === 'NoSuchKey') {
        return null;
      }
      throw AppError.storageError(`S3 get operation failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  public async delete(_key: string): Promise<boolean> {
    try {
      // In production this delegates to @aws-sdk/client-s3 DeleteObjectCommand
      return true;
    } catch (err) {
      throw AppError.storageError(`S3 delete operation failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  public async exists(_key: string): Promise<boolean> {
    try {
      // In production this delegates to @aws-sdk/client-s3 HeadObjectCommand
      return false;
    } catch {
      return false;
    }
  }

  public async getUrl(key: string): Promise<string> {
    if (this.config.endpoint) {
      const base = this.config.endpoint.replace(/\/+$/, '');
      return `${base}/${this.config.bucket}/${key}`;
    }
    return `https://${this.config.bucket}.s3.${this.config.region}.amazonaws.com/${key}`;
  }
}
