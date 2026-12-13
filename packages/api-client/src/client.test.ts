import { describe, it, expect, vi } from 'vitest';
import { AwwcamApiClient } from './client.js';
import { MemoryTokenStorage } from './tokenStorage.js';

describe('AwwcamApiClient', () => {
  it('performs single-flight token refresh when concurrent requests hit 401', async () => {
    const storage = new MemoryTokenStorage();
    storage.setTokens({ accessToken: 'expired-access', refreshToken: 'valid-refresh-token-123456' });

    let refreshCount = 0;
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const target = String(url);
      if (target.endsWith('/api/auth/refresh')) {
        refreshCount += 1;
        return new Response(
          JSON.stringify({
            data: {
              tokens: {
                accessToken: 'fresh-access',
                refreshToken: 'fresh-refresh-token-123456',
                expiresInSeconds: 900,
                tokenType: 'Bearer',
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const authHeader = new Headers(init?.headers).get('Authorization');
      if (authHeader === 'Bearer fresh-access') {
        return new Response(JSON.stringify({ data: { id: 'u1', email: 'a@b.com' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Expired' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const client = new AwwcamApiClient({
      baseUrl: 'https://api.example.com',
      tokenStorage: storage,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const [r1, r2] = await Promise.all([client.getMe(), client.getMe()]);
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(refreshCount).toBe(1);
    expect(storage.getTokens()).toEqual({
      accessToken: 'fresh-access',
      refreshToken: 'fresh-refresh-token-123456',
    });
  });

  it('clears tokens and fires onSessionExpired when refresh fails', async () => {
    const storage = new MemoryTokenStorage();
    storage.setTokens({ accessToken: 'bad', refreshToken: 'revoked-refresh-token-123456' });
    const onSessionExpired = vi.fn();

    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Revoked' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const client = new AwwcamApiClient({
      baseUrl: 'https://api.example.com',
      tokenStorage: storage,
      fetchImpl: fetchMock as unknown as typeof fetch,
      onSessionExpired,
    });

    const res = await client.getMe();
    expect(res.ok).toBe(false);
    expect(res.status).toBe(401);
    expect(storage.getTokens()).toBeNull();
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });
});
