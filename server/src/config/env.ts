import dotenv from 'dotenv';
import { z } from 'zod';

// Load environment variables from .env if present
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),

  // Database URL
  DATABASE_URL: z.string().default('sqlite://./data/awwcam.db'),

  // Storage
  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  STORAGE_PATH: z.string().default('./data/uploads'),

  // S3 (optional if local)
  S3_ENDPOINT: z.string().optional(),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().default('us-east-1'),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: z.coerce.boolean().default(false),

  // Limits & Quotas
  MAX_UPLOAD_MB: z.coerce.number().positive().default(25),
  MAX_PHOTOS_PER_CLIENT: z.coerce.number().int().positive().default(500),
  MAX_STORAGE_MB_PER_CLIENT: z.coerce.number().positive().default(250),

  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(60),

  // CORS
  CORS_ORIGIN: z.string().default('http://localhost:5173,http://localhost:5174,http://127.0.0.1:5173'),
});

export type EnvConfig = z.infer<typeof envSchema>;

let cachedEnv: EnvConfig | null = null;

export function getEnv(overrideEnv?: Record<string, string | undefined>): EnvConfig {
  if (cachedEnv && !overrideEnv) {
    return cachedEnv;
  }

  const raw = overrideEnv ?? process.env;
  const parsed = envSchema.safeParse(raw);

  if (!parsed.success) {
    console.error('❌ Invalid environment configuration:', parsed.error.format());
    throw new Error(`Invalid environment configuration: ${parsed.error.message}`);
  }

  if (!overrideEnv) {
    cachedEnv = parsed.data;
  }

  return parsed.data;
}

export const env = getEnv();
