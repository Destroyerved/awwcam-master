import { describe, it, expect } from 'vitest';
import { getEnv } from './env.js';

describe('Environment Configuration Validation', () => {
  it('loads valid configuration with sensible defaults', () => {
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
