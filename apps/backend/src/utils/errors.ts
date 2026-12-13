import { ErrorCode } from '../types/api.js';

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(code: ErrorCode, message: string, statusCode = 400, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  static invalidRequest(message: string, details?: unknown) {
    return new AppError('INVALID_REQUEST', message, 400, details);
  }

  static unauthorized(message = 'Authentication required.') {
    return new AppError('UNAUTHORIZED', message, 401);
  }

  static forbidden(message = 'Access to this resource is forbidden.') {
    return new AppError('FORBIDDEN', message, 403);
  }

  static notFound(message = 'Resource not found.') {
    return new AppError('NOT_FOUND', message, 404);
  }

  static photoNotFound(message = 'Photo not found.') {
    return new AppError('PHOTO_NOT_FOUND', message, 404);
  }

  static conflict(message: string, details?: unknown) {
    return new AppError('CONFLICT', message, 409, details);
  }

  static uploadExpired(message = 'Upload session has expired.') {
    return new AppError('UPLOAD_EXPIRED', message, 410);
  }

  static invalidImage(message = 'Invalid image payload or unsupported format.') {
    return new AppError('INVALID_IMAGE', message, 400);
  }

  static photoTooLarge(message = 'Photo exceeds maximum allowed upload size.') {
    return new AppError('PHOTO_TOO_LARGE', message, 413);
  }

  static quotaExceeded(message = 'Storage or photo count quota exceeded.') {
    return new AppError('QUOTA_EXCEEDED', message, 429);
  }

  static rateLimited(message = 'Too many requests. Please slow down.') {
    return new AppError('RATE_LIMITED', message, 429);
  }

  static storageError(message = 'Storage operation failed.') {
    return new AppError('STORAGE_ERROR', message, 500);
  }

  static databaseError(message = 'Database operation failed.') {
    return new AppError('DATABASE_ERROR', message, 500);
  }

  static internal(message = 'Internal server error.') {
    return new AppError('INTERNAL_ERROR', message, 500);
  }
}
