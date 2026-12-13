import dotenv from 'dotenv';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';

// Load environment variables from .env if present
dotenv.config();

// Process-wide ephemeral fallback for development/test only when JWT_SECRET is omitted
const EPHEMERAL_DEV_JWT_SECRET = randomBytes(32).toString('hex');

const rawEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),

  // Database URL
  DATABASE_URL: z.string().default('sqlite://./data/awwcam.db'),

  // Auth & Token Security
  JWT_SECRET: z.string().optional(),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  CHUNK_UPLOAD_TTL_MINUTES: z.coerce.number().int().positive().default(60),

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
  MAX_IMAGE_PIXELS: z.coerce.number().int().positive().default(50000000), // 50 MP decompression bomb limit
  MAX_IMAGE_DIMENSION: z.coerce.number().int().positive().default(12000), // Max single dimension (width/height)

  // Rate Limiting (Configurable Sliding Window)
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(120),
  RATE_LIMIT_AUTH_PER_MIN: z.coerce.number().int().positive().default(60),
  RATE_LIMIT_UPLOADS_PER_MIN: z.coerce.number().int().positive().default(30),
  RATE_LIMIT_DELETES_PER_MIN: z.coerce.number().int().positive().default(30),
  RATE_LIMIT_LIST_PER_MIN: z.coerce.number().int().positive().default(60),

  // Timeouts
  REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),

  // Admin & Maintenance
  ADMIN_API_KEY: z.string().optional(),

  // CORS
  CORS_ORIGIN: z.string().default('http://localhost:5173,http://localhost:5174,http://127.0.0.1:5173'),
});

const envSchema = rawEnvSchema.superRefine((val, ctx) => {
  const secret = val.JWT_SECRET?.trim() ?? '';
  if (val.NODE_ENV === 'production') {
    if (secret.length < 32) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_SECRET'],
        message: 'JWT_SECRET is required in production and must be at least 32 characters.',
      });
    }
  }
});

export type EnvConfig = Omit<z.infer<typeof rawEnvSchema>, 'JWT_SECRET'> & {
  JWT_SECRET: string;
};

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

  const trimmedSecret = parsed.data.JWT_SECRET?.trim();
  const resolved: EnvConfig = {
    ...parsed.data,
    JWT_SECRET:
      trimmedSecret && trimmedSecret.length > 0
        ? trimmedSecret
        : EPHEMERAL_DEV_JWT_SECRET,
  };

  if (!overrideEnv) {
    cachedEnv = resolved;
  }

  return resolved;
}

export const env = getEnv();
