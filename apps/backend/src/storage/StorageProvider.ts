export interface StorageObject {
  data: Buffer;
  mimeType: string;
  size: number;
}

export interface StorageProvider {
  /**
   * Stores a file buffer at the specified key.
   * Returns the canonical storage key or public URI.
   */
  put(key: string, data: Buffer, mimeType: string): Promise<string>;

  /**
   * Retrieves a stored file buffer and its metadata.
   * Returns null if not found.
   */
  get(key: string): Promise<StorageObject | null>;

  /**
   * Deletes a file at the specified key.
   * Returns true if deleted or file did not exist.
   */
  delete(key: string): Promise<boolean>;

  /**
   * Checks if a file exists at the specified key.
   */
  exists(key: string): Promise<boolean>;

  /**
   * Returns a URL or relative path for accessing the storage item.
   */
  getUrl(key: string): Promise<string>;

  /**
   * Lists storage keys with optional prefix filtering (for audits / maintenance).
   */
  listKeys(prefix?: string): Promise<string[]>;
}
