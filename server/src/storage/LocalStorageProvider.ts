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
   * Resolves and verifies that key is strictly inside rootPath.
   * Prohibits directory traversal, null bytes, URL encoded exploits, and absolute paths.
   */
  private resolveSafePath(key: string): string {
    if (!key || typeof key !== 'string') {
      throw AppError.invalidRequest('Storage key must be a non-empty string.');
    }

    // Prohibit null bytes and raw traversal sequences
    if (key.includes('\0') || key.includes('..') || path.isAbsolute(key)) {
      throw AppError.invalidRequest('Invalid storage key: directory traversal prohibited.');
    }

    // Check decoded representation to prevent %2e%2e%2f tricks
    try {
      const decodedKey = decodeURIComponent(key);
      if (decodedKey.includes('\0') || decodedKey.includes('..') || path.isAbsolute(decodedKey)) {
        throw AppError.invalidRequest('Invalid storage key: encoded directory traversal prohibited.');
      }
    } catch {
      throw AppError.invalidRequest('Malformed storage key encoding.');
    }

    // Ensure resolved path is strictly contained within rootPath
    const normalizedRoot = path.normalize(this.rootPath);
    const fullPath = path.normalize(path.resolve(this.rootPath, key));

    const isInsideRoot =
      fullPath === normalizedRoot ||
      fullPath.startsWith(normalizedRoot + path.sep);

    if (!isInsideRoot) {
      throw AppError.invalidRequest('Invalid storage key: path outside storage root prohibited.');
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
      if (err instanceof AppError) throw err;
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
      if (err instanceof AppError) throw err;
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
      if (err instanceof AppError) throw err;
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

  /**
   * Recursively lists all file keys stored under rootPath matching an optional prefix.
   */
  public async listKeys(prefix = ''): Promise<string[]> {
    const keys: string[] = [];

    const walk = async (dir: string) => {
      let entries: string[] = [];
      try {
        entries = await fs.readdir(dir);
      } catch {
        return;
      }

      for (const entry of entries) {
        if (entry.endsWith('.meta.json')) continue; // Skip metadata sidecars

        const fullPath = path.join(dir, entry);
        const stat = await fs.stat(fullPath);

        if (stat.isDirectory()) {
          await walk(fullPath);
        } else if (stat.isFile()) {
          const relKey = path.relative(this.rootPath, fullPath).replace(/\\/g, '/');
          if (!prefix || relKey.startsWith(prefix)) {
            keys.push(relKey);
          }
        }
      }
    };

    await walk(this.rootPath);
    return keys;
  }
}
