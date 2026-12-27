import { useEffect, type RefObject } from 'react';
import { NO_INSETS } from '../capture/frameGeometry';
import { useViewfinderStore } from '../stores/viewfinderStore';

/** Height of the buttons along the top, below the phone's own status bar */
const TOP_BAR = 60;
/** The tools beside the picture on a wider screen */
const TOOLS_COLUMN = 84;
const WIDE_SCREEN = 640;
/** An open sheet covers this much of a phone's height; wider screens have it down the right side */
const SHEET_SHARE = 0.58;
const sidePanelWidth = (width: number) => (width >= 1024 ? 360 : width >= 768 ? 340 : 320);

function safeAreaTop(): number {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')) || 0;
}

/** Keeps the picture clear of the controls: measures how much of the screen they take. */
export function useViewfinderInsets(deck: RefObject<HTMLElement>, sheetOpen: boolean): void {
  const setInsets = useViewfinderStore((state) => state.setInsets);

  useEffect(() => {
    const element = deck.current;
    if (!element) return;

    const measure = () => {
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) return setInsets(NO_INSETS);
      const { innerWidth: width, innerHeight: height } = window;
      const onTheSide = box.height >= height;
      const wide = width >= WIDE_SCREEN;
      const controls = Math.round(onTheSide ? width - box.left : height - box.top);
      const sheet = !sheetOpen ? 0 : wide ? sidePanelWidth(width) : Math.round(height * SHEET_SHARE);
      const tools = wide ? TOOLS_COLUMN : 0;
      setInsets({
        top: onTheSide ? 0 : TOP_BAR + safeAreaTop(),
        right: onTheSide ? Math.max(controls, sheet) : wide ? Math.max(tools, sheet) : 0,
        bottom: onTheSide ? 0 : wide ? controls : Math.max(controls, sheet),
        left: tools,
      });
    };

    measure();
    window.addEventListener('resize', measure);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [deck, sheetOpen, setInsets]);

  useEffect(() => () => setInsets(NO_INSETS), [setInsets]);
}
