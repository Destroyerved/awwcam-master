import type { ReactNode } from 'react';
import { barsOf, dateStamp } from '@/lib/segments';
import { STICKER_PARTS, type StickerId } from '@/lib/stickers';

const Icon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export const ArrowLeft = () => <Icon><path d="M14.5 5.5 8 12l6.5 6.5" /></Icon>;
export const ArrowRight = () => <Icon><path d="M9.5 5.5 16 12l-6.5 6.5" /></Icon>;
export const Undo = () => <Icon><path d="M8.5 5 4 9.5 8.5 14M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3" /></Icon>;
export const Close = () => <Icon><path d="m6 6 12 12M18 6 6 18" /></Icon>;

/** A number on a seven-segment display, like on the back of a digicam. */
export function Digits({ value, label }: { value: string; label?: string }) {
  let x = 0;
  const signs = [...value].map((sign) => {
    const at = x;
    x += sign === ' ' ? 6 : sign === "'" ? 5 : 11.5;
    return { sign, at };
  });
  return (
    <svg className="digits" viewBox={`0 0 ${x} 18`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <g transform="skewX(-6) translate(1.5)">
        {signs.map(({ sign, at }, index) =>
          sign === ' ' ? null : <path key={index} transform={`translate(${at})`} d={sign === "'" ? 'M1.5 1h2l-1 4h-1z' : barsOf(sign).join('')} />
        )}
      </g>
    </svg>
  );
}

export const Today = () => <Digits value={dateStamp()} />;

export function Sticker({ id }: { id: StickerId }) {
  const parts = STICKER_PARTS[id];
  return (
    <svg viewBox="-8 -8 116 116" aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">
      {parts.map(({ d, fill, width = 0 }, index) => (
        <path key={`edge${index}`} d={d} fill={fill ? '#fff' : 'none'} stroke="#fff" strokeWidth={width + 11} />
      ))}
      {parts.map(({ d, fill, stroke, width }, index) => (
        <path key={index} d={d} fill={fill ?? 'none'} stroke={stroke} strokeWidth={width} />
      ))}
      {id === 'aww' && (
        <text x="50" y="57" textAnchor="middle" fill="#fff" fontFamily="var(--font-display)" fontWeight="800" fontSize="27">
          aww
        </text>
      )}
    </svg>
  );
}
