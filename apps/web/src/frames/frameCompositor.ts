import { FrameSettings } from '../types/frame';
import { getCameraPaper, type CameraPaper } from './cameraPaper';

export interface ComposeFrameOptions {
  sourceCanvas: HTMLCanvasElement;
  settings: FrameSettings;
  activeDigicamName?: string;
}

/**
 * Composites a captured photo canvas with the selected photographic frame style
 * at full native capture resolution without quality degradation.
 */
export function compositeFrame(options: ComposeFrameOptions): HTMLCanvasElement {
  const { sourceCanvas, settings } = options;
  const { frameId, bakeGuideIntoExport, activeGuideId } = settings;

  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  if (srcW <= 0 || srcH <= 0) return sourceCanvas;

  let resultCanvas: HTMLCanvasElement;

  switch (frameId) {
    case 'clean_border':
      resultCanvas = renderCleanBorder(sourceCanvas, settings);
      break;
    case 'instant_print':
      resultCanvas = renderInstantPrint(sourceCanvas, settings);
      break;
    case 'digicam_date':
      resultCanvas = renderDigicamDate(sourceCanvas, settings, options.activeDigicamName);
      break;
    case 'negative_35mm':
      resultCanvas = render35mmNegative(sourceCanvas, settings);
      break;
    case 'medium_format_120':
      resultCanvas = render120MediumFormat(sourceCanvas, settings);
      break;
    case 'cinema_matte':
      resultCanvas = renderCinemaMatte(sourceCanvas, settings);
      break;
    case 'gallery_print':
      resultCanvas = renderGalleryPrint(sourceCanvas, settings);
      break;
    case 'contact_sheet':
      resultCanvas = renderContactSheet(sourceCanvas, settings);
      break;
    case 'viewfinder_corners':
      resultCanvas = renderViewfinderCorners(sourceCanvas, settings);
      break;
    case 'minimal_white':
      resultCanvas = renderMinimalBorder(sourceCanvas, '#FFFFFF', settings.borderWidth || 3);
      break;
    case 'minimal_black':
      resultCanvas = renderMinimalBorder(sourceCanvas, '#0A0A0A', settings.borderWidth || 3);
      break;
    case 'camera_instant':
    case 'camera_border':
      resultCanvas = renderCameraPaper(sourceCanvas, getCameraPaper(frameId));
      break;
    case 'none':
    default:
      resultCanvas = sourceCanvas;
      break;
  }

  // If user explicitly chose to bake composition guide lines into export print overlay
  if (bakeGuideIntoExport && activeGuideId && activeGuideId !== 'none') {
    resultCanvas = renderBakeGuideOverlay(resultCanvas, activeGuideId, settings);
  }

  return resultCanvas;
}

// ── PAPER OF AN OLD CAMERA ─────────────────────────────────────────────────
function renderCameraPaper(source: HTMLCanvasElement, paper: CameraPaper | undefined): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!paper || !ctx) return source;

  const unit = Math.min(source.width, source.height);
  const left = Math.round(paper.margins.left * unit);
  const top = Math.round(paper.margins.top * unit);
  canvas.width = source.width + left + Math.round(paper.margins.right * unit);
  canvas.height = source.height + top + Math.round(paper.margins.bottom * unit);

  const sheet = ctx.createLinearGradient(0, 0, 0, canvas.height);
  sheet.addColorStop(0, paper.paperTop);
  sheet.addColorStop(1, paper.paperBottom);
  ctx.fillStyle = sheet;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, left, top);

  // The picture lies a little deeper than the paper
  ctx.strokeStyle = 'rgba(60, 40, 40, 0.275)';
  ctx.lineWidth = Math.max(1, unit * 0.003);
  ctx.strokeRect(left, top, source.width, source.height);
  return canvas;
}

