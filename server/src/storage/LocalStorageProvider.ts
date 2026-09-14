import fs from 'node:fs/promises';
import path from 'node:path';
import { StorageProvider, StorageObject } from './StorageProvider.js';
import { AppError } from '../utils/errors.js';

export class LocalStorageProvider implements StorageProvider {
  private readonly rootPath: string;

  constructor(storagePath = './data/uploads') {
    this.rootPath = path.resolve(process.cwd(), storagePath);
  }

  /**
   * Resolves and verifies that key is strictly inside rootPath (prevents directory traversal).
   */
  private resolveSafePath(key: string): string {
    if (key.includes('..') || path.isAbsolute(key)) {
      throw AppError.invalidRequest('Invalid storage key: directory traversal prohibited.');
    }
    const fullPath = path.resolve(this.rootPath, key);
    if (!fullPath.startsWith(this.rootPath)) {
      throw AppError.invalidRequest('Invalid storage key: directory traversal prohibited.');
    }
    return fullPath;
  }

  public async put(key: string, data: Buffer, mimeType: string): Promise<string> {
    const targetPath = this.resolveSafePath(key);
    try {
      await fs.mkdir(path.dirname(targetPath), { recursive: true });
      await fs.writeFile(targetPath, data);

      // Save metadata sidecar for mimeType
      const metaPath = `${targetPath}.meta.json`;
      await fs.writeFile(
        metaPath,
        JSON.stringify({ mimeType, size: data.length, updatedAt: Date.now() })
      );

      return key;
    } catch (err) {
      throw AppError.storageError(`Failed to write file to local storage: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  public async get(key: string): Promise<StorageObject | null> {
    const targetPath = this.resolveSafePath(key);
    try {
      const data = await fs.readFile(targetPath);
      let mimeType = 'image/jpeg';

      try {
        const metaData = await fs.readFile(`${targetPath}.meta.json`, 'utf-8');
        const parsed = JSON.parse(metaData);
        if (parsed.mimeType) mimeType = parsed.mimeType;
      } catch {
        // Fallback mimeType inference by extension
        if (key.endsWith('.png')) mimeType = 'image/png';
        if (key.endsWith('.webp')) mimeType = 'image/webp';
      }

      return {
        data,
        mimeType,
        size: data.length,
      };
    } catch (err: any) {
      if (err?.code === 'ENOENT') {
        return null;
      }
      throw AppError.storageError(`Failed to read file from local storage: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  public async delete(key: string): Promise<boolean> {
    const targetPath = this.resolveSafePath(key);
    try {
      await fs.unlink(targetPath);
      try {
        await fs.unlink(`${targetPath}.meta.json`);
      } catch {
        // Ignore missing meta file
      }
      return true;
    } catch (err: any) {
      if (err?.code === 'ENOENT') {
        return true;
      }
      throw AppError.storageError(`Failed to delete file from local storage: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  public async exists(key: string): Promise<boolean> {
    const targetPath = this.resolveSafePath(key);
    try {
      await fs.access(targetPath);
      return true;
    } catch {
      return false;
    }
  }

  public async getUrl(key: string): Promise<string> {
    // For local storage, returns the relative API endpoint to stream the file
    return `/api/storage/${encodeURIComponent(key)}`;
  }
}
