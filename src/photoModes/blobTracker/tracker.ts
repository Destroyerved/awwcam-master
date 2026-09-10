import { RawBlob, TrackedBlob, BlobTrackerConfig } from './types';

/**
 * Updates persistent multi-target tracking across analysis ticks using nearest-centroid matching.
 */
export function updateBlobTracking(
  newBlobs: RawBlob[],
  prevTracked: TrackedBlob[],
  nextIdRef: { current: number },
  config: BlobTrackerConfig,
  now: number = performance.now()
): TrackedBlob[] {
  const maxMatchDist = config.matchDistanceThreshold * config.analysisWidth;
  const maxMatchDistSq = maxMatchDist * maxMatchDist;

  const matchedPrevIndices = new Set<number>();
  const updatedTracked: TrackedBlob[] = [];

  // 1. Match new blobs against existing tracked targets
  for (const blob of newBlobs) {
    let bestDistSq = Infinity;
    let bestPrevIdx = -1;

    for (let i = 0; i < prevTracked.length; i++) {
      if (matchedPrevIndices.has(i)) continue;

      const prev = prevTracked[i];
      const dx = blob.centroidX - prev.centroidX;
      const dy = blob.centroidY - prev.centroidY;
      const distSq = dx * dx + dy * dy;

      if (distSq < bestDistSq && distSq <= maxMatchDistSq) {
        bestDistSq = distSq;
        bestPrevIdx = i;
      }
    }

    if (bestPrevIdx !== -1) {
      // Existing target continuity
      matchedPrevIndices.add(bestPrevIdx);
      const prev = prevTracked[bestPrevIdx];
      const framesTracked = prev.framesTracked + 1;

      // Cosmetic match confidence derived from tracking duration and area
      const confidence = Math.min(
        0.98,
        0.70 + Math.min(0.20, framesTracked * 0.03) + Math.min(0.08, blob.area / 100)
      );

      updatedTracked.push({
        ...blob,
        id: prev.id,
        framesTracked,
        missedFrames: 0,
        firstSeen: prev.firstSeen,
        matchConfidence: confidence,
      });
    } else {
      // New target acquisition
      const targetNumber = nextIdRef.current++;
      const id = `TGT-${String(targetNumber).padStart(3, '0')}`;

      updatedTracked.push({
        ...blob,
        id,
        framesTracked: 1,
        missedFrames: 0,
        firstSeen: now,
        matchConfidence: 0.78,
      });
    }
  }

  // 2. Keep-alive grace period for momentarily missed targets (prevents rapid label flicker)
  for (let i = 0; i < prevTracked.length; i++) {
    if (!matchedPrevIndices.has(i)) {
      const prev = prevTracked[i];
      const missedFrames = prev.missedFrames + 1;

      if (missedFrames <= config.keepAliveFrames) {
        updatedTracked.push({
          ...prev,
          missedFrames,
          matchConfidence: Math.max(0.40, prev.matchConfidence * 0.88),
        });
      }
    }
  }

  // 3. Sort by area and limit to maxTargets
  updatedTracked.sort((a, b) => b.area - a.area);
  return updatedTracked.slice(0, config.maxTargets);
}