// ── 01. CLEAN BORDER ────────────────────────────────────────────────────────
function renderCleanBorder(source: HTMLCanvasElement, settings: FrameSettings): HTMLCanvasElement {
  const srcW = source.width;
  const srcH = source.height;
  const longest = Math.max(srcW, srcH);
  const borderPx = Math.max(2, Math.round(longest * ((settings.borderWidth || 4) / 100)));
  const innerPadPx = Math.max(0, Math.round(longest * ((settings.innerPadding || 0) / 100)));
  const totalMargin = borderPx + innerPadPx;

  const outW = srcW + totalMargin * 2;
  const outH = srcH + totalMargin * 2;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return source;

  // Fill outer border
  ctx.fillStyle = settings.borderColor || '#F5F5F0';
  ctx.fillRect(0, 0, outW, outH);

  // If inner padding, fill inner matte gap
  if (innerPadPx > 0) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(borderPx, borderPx, srcW + innerPadPx * 2, srcH + innerPadPx * 2);
  }

  // Draw image with optional corner radius
  const imgX = totalMargin;
  const imgY = totalMargin;

  if (settings.cornerRadius > 0) {
    ctx.save();
    const r = Math.min(settings.cornerRadius, srcW / 4, srcH / 4);
    drawRoundedRect(ctx, imgX, imgY, srcW, srcH, r);
    if (typeof ctx.clip === 'function') ctx.clip();
    ctx.drawImage(source, imgX, imgY, srcW, srcH);
    ctx.restore();
  } else {
    ctx.drawImage(source, imgX, imgY, srcW, srcH);
  }

  return canvas;
}

// ── 02. INSTANT PRINT (Polaroid style) ──────────────────────────────────────
function renderInstantPrint(source: HTMLCanvasElement, settings: FrameSettings): HTMLCanvasElement {
  const srcW = source.width;
  const srcH = source.height;

  // Authentic Instant print proportions: narrow top/sides, wide bottom chin
  const sideMargin = Math.max(16, Math.round(srcW * 0.07));
  const topMargin = Math.max(16, Math.round(srcH * 0.07));
  const bottomChin = Math.max(64, Math.round(srcH * 0.22));

  const outW = srcW + sideMargin * 2;
  const outH = srcH + topMargin + bottomChin;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return source;

  // Background archival cardstock (warm cream/off-white)
  ctx.fillStyle = settings.borderColor || '#F8F6F0';
  ctx.fillRect(0, 0, outW, outH);

  // Draw subtle inner shadow around photo window
  ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.fillRect(sideMargin - 1, topMargin - 1, srcW + 2, srcH + 2);

  // Draw photo
  ctx.drawImage(source, sideMargin, topMargin, srcW, srcH);

  // Bottom Chin: Date and/or Caption
  const chinCenterY = topMargin + srcH + bottomChin * 0.48;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const captionText = settings.caption.trim();
  const fontSize = Math.max(12, Math.round(bottomChin * 0.24));

  if (captionText) {
    ctx.font = `italic ${fontSize}px "Courier New", Courier, monospace`;
    ctx.fillStyle = '#2A2A2A';
    ctx.fillText(captionText, outW / 2, chinCenterY);

    if (settings.showDate) {
      const dateFontSize = Math.max(9, Math.round(fontSize * 0.65));
      ctx.font = `${dateFontSize}px monospace`;
      ctx.fillStyle = '#666666';
      ctx.fillText(formatDateString(), outW / 2, chinCenterY + fontSize * 1.1);
    }
  } else if (settings.showDate) {
    ctx.font = `${fontSize}px "Courier New", Courier, monospace`;
    ctx.fillStyle = '#444444';
    ctx.fillText(formatDateString(), outW / 2, chinCenterY);
  }

  return canvas;
}

