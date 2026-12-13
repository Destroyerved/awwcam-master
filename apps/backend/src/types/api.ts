export type ErrorCode =
  | 'INVALID_REQUEST'
  | 'INVALID_IMAGE'
  | 'PHOTO_TOO_LARGE'
  | 'PHOTO_NOT_FOUND'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'UPLOAD_EXPIRED'
  | 'FORBIDDEN'
  | 'STORAGE_ERROR'
  | 'DATABASE_ERROR'
  | 'QUOTA_EXCEEDED'
  | 'RATE_LIMITED'
  | 'UNAUTHORIZED'
  | 'INTERNAL_ERROR';

export interface ApiErrorResponse {
  error: {
    code: ErrorCode;
    message: string;
    details?: unknown;
    requestId?: string;
  };
  serverRecord?: unknown;
}

export interface ApiSuccessResponse<T> {
  data: T;
  meta?: Record<string, unknown>;
}

export interface PaginationParams {
  limit?: number;
  offset?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}
