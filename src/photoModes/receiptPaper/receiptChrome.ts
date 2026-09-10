import { ReceiptChromeConfig, ReceiptData } from './types';
import {
  RECEIPT_PAPER_COLOR,
  RECEIPT_INK_COLOR,
  DEFAULT_RECEIPT_CHROME_CONFIG,
  RECEIPT_STORE_NAME,
  RECEIPT_STORE_ADDRESS,
  RECEIPT_STORE_TAGLINE,
  RECEIPT_THANK_YOU,
  RECEIPT_HAVE_NICE_DAY,
  RECEIPT_ITEM_DESC,
  RECEIPT_AUTH_CODE,
} from './constants';
import { getNextTransactionNumber } from './transactionCounter';

/**
 * Formats a Date object into a POS-style timestamp string: "YYYY-MM-DD HH:mm:ss".
 */
export function formatReceiptTimestamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

/**
 * Draws a dashed or dotted receipt divider line across the canvas.
 */
function drawDashedLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  color: string,
  lineWidth = 1.5
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  if (typeof ctx.setLineDash === 'function') {
    ctx.setLineDash([4, 4]);
  }
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders a decorative POS barcode with varying bar widths and barcode numbers.
 */
function drawBarcode(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  topY: number,
  barcodeWidth: number,
  barcodeHeight: number,
  color: string,
  barcodeDigits = '0  42069  13370  5'
): void {
  const barPattern = [
    3, 1, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 2, 1, 1, 3, 2, 2, 1, 1,
    4, 1, 2, 3, 1, 2, 3, 1, 1, 4, 2, 1, 3, 1, 2, 2, 4, 1, 1, 3,
  ];

  const totalUnits = barPattern.reduce((acc, v) => acc + v, 0) + (barPattern.length - 1);
  const unitWidth = barcodeWidth / totalUnits;
  let currentX = centerX - barcodeWidth / 2;

  ctx.fillStyle = color;
  for (let i = 0; i < barPattern.length; i++) {
    const width = barPattern[i] * unitWidth;
    if (i % 2 === 0) {
      ctx.fillRect(currentX, topY, width, barcodeHeight);
    }
    currentX += width + unitWidth;
  }

  // Draw barcode digits underneath
  ctx.font = `${Math.round(barcodeHeight * 0.35)}px 'Courier New', Courier, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(barcodeDigits, centerX, topY + barcodeHeight + 4);
}

/**
 * Composites the full thermal receipt roll chrome onto a dithered photo canvas:
 * 1. Warm cream paper background (#F0EAD6).
 * 2. Monospace POS Header with store name, address, timestamp, and sequential TXN #.
 * 3. Centered photo frame with side margins.
 * 4. Monospace Footer with thank-you note, transaction details, and decorative barcode.
 * 5. Jagged zigzag torn edge and perforation holes.
 */
export function compositeReceiptImage(
  photoCanvas: HTMLCanvasElement,
  customData?: Partial<ReceiptData>,
  customConfig?: Partial<ReceiptChromeConfig>
): HTMLCanvasElement {
  const config: ReceiptChromeConfig = {
    ...DEFAULT_RECEIPT_CHROME_CONFIG,
    ...customConfig,
  };

  const srcWidth = photoCanvas.width || 720;
  const srcHeight = photoCanvas.height || 1680;

  // Compute roll dimensions
  const rollWidth = srcWidth;
  const sideMargin = Math.round(rollWidth * config.sideMarginPercent);
  const photoDrawWidth = rollWidth - sideMargin * 2;
  const photoScale = photoDrawWidth / srcWidth;
  const photoDrawHeight = Math.round(srcHeight * photoScale);

  const headerHeight = Math.round(rollWidth * 0.44);
  const footerHeight = Math.round(rollWidth * 0.52);
  const tornEdgeHeight = Math.round(rollWidth * 0.04);

  const rollHeight = headerHeight + photoDrawHeight + footerHeight + tornEdgeHeight;

  const canvas = document.createElement('canvas');
  canvas.width = rollWidth;
  canvas.height = rollHeight;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    return photoCanvas;
  }

  // 1. Paper Background
  ctx.fillStyle = config.paperColor;
  ctx.fillRect(0, 0, rollWidth, rollHeight);

  // Subtle paper grain overlay
  const grainSize = Math.max(1, Math.round(rollWidth / 400));
  ctx.fillStyle = 'rgba(0, 0, 0, 0.015)';
  for (let i = 0; i < 400; i++) {
    const gx = Math.random() * rollWidth;
    const gy = Math.random() * rollHeight;
    ctx.fillRect(gx, gy, grainSize, grainSize);
  }

  const centerX = rollWidth / 2;
  const contentLeft = sideMargin;
  const contentRight = rollWidth - sideMargin;

  // 2. Header Rendering
  ctx.fillStyle = config.inkColor;
  ctx.textBaseline = 'top';

  // Store Name
  const storeFontSize = Math.round(rollWidth * 0.052);
  ctx.font = `bold ${storeFontSize}px 'Courier New', Courier, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(customData?.storeName || RECEIPT_STORE_NAME, centerX, Math.round(rollWidth * 0.06));

  // Address & Tagline
  const subFontSize = Math.round(rollWidth * 0.032);
  ctx.font = `${subFontSize}px 'Courier New', Courier, monospace`;
  ctx.fillText(customData?.addressLine || RECEIPT_STORE_ADDRESS, centerX, Math.round(rollWidth * 0.135));
  ctx.fillText(customData?.tagline || RECEIPT_STORE_TAGLINE, centerX, Math.round(rollWidth * 0.18));

  // Top Divider
  const headerDivY1 = Math.round(rollWidth * 0.23);
  drawDashedLine(ctx, contentLeft, contentRight, headerDivY1, config.inkColor);

  // Timestamp & Transaction Number
  const timeStr = customData?.timestamp || formatReceiptTimestamp();
  const txnStr = customData?.txnNumber || getNextTransactionNumber();

  const metaFontSize = Math.round(rollWidth * 0.034);
  ctx.font = `bold ${metaFontSize}px 'Courier New', Courier, monospace`;

  ctx.textAlign = 'left';
  ctx.fillText(timeStr, contentLeft, Math.round(rollWidth * 0.26));
  ctx.textAlign = 'right';
  ctx.fillText(txnStr, contentRight, Math.round(rollWidth * 0.26));

  // Bottom Header Divider
  const headerDivY2 = Math.round(rollWidth * 0.32);
  drawDashedLine(ctx, contentLeft, contentRight, headerDivY2, config.inkColor);

  // 3. Photo Frame Rendering
  const photoY = headerHeight;
  ctx.drawImage(
    photoCanvas,
    0, 0, srcWidth, srcHeight,
    sideMargin, photoY, photoDrawWidth, photoDrawHeight
  );

  // 4. Footer Rendering
  const footerStartY = photoY + photoDrawHeight + Math.round(rollWidth * 0.03);

  // Divider above items
  drawDashedLine(ctx, contentLeft, contentRight, footerStartY, config.inkColor);

  // Items Summary
  const itemFontSize = Math.round(rollWidth * 0.034);
  ctx.font = `${itemFontSize}px 'Courier New', Courier, monospace`;
  ctx.textAlign = 'left';
  ctx.fillText(customData?.itemDescription || RECEIPT_ITEM_DESC, contentLeft, footerStartY + Math.round(rollWidth * 0.03));
  ctx.fillText(RECEIPT_AUTH_CODE, contentLeft, footerStartY + Math.round(rollWidth * 0.08));

  // Divider below items
  const footerDivY2 = footerStartY + Math.round(rollWidth * 0.14);
  drawDashedLine(ctx, contentLeft, contentRight, footerDivY2, config.inkColor);

  // Thank You Message
  const thankFontSize = Math.round(rollWidth * 0.042);
  ctx.font = `bold ${thankFontSize}px 'Courier New', Courier, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(RECEIPT_THANK_YOU, centerX, footerDivY2 + Math.round(rollWidth * 0.035));

  const subThankFontSize = Math.round(rollWidth * 0.032);
  ctx.font = `${subThankFontSize}px 'Courier New', Courier, monospace`;
  ctx.fillText(RECEIPT_HAVE_NICE_DAY, centerX, footerDivY2 + Math.round(rollWidth * 0.09));

  // Barcode
  const barcodeY = footerDivY2 + Math.round(rollWidth * 0.155);
  const barcodeW = Math.round(rollWidth * 0.65);
  const barcodeH = Math.round(rollWidth * 0.1);
  drawBarcode(
    ctx,
    centerX,
    barcodeY,
    barcodeW,
    barcodeH,
    config.inkColor,
    customData?.barcodeString || '0  42069  13370  5'
  );

  // 5. Perforated & Torn Bottom Edge
  const tearStartY = rollHeight - tornEdgeHeight;

  // Perforation dots
  ctx.fillStyle = config.inkColor;
  const dotCount = Math.round(rollWidth / 18);
  const dotSpacing = rollWidth / dotCount;
  for (let i = 0; i <= dotCount; i++) {
    ctx.beginPath();
    ctx.arc(i * dotSpacing, tearStartY - 8, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Jagged Zigzag Tear
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, tearStartY);

  const toothWidth = Math.max(8, Math.round(rollWidth / 45));
  let isUp = false;
  for (let x = 0; x <= rollWidth; x += toothWidth) {
    const yOffset = isUp ? -tornEdgeHeight * 0.6 : tornEdgeHeight * 0.6;
    ctx.lineTo(x, tearStartY + yOffset);
    isUp = !isUp;
  }
  ctx.lineTo(rollWidth, rollHeight);
  ctx.lineTo(0, rollHeight);
  ctx.closePath();

  // Clear the tear teeth below the jagged line to transparent
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000000';
  ctx.fill();
  ctx.restore();

  return canvas;
}
