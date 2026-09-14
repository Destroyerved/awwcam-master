export interface ClientRecord {
  id: string; // UUIDv4
  createdAt: number;
  updatedAt: number;
}

export interface ClientQuotaStats {
  clientId: string;
  photoCount: number;
  maxPhotos: number;
  totalStorageBytes: number;
  maxStorageBytes: number;
}
