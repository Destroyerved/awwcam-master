import { BlobTrackerConfig } from './types';

export const DEFAULT_BLOB_TRACKER_CONFIG: BlobTrackerConfig = {
  sensitivity: 25,
  minArea: 8,
  maxArea: 0.70,
  maxTargets: 5,
  analysisWidth: 160,
  analysisHeight: 90,
  matchDistanceThreshold: 0.20,
  keepAliveFrames: 6,
};

export const BLOB_TARGET_LIMITS = [3, 5, 8] as const;

export const BLOB_OVERLAY_COLOR = '#E8492A'; // App Tactical HUD Accent
export const BLOB_OVERLAY_BG = 'rgba(232, 73, 42, 0.08)';
export const BLOB_TEXT_COLOR = '#F5F5F0';