// ── 03. DIGICAM DATE STAMP ──────────────────────────────────────────────────
function renderDigicamDate(
  source: HTMLCanvasElement,
  settings: FrameSettings,
  activeDigicamName?: string
): HTMLCanvasElement {
  const srcW = source.width;
  const srcH = source.height;

  const canvas = document.createElement('canvas');
  canvas.width = srcW;
  canvas.height = srcH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return source;

  // Draw original image
  ctx.drawImage(source, 0, 0);

  const stampScale = Math.max(12, Math.round(srcH * 0.038));
  ctx.save();
  ctx.globalAlpha = settings.frameOpacity ?? 0.95;

  // Amber 7-Segment / Retro Digicam Date Stamp (Bottom Right)
  if (settings.showDate !== false) {
    const dateStr = formatDateDigicam(settings.showTime);
    ctx.font = `bold ${stampScale}px monospace`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';

    const stampX = srcW - Math.round(srcW * 0.04);
    const stampY = srcH - Math.round(srcH * 0.04);

    // Glowing amber LCD stamp
    ctx.shadowColor = 'rgba(255, 133, 0, 0.85)';
    ctx.shadowBlur = Math.max(3, stampScale * 0.25);
    ctx.fillStyle = '#FF8500';
    ctx.fillText(dateStr, stampX, stampY);
  }

  // Camera Profile Label Stamp (Top Left)
  if (settings.showCameraLabel) {
    const label = (settings.cameraLabel || activeDigicamName || 'AWWCAM CCD-03').toUpperCase();
    const labelScale = Math.max(10, Math.round(srcH * 0.024));
    ctx.font = `bold ${labelScale}px monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    const labelX = Math.round(srcW * 0.04);
    const labelY = Math.round(srcH * 0.04);

    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = 'rgba(245, 245, 240, 0.85)';
    ctx.fillText(label, labelX, labelY);
  }

  ctx.restore();
  return canvas;
}

// ── 04. 35MM NEGATIVE FILM REBATE ───────────────────────────────────────────
function render35mmNegative(source: HTMLCanvasElement, settings: FrameSettings): HTMLCanvasElement {
  const srcW = source.width;
  const srcH = source.height;

  // Rebate dimensions: top and bottom perforated rails
  const railH = Math.max(28, Math.round(srcH * 0.14));
  const sideMargin = Math.max(16, Math.round(srcW * 0.05));

  const outW = srcW + sideMargin * 2;
  const outH = srcH + railH * 2;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return source;

  // Film Base Black Rebate
  ctx.fillStyle = '#080808';
  ctx.fillRect(0, 0, outW, outH);

  // Draw Photo
  ctx.drawImage(source, sideMargin, railH, srcW, srcH);

  if (settings.showMarkings !== false) {
    ctx.save();
    // Sprocket Holes (Top and Bottom)
    const sprocketW = Math.max(8, Math.round(railH * 0.35));
    const sprocketH = Math.max(12, Math.round(railH * 0.52));
    const sprocketSpacing = Math.max(16, Math.round(sprocketW * 2.1));
    const sprocketYTop = Math.round((railH - sprocketH) / 2);
    const sprocketYBottom = outH - railH + sprocketYTop;

    ctx.fillStyle = '#181818';
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1;

    for (let x = Math.round(sprocketSpacing / 2); x < outW; x += sprocketSpacing) {
      drawRoundedRect(ctx, x, sprocketYTop, sprocketW, sprocketH, 3);
      if (typeof ctx.fill === 'function') ctx.fill();
      if (typeof ctx.stroke === 'function') ctx.stroke();

      drawRoundedRect(ctx, x, sprocketYBottom, sprocketW, sprocketH, 3);
      if (typeof ctx.fill === 'function') ctx.fill();
      if (typeof ctx.stroke === 'function') ctx.stroke();
    }

    // Film Stock & Frame Number Markings (Authentic Amber/Gold Film Imprint)
    ctx.fillStyle = '#D4A017'; // Kodak gold / amber film rebate ink
    const fontSize = Math.max(9, Math.round(railH * 0.22));
    ctx.font = `bold ${fontSize}px monospace`;
    ctx.textBaseline = 'middle';

    // Top rail text
    const label = settings.cameraLabel || 'AWWCAM 400 FILM';
    ctx.fillText(`${label} · SAFETY FILM · 24 EXP`, sideMargin, Math.round(railH * 0.88));

    // Bottom rail text (Frame numbers and DX edge tick marks)
    const bottomTextY = outH - Math.round(railH * 0.15);
    ctx.fillText('▶ 24A', sideMargin, bottomTextY);
    ctx.fillText('25', sideMargin + srcW * 0.45, bottomTextY);
    ctx.fillText('▶ 25A', outW - sideMargin - 60, bottomTextY);

    ctx.restore();
  }

  return canvas;
}

// ── 05. 120 MEDIUM FORMAT REBATE ────────────────────────────────────────────
function render120MediumFormat(source: HTMLCanvasElement, settings: FrameSettings): HTMLCanvasElement {
  const srcW = source.width;
  const srcH = source.height;
  const margin = Math.max(20, Math.round(Math.max(srcW, srcH) * 0.08));

  const outW = srcW + margin * 2;
  const outH = srcH + margin * 2;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return source;

  // Deep matte black film carrier
  ctx.fillStyle = '#0D0D0D';
  ctx.fillRect(0, 0, outW, outH);

  // Draw Photo
  ctx.drawImage(source, margin, margin, srcW, srcH);

  if (settings.showMarkings !== false) {
    ctx.save();
    ctx.strokeStyle = '#333333';
    ctx.lineWidth = 1;

    // Registration Crosshairs on edge midpoints
    drawCrosshair(ctx, margin / 2, outH / 2, 8);
    drawCrosshair(ctx, outW - margin / 2, outH / 2, 8);
    drawCrosshair(ctx, outW / 2, margin / 2, 8);
    drawCrosshair(ctx, outW / 2, outH - margin / 2, 8);

    // Frame Numbering & Film Legend in subtle grey
    ctx.fillStyle = '#777777';
    const fontSize = Math.max(10, Math.round(margin * 0.32));
    ctx.font = `bold ${fontSize}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillText('AWWCAM 120 FORMAT · KODAK ALIGNMENT', outW / 2, margin * 0.45);
    ctx.fillText('▲  12  ▲', outW / 2, outH - margin * 0.45);

    ctx.restore();
  }

  return canvas;
}

