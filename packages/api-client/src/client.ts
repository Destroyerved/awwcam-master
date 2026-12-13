import type {
  AlbumCreate,
  AlbumRecord,
  AlbumUpdate,
  ApiErrorPayload,
  AuthSessionResponse,
  AuthTokens,
  DeviceRecord,
  DeviceRegistration,
  DeviceUpdate,
  LoginRequest,
  PaginatedResponse,
  PhotoUpdateRequest,
  RegisterRequest,
  ResumableUploadComplete,
  ResumableUploadInit,
  ResumableUploadInitResponse,
  SharedPhotoMetadata,
  StorageQuotaStats,
  SyncDeltaRequest,
  SyncDeltaResponse,
  UserProfile,
  UserSettings,
  UserSettingsUpdate,
} from '@awwcam/shared-types';
import { MemoryTokenStorage, type TokenStorage } from './tokenStorage.js';

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: ApiErrorPayload;
}

export interface AwwcamApiClientOptions {
  baseUrl: string;
  timeoutMs?: number;
  tokenStorage?: TokenStorage;
  fetchImpl?: typeof fetch;
  onSessionExpired?: () => void;
}

export class AwwcamApiClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly tokenStorage: TokenStorage;
  private readonly fetchImpl: typeof fetch;
  private readonly onSessionExpired?: () => void;
  private refreshPromise: Promise<boolean> | null = null;

  constructor(options: AwwcamApiClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.timeoutMs = options.timeoutMs ?? 15000;
    this.tokenStorage = options.tokenStorage ?? new MemoryTokenStorage();
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.onSessionExpired = options.onSessionExpired;
  }

  public getTokenStorage(): TokenStorage {
    return this.tokenStorage;
  }

  public isAuthenticated(): boolean {
    return Boolean(this.tokenStorage.getTokens()?.accessToken);
  }

  private buildUrl(endpoint: string): string {
    return `${this.baseUrl}/${endpoint.replace(/^\/+/, '')}`;
  }

  private async request<T>(
    endpoint: string,
    init: RequestInit = {},
    opts: { skipAuth?: boolean; retryOn401?: boolean } = {}
  ): Promise<ApiResult<T>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    const headers = new Headers(init.headers || {});
    const tokens = this.tokenStorage.getTokens();
    if (!opts.skipAuth && tokens?.accessToken && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${tokens.accessToken}`);
    }

    try {
      const res = await this.fetchImpl(this.buildUrl(endpoint), {
        ...init,
        headers,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.status === 401 && !opts.skipAuth && opts.retryOn401 !== false && tokens?.refreshToken) {
        const refreshed = await this.performSingleFlightRefresh();
        if (refreshed) {
          return this.request<T>(endpoint, init, { ...opts, retryOn401: false });
        }
      }

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = (await res.json()) as { data?: T; error?: ApiErrorPayload };
        if (!res.ok) {
          return {
            ok: false,
            status: res.status,
            error: json.error ?? { code: 'HTTP_ERROR', message: `HTTP ${res.status}` },
          };
        }
        return {
          ok: true,
          status: res.status,
          data: (json.data !== undefined ? json.data : (json as unknown as T)),
        };
      }

      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          error: { code: 'HTTP_ERROR', message: `HTTP ${res.status}` },
        };
      }

      return { ok: true, status: res.status };
    } catch (err: unknown) {
      clearTimeout(timer);
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return {
        ok: false,
        status: 0,
        error: {
          code: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
          message: isAbort ? 'Request timed out' : 'Unable to reach server',
        },
      };
    }
  }

  private async performSingleFlightRefresh(): Promise<boolean> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      const current = this.tokenStorage.getTokens();
      if (!current?.refreshToken) {
        this.tokenStorage.clearTokens();
        this.onSessionExpired?.();
        return false;
      }

      const res = await this.request<{ tokens: AuthTokens }>(
        '/api/auth/refresh',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: current.refreshToken }),
        },
        { skipAuth: true, retryOn401: false }
      );

      if (res.ok && res.data?.tokens) {
        this.tokenStorage.setTokens({
          accessToken: res.data.tokens.accessToken,
          refreshToken: res.data.tokens.refreshToken,
        });
        return true;
      }

      this.tokenStorage.clearTokens();
      this.onSessionExpired?.();
      return false;
    })();

    try {
      return await this.refreshPromise;
    } finally {
      this.refreshPromise = null;
    }
  }

  // ── Health ───────────────────────────────────────────────────────────────
  public health() {
    return this.request<{ status: string }>('/api/health', { method: 'GET' }, { skipAuth: true });
  }

  // ── Auth ─────────────────────────────────────────────────────────────────
  public async register(payload: RegisterRequest): Promise<ApiResult<AuthSessionResponse>> {
    const res = await this.request<AuthSessionResponse>(
      '/api/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      { skipAuth: true, retryOn401: false }
    );
    if (res.ok && res.data?.tokens) {
      this.tokenStorage.setTokens({
        accessToken: res.data.tokens.accessToken,
        refreshToken: res.data.tokens.refreshToken,
      });
    }
    return res;
  }

  public async login(payload: LoginRequest): Promise<ApiResult<AuthSessionResponse>> {
    const res = await this.request<AuthSessionResponse>(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      { skipAuth: true, retryOn401: false }
    );
    if (res.ok && res.data?.tokens) {
      this.tokenStorage.setTokens({
        accessToken: res.data.tokens.accessToken,
        refreshToken: res.data.tokens.refreshToken,
      });
    }
    return res;
  }

  public async refresh(): Promise<boolean> {
    return this.performSingleFlightRefresh();
  }

  public async logout(allDevices = false): Promise<ApiResult<{ revoked: boolean }>> {
    const current = this.tokenStorage.getTokens();
    const res = await this.request<{ revoked: boolean }>('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: current?.refreshToken, allDevices }),
    });
    this.tokenStorage.clearTokens();
    return res;
  }

  public getMe() {
    return this.request<UserProfile>('/api/auth/me', { method: 'GET' });
  }

  // ── Devices ──────────────────────────────────────────────────────────────
  public listDevices() {
    return this.request<DeviceRecord[]>('/api/devices', { method: 'GET' });
  }

  public registerDevice(payload: DeviceRegistration) {
    return this.request<DeviceRecord>('/api/devices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  public updateDevice(deviceId: string, payload: DeviceUpdate) {
    return this.request<DeviceRecord>(`/api/devices/${encodeURIComponent(deviceId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  public revokeDevice(deviceId: string) {
    return this.request<{ revoked: boolean }>(`/api/devices/${encodeURIComponent(deviceId)}`, {
      method: 'DELETE',
    });
  }

  // ── Photos ───────────────────────────────────────────────────────────────
  public uploadPhoto(formData: FormData, idempotencyKey?: string) {
    const headers: Record<string, string> = {};
    if (idempotencyKey) {
      headers['Idempotency-Key'] = idempotencyKey;
    }
    return this.request<SharedPhotoMetadata>('/api/photos', {
      method: 'POST',
      headers,
      body: formData,
    });
  }

  public listPhotos(params?: {
    page?: number;
    limit?: number;
    albumId?: string;
    filmProfileId?: string;
    favorite?: boolean;
    q?: string;
    sort?: 'newest' | 'oldest';
  }) {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.albumId) query.set('albumId', params.albumId);
    if (params?.filmProfileId) query.set('filmProfileId', params.filmProfileId);
    if (typeof params?.favorite === 'boolean') query.set('favorite', String(params.favorite));
    if (params?.q) query.set('q', params.q);
    if (params?.sort) query.set('sort', params.sort);
    const qs = query.toString();
    return this.request<PaginatedResponse<SharedPhotoMetadata>>(
      `/api/photos${qs ? `?${qs}` : ''}`,
      { method: 'GET' }
    );
  }

  public getPhoto(photoId: string) {
    return this.request<SharedPhotoMetadata>(`/api/photos/${encodeURIComponent(photoId)}`, {
      method: 'GET',
    });
  }

  public updatePhoto(photoId: string, payload: PhotoUpdateRequest) {
    return this.request<SharedPhotoMetadata>(`/api/photos/${encodeURIComponent(photoId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  public deletePhoto(photoId: string) {
    return this.request<{ deleted: boolean }>(`/api/photos/${encodeURIComponent(photoId)}`, {
      method: 'DELETE',
    });
  }

  public getPhotoBinaryUrl(photoId: string, variant: 'file' | 'original' | 'thumbnail' = 'file') {
    return this.buildUrl(`/api/photos/${encodeURIComponent(photoId)}/${variant}`);
  }

  // ── Resumable Uploads ────────────────────────────────────────────────────
  public initResumableUpload(payload: ResumableUploadInit) {
    return this.request<ResumableUploadInitResponse>('/api/uploads/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  public uploadChunk(uploadId: string, chunkIndex: number, chunkBytes: ArrayBuffer | Uint8Array) {
    const bodyCopy =
      chunkBytes instanceof Uint8Array
        ? new Uint8Array(chunkBytes).buffer
        : chunkBytes;
    return this.request<{ uploadId: string; chunkIndex: number; received: boolean }>(
      `/api/uploads/${encodeURIComponent(uploadId)}/chunks/${chunkIndex}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: bodyCopy,
      }
    );
  }

  public completeResumableUpload(uploadId: string, payload: ResumableUploadComplete = { stripGps: true }) {
    return this.request<SharedPhotoMetadata>(
      `/api/uploads/${encodeURIComponent(uploadId)}/complete`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
  }

  // ── Albums ───────────────────────────────────────────────────────────────
  public listAlbums() {
    return this.request<AlbumRecord[]>('/api/albums', { method: 'GET' });
  }

  public createAlbum(payload: AlbumCreate) {
    return this.request<AlbumRecord>('/api/albums', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  public updateAlbum(albumId: string, payload: AlbumUpdate) {
    return this.request<AlbumRecord>(`/api/albums/${encodeURIComponent(albumId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  public deleteAlbum(albumId: string) {
    return this.request<{ deleted: boolean }>(`/api/albums/${encodeURIComponent(albumId)}`, {
      method: 'DELETE',
    });
  }

  public addPhotoToAlbum(albumId: string, photoId: string) {
    return this.request<{ added: boolean }>(`/api/albums/${encodeURIComponent(albumId)}/photos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ photoId }),
    });
  }

  public removePhotoFromAlbum(albumId: string, photoId: string) {
    return this.request<{ removed: boolean }>(
      `/api/albums/${encodeURIComponent(albumId)}/photos/${encodeURIComponent(photoId)}`,
      { method: 'DELETE' }
    );
  }

  // ── Film Profiles ────────────────────────────────────────────────────────
  public listFilmProfiles() {
    return this.request<{ systemProfiles: unknown[]; customProfiles: unknown[] }>(
      '/api/film-profiles',
      { method: 'GET' }
    );
  }

  public createCustomFilmProfile(payload: Record<string, unknown>) {
    return this.request<Record<string, unknown>>('/api/film-profiles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  public updateCustomFilmProfile(profileId: string, payload: Record<string, unknown>) {
    return this.request<Record<string, unknown>>(
      `/api/film-profiles/${encodeURIComponent(profileId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
  }

  public deleteCustomFilmProfile(profileId: string) {
    return this.request<{ deleted: boolean }>(
      `/api/film-profiles/${encodeURIComponent(profileId)}`,
      { method: 'DELETE' }
    );
  }

  // ── Settings, Sync & Quotas ──────────────────────────────────────────────
  public getSettings() {
    return this.request<UserSettings>('/api/settings', { method: 'GET' });
  }

  public updateSettings(payload: UserSettingsUpdate) {
    return this.request<UserSettings>('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  public syncDelta(payload: SyncDeltaRequest) {
    return this.request<SyncDeltaResponse>('/api/sync/delta', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  public getStorageQuota() {
    return this.request<StorageQuotaStats>('/api/storage/quota', { method: 'GET' });
  }

  public getAuditLogs(limit = 50) {
    return this.request<Array<Record<string, unknown>>>(`/api/audit?limit=${limit}`, {
      method: 'GET',
    });
  }
}
