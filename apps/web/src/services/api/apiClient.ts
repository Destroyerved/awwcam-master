import { AwwcamApiClient, BrowserTokenStorage } from '@awwcam/api-client';
import { getClientId } from './clientIdentity';

export interface ApiClientOptions {
  baseUrl?: string;
  timeoutMs?: number;
}

export function resolveApiBaseUrl(override?: string): string {
  if (override) return override;
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }
  return 'http://localhost:3000';
}

export class ApiClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(options?: ApiClientOptions) {
    this.baseUrl = resolveApiBaseUrl(options?.baseUrl);
    this.timeoutMs = options?.timeoutMs ?? 10000;
  }

  private async request<T>(
    endpoint: string,
    init: RequestInit = {}
  ): Promise<{ data?: T; error?: { code: string; message: string }; ok: boolean; status: number }> {
    const url = `${this.baseUrl.replace(/\/+$/, '')}/${endpoint.replace(/^\/+/, '')}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    const headers = new Headers(init.headers || {});
    headers.set('X-Client-ID', getClientId());

    try {
      const res = await fetch(url, {
        ...init,
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeout);

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = await res.json();
        if (!res.ok) {
          return {
            error: json.error || { code: 'HTTP_ERROR', message: `Server returned status ${res.status}` },
            ok: false,
            status: res.status,
          };
        }
        return { data: json.data !== undefined ? json.data : json, ok: true, status: res.status };
      }

      if (!res.ok) {
        return {
          error: { code: 'HTTP_ERROR', message: `Server returned status ${res.status}` },
          ok: false,
          status: res.status,
        };
      }

      return { ok: true, status: res.status };
    } catch (err: any) {
      clearTimeout(timeout);
      const isAbort = err?.name === 'AbortError';
      return {
        error: {
          code: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
          message: isAbort ? 'Server request timed out' : 'Backend server is offline or unreachable',
        },
        ok: false,
        status: 0,
      };
    }
  }

  public async checkHealth(): Promise<boolean> {
    const res = await this.request<{ status: string }>('/api/health');
    return res.ok && res.data?.status === 'ok';
  }

  public async get<T>(endpoint: string) {
    return this.request<T>(endpoint, { method: 'GET' });
  }

  public async post<T>(endpoint: string, body?: any) {
    return this.request<T>(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  public async delete<T>(endpoint: string) {
    return this.request<T>(endpoint, { method: 'DELETE' });
  }

  public async uploadPhoto(formData: FormData, idempotencyKey?: string) {
    const headers: Record<string, string> = {};
    if (idempotencyKey) {
      headers['Idempotency-Key'] = idempotencyKey;
    }
    return this.request<{ id: string; [key: string]: any }>('/api/photos', {
      method: 'POST',
      headers,
      body: formData,
    });
  }
}

export const apiClient = new ApiClient();

/**
 * Shared @awwcam/api-client instance with browser token storage for optional
 * authenticated multi-device sync, albums, custom profiles, and device management.
 */
export const sharedApiClient = new AwwcamApiClient({
  baseUrl: resolveApiBaseUrl(),
  tokenStorage: new BrowserTokenStorage(),
});
