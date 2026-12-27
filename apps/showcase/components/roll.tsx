'use client';

import { dateStamp } from '@/lib/segments';
import { Digits } from './icons';

export const ROLL_SIZE = 12;
export type Shot = { id: number; url: string; canvas: HTMLCanvasElement; look: string };

/** Puts all pictures on one sheet, the way a lab prints a roll. */
function saveSheet(shots: Shot[]) {
  const [cell, gap, edge, head] = [480, 28, 60, 130];
  const tall = shots.every(({ canvas }) => canvas.width > canvas.height) ? 360 : 480;
  const columns = 4;
  const rows = Math.ceil(shots.length / columns);
  const sheet = document.createElement('canvas');
  sheet.width = edge * 2 + columns * cell + (columns - 1) * gap;
  sheet.height = edge + head + rows * (tall + 44) + (rows - 1) * gap + edge;
  const ctx = sheet.getContext('2d')!;
  const font = getComputedStyle(document.documentElement).getPropertyValue('--font-display');
  ctx.fillStyle = '#150a10';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.fillStyle = '#ffd3e3';
  ctx.font = `800 58px ${font}`;
  ctx.fillText('awwcam', edge, edge + 52);
  ctx.textAlign = 'right';
  ctx.font = `600 34px ${font}`;
  ctx.fillText(dateStamp(), sheet.width - edge, edge + 48);
  ctx.textAlign = 'left';
  shots.forEach(({ canvas, look }, index) => {
    const x = edge + (index % columns) * (cell + gap);
    const y = edge + head + Math.floor(index / columns) * (tall + 44 + gap);
    const scale = Math.max(cell / canvas.width, tall / canvas.height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, cell, tall);
    ctx.clip();
    ctx.drawImage(canvas, x + (cell - canvas.width * scale) / 2, y + (tall - canvas.height * scale) / 2, canvas.width * scale, canvas.height * scale);
    ctx.restore();
    ctx.fillStyle = '#ffe07a';
    ctx.font = `600 20px ${font}`;
    ctx.fillText(`${index + 1}   ${look}`, x, y + tall + 32);
  });
  sheet.toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'awwcam-roll.jpg';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }, 'image/jpeg', 0.92);
}

export function Roll({ shots, onClear }: { shots: Shot[]; onClear: () => void }) {
  return (
    <section id="roll" className="roll" data-mark="roll">
      <div className="roll-head">
        <h2>{shots.length ? 'Your roll' : 'Your roll is still empty'}</h2>
        {shots.length ? (
          <>
            <p>Everything you shot on the way here. Tap a picture to keep it, or save them all on one sheet.</p>
            <p className="buttons">
              <button type="button" className="btn btn-pink" onClick={() => saveSheet(shots)}>Save the roll</button>
              <button type="button" className="btn btn-line" onClick={onClear}>Start a new one</button>
            </p>
          </>
        ) : (
          <>
            <p>The pink button takes a picture of this page, in the look that&apos;s on. All 12 land here.</p>
            <p className="buttons"><a className="btn btn-pink" href="#top">Go take some</a></p>
          </>
        )}
      </div>
      <ol className="sheet">
        {Array.from({ length: ROLL_SIZE }, (_, index) => {
          const shot = shots[index];
          return (
            <li key={shot?.id ?? `empty${index}`} data-empty={shot ? undefined : true}>
              {shot && (
                <a href={shot.url} download={`awwcam-${index + 1}.jpg`} aria-label={`Keep picture ${index + 1}, ${shot.look}`}>
                  <img src={shot.url} alt="" />
                </a>
              )}
              <span><Digits value={String(index + 1).padStart(2, '0')} />{shot && <small>{shot.look}</small>}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
