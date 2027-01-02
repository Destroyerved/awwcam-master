/** The color most film cameras print the date in. */
export const DATE_STAMP_AMBER = '#FF8A24';

/** The orange film-camera date imprint, e.g. '26 12 14 (two-digit year, month, day). */
export function formatDateStamp(date: Date = new Date()): string {
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `'${yy} ${mm} ${dd}`;
}

// Bars: 1 top, 2 upper right, 4 lower right, 8 bottom, 16 lower left, 32 upper left, 64 middle
const DIGITS = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111];

/** Glow around the bars: thickness in bars, how solid, and its own color if it is not the date's. */
const LAYERS: ReadonlyArray<[thickness: number, alpha: number, color?: string]> = [
  [4.6, 22 / 255],
  [3.2, 40 / 255],
  [2, 84 / 255],
  [1, 1],
  [0.4, 150 / 255, 'rgb(255, 240, 214)'],
];

/**
 * Prints a date into the lower right corner of a picture of this size, in the glowing bars that film
 * cameras expose onto the film. Same shape and place as in the Android app.
 */
export function drawDateStamp(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  text: string = formatDateStamp(),
  color: string = DATE_STAMP_AMBER
): void {
  const tall = Math.min(width, height) * 0.042;
  const wide = tall * 0.5;
  const bar = tall * 0.13;
  const gap = bar * 0.75;
  const middle = tall / 2;
  const advance = (char: string) =>
    char === ' ' ? tall * 0.45 : char === "'" ? tall * 0.3 : wide + tall * 0.26;
  const textWidth = [...text].reduce((sum, char) => sum + advance(char), 0);

  ctx.save();
  ctx.translate(width - width * 0.06 - textWidth, height - height * 0.06 - tall);
  ctx.transform(1, 0, -0.09, 1, 0, 0);
  ctx.lineCap = 'round';

  ctx.beginPath();
  let x = 0;
  const line = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.moveTo(x + x1, y1);
    ctx.lineTo(x + x2, y2);
  };
  for (const char of text) {
    if (char === "'") {
      line(bar, 0, bar * 0.7, tall * 0.24);
    } else {
      const lit = DIGITS[Number.parseInt(char, 10)] ?? 0;
      if (lit & 1) line(gap, 0, wide - gap, 0);
      if (lit & 2) line(wide, gap, wide, middle - gap);
      if (lit & 4) line(wide, middle + gap, wide, tall - gap);
      if (lit & 8) line(gap, tall, wide - gap, tall);
      if (lit & 16) line(0, middle + gap, 0, tall - gap);
      if (lit & 32) line(0, gap, 0, middle - gap);
      if (lit & 64) line(gap, middle, wide - gap, middle);
    }
    x += advance(char);
  }

  for (const [thickness, alpha, tint] of LAYERS) {
    ctx.lineWidth = bar * thickness;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = tint ?? color;
    ctx.stroke();
  }
  ctx.restore();
}
