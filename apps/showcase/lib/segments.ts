/** Which bars of a seven-segment digit are on: top, top right, bottom right, bottom, bottom left, top left, middle. */
const DIGITS = ['1111110', '0110000', '1101101', '1111001', '0110011', '1011011', '1011111', '1110000', '1111111', '1111011'];

/** The bars of a digit in a box of 10 by 18. */
export const BARS = [
  'M2.2 1h5.6l-1.4 2h-2.8z',
  'M8.4 1.6v6.6l-.9.8-1.1-1V3.6z',
  'M8.4 16.4V9.8L7.5 9l-1.1 1v4.4z',
  'M2.2 17h5.6l-1.4-2h-2.8z',
  'M1.6 16.4V9.8l.9-.8 1.1 1v4.4z',
  'M1.6 1.6v6.6l.9.8 1.1-1V3.6z',
  'M3 9l.9-1h2.2l.9 1-.9 1H3.9z',
];

export const barsOf = (digit: string) => [...DIGITS[Number(digit)]].flatMap((on, index) => (on === '1' ? [BARS[index]] : []));

/** Today the way a digicam prints it: '05 12 24 */
export function dateStamp(date = new Date()) {
  return `'${[date.getFullYear() % 100, date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join(' ')}`;
}

/** Prints the date into the bottom right corner of a photo. */
export function stampDate(ctx: CanvasRenderingContext2D, right: number, bottom: number, height: number, date = dateStamp()) {
  const unit = height / 18;
  const widths = [...date].map((sign) => (sign === ' ' ? 7 : sign === "'" ? 5 : 11.5));
  ctx.save();
  ctx.translate(right - widths.reduce((sum, width) => sum + width, 0) * unit, bottom - height);
  ctx.scale(unit, unit);
  ctx.fillStyle = '#ff9a2e';
  ctx.shadowColor = '#ff5a00';
  ctx.shadowBlur = height * 0.35;
  [...date].forEach((sign, index) => {
    if (sign === "'") ctx.fill(new Path2D('M1.5 1h2l-1 4h-1z'));
    else if (sign !== ' ') ctx.fill(new Path2D(barsOf(sign).join('')));
    ctx.translate(widths[index], 0);
  });
  ctx.restore();
}
