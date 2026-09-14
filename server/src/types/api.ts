export type ErrorCode =
  | 'INVALID_REQUEST'
  | 'INVALID_IMAGE'
  | 'PHOTO_TOO_LARGE'
  | 'PHOTO_NOT_FOUND'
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
    details?: any;
    requestId?: string;
  };
}

export interface ApiSuccessResponse<T> {
  data: T;
  meta?: Record<string, any>;
}

export interface PaginationParams {
  limit?: number;
  offset?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}
