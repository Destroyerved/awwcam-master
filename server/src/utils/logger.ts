import { env } from '../config/env.js';

export const logger = {
  info: (...args: any[]) => {
    if (env.NODE_ENV !== 'test') {
      console.log('[INFO]', ...args);
    }
  },
  warn: (...args: any[]) => {
    if (env.NODE_ENV !== 'test') {
      console.warn('[WARN]', ...args);
    }
  },
  error: (...args: any[]) => {
    console.error('[ERROR]', ...args);
  },
  debug: (...args: any[]) => {
    if (env.NODE_ENV === 'development') {
      console.debug('[DEBUG]', ...args);
    }
  },
};