// ── 06. CINEMA MATTE ────────────────────────────────────────────────────────
function renderCinemaMatte(source: HTMLCanvasElement, settings: FrameSettings): HTMLCanvasElement {
  const srcW = source.width;
  const srcH = source.height;

  const canvas = document.createElement('canvas');
  canvas.width = srcW;
  canvas.height = srcH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return source;

  // Soft curved aperture corners
  const radius = Math.max(8, Math.round(srcH * ((settings.cornerRadius || 12) / 200)));

  ctx.save();
  drawRoundedRect(ctx, 0, 0, srcW, srcH, radius);
  if (typeof ctx.clip === 'function') ctx.clip();
  ctx.drawImage(source, 0, 0);
  ctx.restore();

  // Subtle theatrical letterbox border line
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
  ctx.lineWidth = Math.max(1, Math.round(srcH * 0.005));
  drawStrokeRect(ctx, 0, 0, srcW, srcH);

  return canvas;
}

// ── 07. GALLERY PRINT (Museum Mat Board) ────────────────────────────────────
function renderGalleryPrint(source: HTMLCanvasElement, settings: FrameSettings): HTMLCanvasElement {
  const srcW = source.width;
  const srcH = source.height;

  // Weighted matting: top and sides symmetrical, extra chin at bottom
  const sideMat = Math.max(24, Math.round(srcW * 0.085));
  const topMat = Math.max(24, Math.round(srcH * 0.085));
  const bottomMat = Math.max(48, Math.round(srcH * 0.14));

  const outW = srcW + sideMat * 2;
  const outH = srcH + topMat + bottomMat;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return source;

  // Archival Museum White Mat Board
  ctx.fillStyle = settings.borderColor || '#FAF9F6';
  ctx.fillRect(0, 0, outW, outH);

  // Bevel Relief Inset Line around photo aperture
  const bevelOffset = Math.max(2, Math.round(sideMat * 0.15));
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.lineWidth = 1;
  drawStrokeRect(
    ctx,
    sideMat - bevelOffset,
    topMat - bevelOffset,
    srcW + bevelOffset * 2,
    srcH + bevelOffset * 2
  );

  // Draw Photo
  ctx.drawImage(source, sideMat, topMat, srcW, srcH);

  // Gallery Caption Plate
  const caption = settings.caption.trim() || 'AWWCAM EXHIBIT';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = Math.max(11, Math.round(bottomMat * 0.22));

  const captionY = topMat + srcH + bottomMat * 0.48;
  ctx.font = `${fontSize}px "Georgia", serif`;
  ctx.fillStyle = '#2B2B2B';
  ctx.fillText(caption, outW / 2, captionY);

  if (settings.showDate) {
    const subSize = Math.max(8, Math.round(fontSize * 0.65));
    ctx.font = `${subSize}px monospace`;
    ctx.fillStyle = '#777777';
    ctx.fillText(formatDateString(), outW / 2, captionY + fontSize * 1.15);
  }

  return canvas;
}

