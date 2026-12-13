import { TrackedBlob } from './types';
import {
  BLOB_OVERLAY_COLOR,
  BLOB_OVERLAY_BG,
  BLOB_TEXT_COLOR,
} from './constants';

export interface RenderBlobOverlayOptions {
  ctx: CanvasRenderingContext2D;
  trackedBlobs: TrackedBlob[];
  renderWidth: number;
  renderHeight: number;
  analysisWidth: number;
  analysisHeight: number;
  now?: number;
}

/**
 * Draws tactical Watch_Dogs/CTOS-style target reticles, bounding bracket corners,
 * centroid indicators, acquisition pulses, and HUD telemetry badges onto a 2D canvas.
 */
export function renderBlobOverlay({
  ctx,
  trackedBlobs,
  renderWidth,
  renderHeight,
  analysisWidth,
  analysisHeight,
  now = performance.now(),
}: RenderBlobOverlayOptions): void {
  if (trackedBlobs.length === 0) return;

  const scaleX = renderWidth / analysisWidth;
  const scaleY = renderHeight / analysisHeight;

  ctx.save();

  for (const blob of trackedBlobs) {
    const bx = blob.minX * scaleX;
    const by = blob.minY * scaleY;
    const bw = Math.max(12, (blob.maxX - blob.minX) * scaleX);
    const bh = Math.max(12, (blob.maxY - blob.minY) * scaleY);
    const cx = blob.centroidX * scaleX;
    const cy = blob.centroidY * scaleY;

    // Grace-period opacity reduction for momentarily missed frames
    const isMissed = blob.missedFrames > 0;
    const baseAlpha = isMissed ? Math.max(0.3, 0.7 - blob.missedFrames * 0.1) : 1.0;

    ctx.globalAlpha = baseAlpha;

    // 1. Semi-transparent bounding box background fill
    ctx.fillStyle = BLOB_OVERLAY_BG;
    ctx.fillRect(bx, by, bw, bh);

    // 2. Corner bracket lines (tactical framing)
    const cornerLen = Math.max(6, Math.min(18, Math.min(bw, bh) * 0.25));
    ctx.strokeStyle = BLOB_OVERLAY_COLOR;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'square';

    if (isMissed) {
      ctx.setLineDash([3, 3]);
    } else {
      ctx.setLineDash([]);
    }

    ctx.beginPath();
    // Top-Left corner
    ctx.moveTo(bx, by + cornerLen);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + cornerLen, by);

    // Top-Right corner
    ctx.moveTo(bx + bw - cornerLen, by);
    ctx.lineTo(bx + bw, by);
    ctx.lineTo(bx + bw, by + cornerLen);

    // Bottom-Right corner
    ctx.moveTo(bx + bw, by + bh - cornerLen);
    ctx.lineTo(bx + bw, by + bh);
    ctx.lineTo(bx + bw - cornerLen, by + bh);

    // Bottom-Left corner
    ctx.moveTo(bx + cornerLen, by + bh);
    ctx.lineTo(bx, by + bh);
    ctx.lineTo(bx, by + bh - cornerLen);
    ctx.stroke();

    // Reset dash
    ctx.setLineDash([]);

    // 3. Centroid Crosshair
    const crossSize = 4;
    ctx.beginPath();
    ctx.moveTo(cx - crossSize, cy);
    ctx.lineTo(cx + crossSize, cy);
    ctx.moveTo(cx, cy - crossSize);
    ctx.lineTo(cx, cy + crossSize);
    ctx.stroke();

    // 4. Acquisition pulse on newly acquired targets (first 600ms)
    const age = now - blob.firstSeen;
    if (age < 600 && !isMissed) {
      const pulseProgress = age / 600; // 0 to 1
      const pulseExpand = pulseProgress * 16;
      const pulseAlpha = (1 - pulseProgress) * 0.8;

      ctx.save();
      ctx.globalAlpha = pulseAlpha * baseAlpha;
      ctx.strokeStyle = BLOB_OVERLAY_COLOR;
      ctx.lineWidth = 1;
      ctx.strokeRect(
        bx - pulseExpand,
        by - pulseExpand,
        bw + pulseExpand * 2,
        bh + pulseExpand * 2
      );
      ctx.restore();
    }

    // 5. HUD Telemetry & ID Header Badge
    const headerH = 14;
    const badgeY = by > headerH + 4 ? by - headerH - 2 : by + 2;

    // Header badge background
    ctx.fillStyle = isMissed ? 'rgba(30, 30, 30, 0.85)' : BLOB_OVERLAY_COLOR;
    const badgeText = `${blob.id} ${Math.round(blob.matchConfidence * 100)}%`;
    
    ctx.font = '600 9px "Barlow Condensed", monospace, sans-serif';
    const textMetrics = ctx.measureText(badgeText);
    const badgeW = textMetrics.width + 8;

    ctx.fillRect(bx, badgeY, badgeW, headerH);

    // Badge text
    ctx.fillStyle = BLOB_TEXT_COLOR;
    ctx.fillText(badgeText, bx + 4, badgeY + 10);

    // Sub-tag below bounding box (tracking status & area coordinates)
    const statusText = isMissed
      ? 'SEARCHING...'
      : `ACTV [${Math.round(cx)},${Math.round(cy)}]`;
    
    ctx.font = '500 8px "Barlow Condensed", monospace, sans-serif';
    ctx.fillStyle = isMissed ? '#999999' : 'rgba(245, 245, 240, 0.75)';
    ctx.fillText(statusText, bx + 2, by + bh + 10);
  }

  ctx.restore();
}
