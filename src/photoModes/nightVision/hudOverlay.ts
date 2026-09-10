import { NIGHT_VISION_PHOSPHOR_COLORS } from './constants';
import { NightVisionPhosphorType } from './types';

export interface RenderNightVisionHUDOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  phosphor?: NightVisionPhosphorType;
  gainPercent?: number; // default 87
  batteryPercent?: number; // default 78
}

/**
 * Draws the tactical Night Vision telemetry HUD onto a 2D canvas context.
 * Used to bake authentic image-intensifier readouts into captured photos.
 */
export function renderNightVisionHUD({
  ctx,
  width,
  height,
  phosphor = 'green',
  gainPercent = 87,
  batteryPercent = 78,
}: RenderNightVisionHUDOptions): void {
  ctx.save();

  // Pick HUD text color based on phosphor mode with slight glow
  const rgb = NIGHT_VISION_PHOSPHOR_COLORS[phosphor] ?? [0.45, 1.0, 0.28];
  const r = Math.round(rgb[0] * 255);
  const g = Math.round(rgb[1] * 255);
  const b = Math.round(rgb[2] * 255);

  const primaryColor = `rgba(${r}, ${g}, ${b}, 0.88)`;
  const dimColor = `rgba(${r}, ${g}, ${b}, 0.45)`;

  const scale = Math.max(Math.min(width, height) / 720, 0.65);
  const fontSize = Math.round(11 * scale);
  const paddingX = Math.round(24 * scale);
  const paddingY = Math.round(28 * scale);

  ctx.font = `bold ${fontSize}px "Courier New", monospace`;
  ctx.fillStyle = primaryColor;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'left';

  // 1. Bottom-Left Corner Readout: "GEN 3 · GAIN 87%"
  const telemetryText = `GEN 3 · GAIN ${gainPercent}%`;
  ctx.fillText(telemetryText, paddingX, height - paddingY);

  // 2. Battery Indicator next to or below telemetry
  ctx.font = `${fontSize - 1}px "Courier New", monospace`;
  ctx.fillStyle = dimColor;
  const batteryBars = batteryPercent > 70 ? '▮▮▮▯' : batteryPercent > 40 ? '▮▮▯▯' : '▮▯▯▯';
  const batteryText = `PWR [${batteryBars}] ${batteryPercent}%`;
  ctx.fillText(batteryText, paddingX, height - paddingY - fontSize * 1.35);

  // 3. Top-Right Corner Optical Status
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = dimColor;
  ctx.fillText(`IR-LUM [AUTO] · 1.0X`, width - paddingX, paddingY);

  // 4. Subtle Optical Center Reticle Crosshairs (Small + in center)
  const cx = width / 2;
  const cy = height / 2;
  const reticleSize = Math.round(14 * scale);
  const gap = Math.round(4 * scale);

  ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.35)`;
  ctx.lineWidth = Math.max(1, Math.round(scale));

  ctx.beginPath();
  // Horizontal ticks
  ctx.moveTo(cx - reticleSize, cy);
  ctx.lineTo(cx - gap, cy);
  ctx.moveTo(cx + gap, cy);
  ctx.lineTo(cx + reticleSize, cy);
  // Vertical ticks
  ctx.moveTo(cx, cy - reticleSize);
  ctx.lineTo(cx, cy - gap);
  ctx.moveTo(cx, cy + gap);
  ctx.lineTo(cx, cy + reticleSize);
  ctx.stroke();

  ctx.restore();
}