// ── 08. CONTACT SHEET ───────────────────────────────────────────────────────
function renderContactSheet(source: HTMLCanvasElement, settings: FrameSettings): HTMLCanvasElement {
  const srcW = source.width;
  const srcH = source.height;
  const margin = Math.max(18, Math.round(Math.max(srcW, srcH) * 0.06));

  const outW = srcW + margin * 2;
  const outH = srcH + margin * 2;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return source;

  // Dark contact sheet base
  ctx.fillStyle = '#111111';
  ctx.fillRect(0, 0, outW, outH);

  // Draw Photo
  ctx.drawImage(source, margin, margin, srcW, srcH);

  if (settings.showMarkings !== false) {
    ctx.save();
    // Red grease pencil wax crop marks
    ctx.strokeStyle = '#E8492A';
    ctx.lineWidth = Math.max(2, Math.round(margin * 0.12));
    ctx.lineCap = 'round';

    const tick = Math.max(12, Math.round(margin * 0.8));
    // Top-left grease mark
    ctx.beginPath();
    ctx.moveTo(margin - tick * 0.5, margin);
    ctx.lineTo(margin + tick, margin);
    ctx.moveTo(margin, margin - tick * 0.5);
    ctx.lineTo(margin, margin + tick);
    // Bottom-right grease mark
    ctx.moveTo(outW - margin - tick, outH - margin);
    ctx.lineTo(outW - margin + tick * 0.5, outH - margin);
    ctx.moveTo(outW - margin, outH - margin - tick);
    ctx.lineTo(outW - margin, outH - margin + tick * 0.5);
    ctx.stroke();

    // Roll index in chalk white
    ctx.fillStyle = '#D5D5D0';
    const fontSize = Math.max(9, Math.round(margin * 0.35));
    ctx.font = `bold ${fontSize}px monospace`;
    ctx.fillText(settings.caption || 'ROLL 04 / PROOF', margin, margin * 0.65);

    ctx.restore();
  }

  return canvas;
}

// ── 09. VIEWFINDER CORNERS ──────────────────────────────────────────────────
function renderViewfinderCorners(source: HTMLCanvasElement, settings: FrameSettings): HTMLCanvasElement {
  const srcW = source.width;
  const srcH = source.height;

  const canvas = document.createElement('canvas');
  canvas.width = srcW;
  canvas.height = srcH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return source;

  // Draw Photo
  ctx.drawImage(source, 0, 0);

  ctx.save();
  ctx.globalAlpha = settings.frameOpacity ?? 0.9;
  ctx.strokeStyle = settings.borderColor || '#F5F5F0';
  ctx.lineWidth = Math.max(2, Math.round(Math.min(srcW, srcH) * 0.0035));

  const bracketLen = Math.max(14, Math.round(Math.min(srcW, srcH) * 0.06));
  const inset = Math.max(12, Math.round(Math.min(srcW, srcH) * 0.04));

  // 4 Tactical Corner Brackets
  // Top Left
  ctx.beginPath();
  ctx.moveTo(inset, inset + bracketLen);
  ctx.lineTo(inset, inset);
  ctx.lineTo(inset + bracketLen, inset);
  // Top Right
  ctx.moveTo(srcW - inset - bracketLen, inset);
  ctx.lineTo(srcW - inset, inset);
  ctx.lineTo(srcW - inset, inset + bracketLen);
  // Bottom Left
  ctx.moveTo(inset, srcH - inset - bracketLen);
  ctx.lineTo(inset, srcH - inset);
  ctx.lineTo(inset + bracketLen, srcH - inset);
  // Bottom Right
  ctx.moveTo(srcW - inset - bracketLen, srcH - inset);
  ctx.lineTo(srcW - inset, srcH - inset);
  ctx.lineTo(srcW - inset, srcH - inset - bracketLen);
  ctx.stroke();

  // Subtle Center Crosshair
  const cx = srcW / 2;
  const cy = srcH / 2;
  const crossLen = Math.max(6, Math.round(bracketLen * 0.4));
  ctx.beginPath();
  ctx.moveTo(cx - crossLen, cy);
  ctx.lineTo(cx + crossLen, cy);
  ctx.moveTo(cx, cy - crossLen);
  ctx.lineTo(cx, cy + crossLen);
  ctx.stroke();

  ctx.restore();
  return canvas;
}

// ── 10/11. MINIMAL BORDER ───────────────────────────────────────────────────
function renderMinimalBorder(source: HTMLCanvasElement, color: string, borderPercent: number): HTMLCanvasElement {
  const srcW = source.width;
  const srcH = source.height;
  const borderPx = Math.max(2, Math.round(Math.max(srcW, srcH) * (borderPercent / 100)));

  const outW = srcW + borderPx * 2;
  const outH = srcH + borderPx * 2;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return source;

  ctx.fillStyle = color;
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(source, borderPx, borderPx, srcW, srcH);

  return canvas;
}

