/**
 * Maps technical API error codes and network conditions into clear, user-friendly guidance messages.
 */
export function getFriendlyErrorMessage(codeOrMessage?: string): string {
  if (!codeOrMessage) {
    return 'Photo is safe locally.';
  }

  const normalized = codeOrMessage.toUpperCase();

  if (normalized.includes('QUOTA_EXCEEDED') || normalized.includes('PHOTO_LIMIT') || normalized.includes('LIMIT_REACHED')) {
    return 'Your Awwcam gallery is full. Delete a photo before syncing another.';
  }

  if (normalized.includes('PHOTO_TOO_LARGE') || normalized.includes('STORAGE_QUOTA') || normalized.includes('STORAGE_FULL')) {
    return 'Server storage is full for this gallery.';
  }

  if (normalized.includes('RATE_LIMITED') || normalized.includes('TOO_MANY_REQUESTS')) {
    return 'Syncing too fast. Please wait a moment.';
  }

  if (
    normalized.includes('NETWORK_ERROR') ||
    normalized.includes('TIMEOUT') ||
    normalized.includes('OFFLINE') ||
    normalized.includes('SERVER_UNAVAILABLE') ||
    normalized.includes('FAILED TO FETCH')
  ) {
    return 'Saved locally. Cloud sync will retry later.';
  }

  if (normalized.includes('INVALID_IMAGE') || normalized.includes('UNSUPPORTED')) {
    return 'Image format unsupported by server. Saved locally.';
  }

  if (normalized.includes('UPLOAD_FAILED') || normalized.includes('SYNC_FAILED')) {
    return 'Photo is safe locally. Sync failed.';
  }

  return 'Saved locally. Cloud sync will retry.';
}
