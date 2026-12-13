import { describe, it, expect } from 'vitest';
import { getEnv } from './env.js';

describe('Environment Configuration Validation', () => {
  it('loads valid configuration with sensible defaults and ephemeral dev JWT secret', () => {
    const config = getEnv({
      NODE_ENV: 'test',
      PORT: '4000',
      DATABASE_URL: 'sqlite://:memory:',
      STORAGE_PROVIDER: 'local',
      STORAGE_PATH: './data/uploads',
    });

    expect(config.NODE_ENV).toBe('test');
    expect(config.PORT).toBe(4000);
    expect(config.STORAGE_PROVIDER).toBe('local');
    expect(config.MAX_UPLOAD_MB).toBe(25);
    expect(config.MAX_PHOTOS_PER_CLIENT).toBe(500);
    expect(config.JWT_SECRET.length).toBeGreaterThanOrEqual(32);
    expect(config.JWT_ACCESS_TTL_SECONDS).toBe(900);
    expect(config.REFRESH_TOKEN_TTL_DAYS).toBe(30);
    expect(config.CHUNK_UPLOAD_TTL_MINUTES).toBe(60);
  });

  it('requires a strong JWT_SECRET in production', () => {
    expect(() =>
      getEnv({
        NODE_ENV: 'production',
      })
    ).toThrow(/Invalid environment configuration/);

    expect(() =>
      getEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'too-short-secret',
      })
    ).toThrow(/Invalid environment configuration/);

    const prod = getEnv({
      NODE_ENV: 'production',
      JWT_SECRET: 'a-very-strong-production-secret-at-least-32-chars',
    });
    expect(prod.JWT_SECRET).toBe('a-very-strong-production-secret-at-least-32-chars');
  });

  it('fails clearly with an error on invalid port numbers', () => {
    expect(() =>
      getEnv({
        PORT: 'not-a-port',
      })
    ).toThrow(/Invalid environment configuration/);
  });

  it('fails clearly on invalid storage provider name', () => {
    expect(() =>
      getEnv({
        STORAGE_PROVIDER: 'invalid_provider' as any,
      })
    ).toThrow(/Invalid environment configuration/);
  });
});