// ── HELPERS ─────────────────────────────────────────────────────────────────
function drawStrokeRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
) {
  if (typeof ctx.strokeRect === 'function') {
    ctx.strokeRect(x, y, w, h);
  } else if (typeof ctx.rect === 'function') {
    if (typeof ctx.beginPath === 'function') ctx.beginPath();
    ctx.rect(x, y, w, h);
    if (typeof ctx.stroke === 'function') ctx.stroke();
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  if (typeof ctx.roundRect === 'function') {
    if (typeof ctx.beginPath === 'function') ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (typeof ctx.closePath === 'function') ctx.closePath();
    return;
  }
  if (typeof ctx.arcTo === 'function') {
    if (typeof ctx.beginPath === 'function') ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    if (typeof ctx.closePath === 'function') ctx.closePath();
    return;
  }
  if (typeof ctx.rect === 'function') {
    if (typeof ctx.beginPath === 'function') ctx.beginPath();
    ctx.rect(x, y, w, h);
    if (typeof ctx.closePath === 'function') ctx.closePath();
  }
}

function drawCrosshair(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  if (typeof ctx.beginPath !== 'function') return;
  ctx.beginPath();
  if (typeof ctx.arc === 'function') {
    ctx.arc(cx, cy, size * 0.6, 0, Math.PI * 2);
  }
  if (typeof ctx.moveTo === 'function' && typeof ctx.lineTo === 'function') {
    ctx.moveTo(cx - size, cy);
    ctx.lineTo(cx + size, cy);
    ctx.moveTo(cx, cy - size);
    ctx.lineTo(cx, cy + size);
  }
  if (typeof ctx.stroke === 'function') {
    ctx.stroke();
  }
}

function formatDateString(): string {
  const now = new Date();
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  return `${months[now.getMonth()]} ${String(now.getDate()).padStart(2, '0')}, ${now.getFullYear()}`;
}

function formatDateDigicam(includeTime = false): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  let result = `'${yy} ${mm} ${dd}`;
  if (includeTime) {
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    result += `  ${hh}:${min}`;
  }
  return result;
}

