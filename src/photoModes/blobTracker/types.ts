export interface RawBlob {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  centroidX: number;
  centroidY: number;
  area: number;
}

export interface TrackedBlob extends RawBlob {
  id: string;
  framesTracked: number;
  missedFrames: number;
  firstSeen: number;
  matchConfidence: number; // 0.0 - 1.0 (derived normalized confidence)
}

export interface BlobTrackerConfig {
  sensitivity: number; // 10 - 60 (diff threshold 0-255)
  minArea: number; // minimum pixel count at analysis resolution
  maxArea: number; // maximum frame percentage (e.g. 0.70)
  maxTargets: number; // max active tracked targets (e.g. 3, 5, 8)
  analysisWidth: number; // e.g. 160 or 96
  analysisHeight: number; // e.g. 90 or 54
  matchDistanceThreshold: number; // normalized max distance for centroid matching (0.20)
  keepAliveFrames: number; // grace period before dropping missed target (6 frames)
}
