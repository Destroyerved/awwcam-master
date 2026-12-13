import { env } from '../config/env.js';

export interface LogContext {
  requestId?: string;
  route?: string;
  method?: string;
  status?: number;
  durationMs?: number;
  errorCode?: string;
  userId?: string;
  deviceId?: string;
  [key: string]: unknown;
}

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const sanitized: Record<string, unknown> = {};

  for (const [key, val] of Object.entries(meta)) {
    const lowerKey = key.toLowerCase();
    // Strictly redact secrets, tokens, credentials, and image payload buffers
    if (
      lowerKey.includes('key') ||
      lowerKey.includes('secret') ||
      lowerKey.includes('token') ||
      lowerKey.includes('auth') ||
      lowerKey.includes('password')
    ) {
      sanitized[key] = '[REDACTED]';
    } else if (Buffer.isBuffer(val) || (typeof val === 'string' && val.startsWith('data:image/'))) {
      sanitized[key] = `[BINARY_IMAGE_BUFFER_${Buffer.isBuffer(val) ? val.length : val.length}B]`;
    } else {
      sanitized[key] = val;
    }
  }

  return sanitized;
}

function formatLog(level: 'INFO' | 'WARN' | 'ERROR' | 'DEBUG', message: string, context?: LogContext): string {
  const timestamp = new Date().toISOString();
  const safeMeta = sanitizeMeta(context);
  const logObj = {
    timestamp,
    level,
    message,
    ...(safeMeta || {}),
  };

  return JSON.stringify(logObj);
}

export const logger = {
  info: (message: string, context?: LogContext) => {
    if (env.NODE_ENV !== 'test') {
      console.log(formatLog('INFO', message, context));
    }
  },
  warn: (message: string, context?: LogContext) => {
    if (env.NODE_ENV !== 'test') {
      console.warn(formatLog('WARN', message, context));
    }
  },
  error: (message: string, context?: LogContext) => {
    console.error(formatLog('ERROR', message, context));
  },
  debug: (message: string, context?: LogContext) => {
    if (env.NODE_ENV === 'development') {
      console.debug(formatLog('DEBUG', message, context));
    }
  },
};