// ── BAKE COMPOSITION GUIDES OVERLAY (PRINT OVERLAY ONLY) ───────────────────
function renderBakeGuideOverlay(
  source: HTMLCanvasElement,
  guideId: string,
  _settings: FrameSettings
): HTMLCanvasElement {
  const w = source.width;
  const h = source.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return source;

  ctx.drawImage(source, 0, 0);

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.lineWidth = Math.max(1, Math.round(Math.min(w, h) * 0.0015));

  if (guideId === 'rule_of_thirds') {
    ctx.setLineDash([Math.round(w * 0.005), Math.round(w * 0.005)]);
    // Horizontal
    ctx.beginPath();
    ctx.moveTo(0, h / 3);
    ctx.lineTo(w, h / 3);
    ctx.moveTo(0, (h * 2) / 3);
    ctx.lineTo(w, (h * 2) / 3);
    // Vertical
    ctx.moveTo(w / 3, 0);
    ctx.lineTo(w / 3, h);
    ctx.moveTo((w * 2) / 3, 0);
    ctx.lineTo((w * 2) / 3, h);
    ctx.stroke();

    // Power points
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.7)';
    const r = Math.max(3, Math.round(w * 0.004));
    for (const px of [w / 3, (w * 2) / 3]) {
      for (const py of [h / 3, (h * 2) / 3]) {
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (guideId === 'golden_ratio') {
    ctx.setLineDash([Math.round(w * 0.005), Math.round(w * 0.003)]);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.382);
    ctx.lineTo(w, h * 0.382);
    ctx.moveTo(0, h * 0.618);
    ctx.lineTo(w, h * 0.618);
    ctx.moveTo(w * 0.382, 0);
    ctx.lineTo(w * 0.382, h);
    ctx.moveTo(w * 0.618, 0);
    ctx.lineTo(w * 0.618, h);
    ctx.stroke();
  } else if (guideId === 'center_crosshair') {
    drawCrosshair(ctx, w / 2, h / 2, Math.max(16, Math.round(w * 0.025)));
  } else if (guideId === 'horizon_level') {
    ctx.beginPath();
    ctx.moveTo(w * 0.1, h / 2);
    ctx.lineTo(w * 0.9, h / 2);
    ctx.stroke();
  } else if (guideId === 'cinema_safe_area') {
    // 90% action safe & 80% title safe
    drawStrokeRect(ctx, w * 0.05, h * 0.05, w * 0.9, h * 0.9);
    drawStrokeRect(ctx, w * 0.1, h * 0.1, w * 0.8, h * 0.8);
  } else if (guideId === 'focus_brackets') {
    const bw = Math.round(w * 0.15);
    const bh = Math.round(h * 0.15);
    const cx = w / 2;
    const cy = h / 2;
    const arm = Math.round(bw * 0.25);
    ctx.beginPath();
    // TL
    ctx.moveTo(cx - bw, cy - bh + arm);
    ctx.lineTo(cx - bw, cy - bh);
    ctx.lineTo(cx - bw + arm, cy - bh);
    // TR
    ctx.moveTo(cx + bw - arm, cy - bh);
    ctx.lineTo(cx + bw, cy - bh);
    ctx.lineTo(cx + bw, cy - bh + arm);
    // BL
    ctx.moveTo(cx - bw, cy + bh - arm);
    ctx.lineTo(cx - bw, cy + bh);
    ctx.lineTo(cx - bw + arm, cy + bh);
    // BR
    ctx.moveTo(cx + bw - arm, cy + bh);
    ctx.lineTo(cx + bw, cy + bh);
    ctx.lineTo(cx + bw, cy + bh - arm);
    ctx.stroke();
  } else if (guideId === 'anamorphic_guides') {
    // 2.39:1 scope mask lines
    const targetH = w / 2.39;
    if (targetH < h) {
      const barH = (h - targetH) / 2;
      ctx.beginPath();
      ctx.moveTo(0, barH);
      ctx.lineTo(w, barH);
      ctx.moveTo(0, h - barH);
      ctx.lineTo(w, h - barH);
      ctx.stroke();
    }
  }

  ctx.restore();
  return canvas;
}


/**
 * Composites a frame onto a photo Blob at native resolution.
 * If frameId is 'none', returns pristine blob with native dimensions.
 */
export async function compositeFrameFromBlob(
  blob: Blob,
  settings: FrameSettings,
  activeDigicamName?: string,
  width?: number,
  height?: number
): Promise<{ blob: Blob; width: number; height: number }> {
  if (!settings || settings.frameId === 'none') {
    return new Promise((resolve) => {
      const img = new Image();
      const u = URL.createObjectURL(blob);
      img.onload = () => {
        URL.revokeObjectURL(u);
        resolve({ blob, width: width || img.naturalWidth || img.width || 1920, height: height || img.naturalHeight || img.height || 1080 });
      };
      img.onerror = () => {
        URL.revokeObjectURL(u);
        resolve({ blob, width: width || 1920, height: height || 1080 });
      };
      img.src = u;
    });
  }

  let source: HTMLImageElement | ImageBitmap;
  if (typeof createImageBitmap === 'function') {
    try {
      source = await createImageBitmap(blob);
    } catch {
      source = await loadImageFromBlob(blob);
    }
  } else {
    source = await loadImageFromBlob(blob);
  }

  const srcW = width || source.width;
  const srcH = height || source.height;
  const canvas = document.createElement('canvas');
  canvas.width = srcW;
  canvas.height = srcH;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(source as CanvasImageSource, 0, 0, srcW, srcH);
  }

  const framedCanvas = compositeFrame({
    sourceCanvas: canvas,
    settings,
    activeDigicamName,
  });

  const framedBlob = await new Promise<Blob>((resolve) => {
    if (typeof framedCanvas.toBlob === 'function') {
      framedCanvas.toBlob((b) => resolve(b || blob), 'image/jpeg', 0.94);
    } else {
      resolve(blob);
    }
  });

  return {
    blob: framedBlob,
    width: framedCanvas.width,
    height: framedCanvas.height,
  };
}

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const u = URL.createObjectURL(blob);
    img.onload = () => {
      URL.revokeObjectURL(u);
      resolve(img);
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(u);
      reject(e);
    };
    img.src = u;
  });
}
