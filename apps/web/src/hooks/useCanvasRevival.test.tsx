import { act, render, screen } from '@testing-library/react';
import { useEffect, useRef, type FC } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useCanvasRevival } from './useCanvasRevival';

const setUp = vi.fn();
const Picture: FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  const generation = useCanvasRevival(ref);
  useEffect(() => setUp(ref.current), [generation]);
  return <canvas key={generation} ref={ref} data-testid="picture" />;
};

const send = (type: string, target: EventTarget = screen.getByTestId('picture')) => {
  const event = new Event(type, { cancelable: true });
  act(() => void target.dispatchEvent(event));
  return event;
};

describe('useCanvasRevival', () => {
  it('starts over on a new canvas when the graphics chip is back, every time', () => {
    render(<Picture />);
    for (let round = 0; round < 2; round++) {
      const before = screen.getByTestId('picture');
      expect(send('webglcontextlost').defaultPrevented).toBe(true);
      expect(screen.getByTestId('picture')).toBe(before);

      send('webglcontextrestored');
      expect(screen.getByTestId('picture')).not.toBe(before);
      expect(setUp).toHaveBeenLastCalledWith(screen.getByTestId('picture'));
    }
  });

  it('also starts over when you come back to the app, but only if the picture was lost', () => {
    render(<Picture />);
    const before = screen.getByTestId('picture');
    send('visibilitychange', document);
    expect(screen.getByTestId('picture')).toBe(before);

    send('webglcontextlost');
    send('visibilitychange', document);
    expect(screen.getByTestId('picture')).not.toBe(before);
  });
});
