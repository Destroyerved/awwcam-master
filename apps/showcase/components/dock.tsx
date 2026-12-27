'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { LOOKS, lookImage, lookTitle, type Look } from '@/lib/film/looks';
import { ArrowLeft, ArrowRight, Digits } from './icons';

type Props = {
  look: Look;
  hidden: boolean;
  left: number;
  prints: string[];
  tray: RefObject<HTMLAnchorElement | null>;
  onLook: (id: string, direction?: 1 | -1) => void;
  onShoot: () => void;
};

/** The controls of the camera that this page is: looks on the left, shutter in the middle, prints on the right. */
export function Dock({ look, hidden, left, prints, tray, onLook, onShoot }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const index = LOOKS.indexOf(look);
  const step = (by: 1 | -1) => onLook(LOOKS[(index + by + LOOKS.length) % LOOKS.length].id, by);

  useEffect(() => {
    if (hidden) panel.current?.hidePopover?.();
  }, [hidden]);

  return (
    <div className="dock" data-hidden={hidden || undefined} inert={hidden}>
      <div className="dock-looks">
        <button type="button" className="round" onClick={() => step(-1)} aria-label="Previous look">
          <ArrowLeft />
        </button>
        <button type="button" className="now" popoverTarget="all-looks" aria-label={`Look: ${lookTitle(look)}. Show all looks`}>
          <img src={lookImage(look.id)} width="44" height="44" alt="" />
          <span>{lookTitle(look)}</span>
        </button>
        <button type="button" className="round" onClick={() => step(1)} aria-label="Next look">
          <ArrowRight />
        </button>
      </div>
      <button type="button" className="shutter" onClick={onShoot} aria-label="Take a picture of this page" />
      <a className="tray" href="#roll" ref={tray} aria-label={`Your roll: ${prints.length} pictures, ${left} left`}>
        <span className="stack" aria-hidden="true">
          {prints.slice(-3).map((url) => (
            <img key={url} src={url} alt="" />
          ))}
        </span>
        <span className="count" aria-hidden="true">
          <Digits value={String(left).padStart(2, '0')} />
          <small>left</small>
        </span>
      </a>

      <div id="all-looks" className="all-looks" popover="auto" ref={panel} data-lenis-prevent>
        <fieldset>
          <legend>Pick a look for this page</legend>
          <div className="look-grid">
            {LOOKS.map((one) => (
              <label key={one.id}>
                <input type="radio" name="look" value={one.id} checked={one === look} onChange={() => onLook(one.id, LOOKS.indexOf(one) > index ? 1 : -1)} />
                <img src={lookImage(one.id)} width="72" height="72" alt="" fetchPriority="low" />
                <span>{lookTitle(one)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </div>
  );
}
