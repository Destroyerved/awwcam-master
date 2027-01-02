import { useEffect, useState, type RefObject } from 'react';

/**
 * Phones can take the graphics chip away from a page, for example while it is in the background or
 * when memory runs out. The canvas stays black from then on, even once the chip is back.
 *
 * Returns a number that goes up when it is time to start over. Use it as the `key` of the canvas and
 * in the dependencies of the effects that set up its renderer, so a new canvas gets a new renderer.
 */
export function useCanvasRevival(canvasRef: RefObject<HTMLCanvasElement | null>, isMounted = true): number {
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !isMounted) return;
    let isLost = false;

    const handleLost = (event: Event) => {
      // Without this the browser never gives the chip back
      event.preventDefault();
      isLost = true;
    };
    const revive = () => {
      if (isLost) setGeneration((count) => count + 1);
    };
    // iOS does not always say that the chip is back. It is when you return to the app.
    const handleVisibility = () => {
      if (!document.hidden) revive();
    };

    canvas.addEventListener('webglcontextlost', handleLost);
    canvas.addEventListener('webglcontextrestored', revive);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      canvas.removeEventListener('webglcontextlost', handleLost);
      canvas.removeEventListener('webglcontextrestored', revive);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [canvasRef, generation, isMounted]);

  return generation;
}
