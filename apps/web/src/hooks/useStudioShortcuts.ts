import { useEffect } from 'react';
import { ALL_FILM_PROFILES } from '../digicams/registry';

export interface StudioShortcutsHandlers {
  enabled?: boolean;
  onCapture?: () => void;
  onModeCamera?: () => void;
  onModeStudio?: () => void;
  onModeGallery?: () => void;
  onToggleFavorite?: () => void;
  onToggleBeforeAfter?: () => void;
  onSelectProfileByIndex?: (profileId: string) => void;
  onToggleHelp?: () => void;
  onEscape?: () => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    target.isContentEditable
  );
}

/**
 * Global keyboard shortcuts for Desktop Photography Studio & Camera.
 * Ignores keystrokes inside form fields except Escape.
 */
export function useStudioShortcuts(handlers: StudioShortcutsHandlers): void {
  const {
    enabled = true,
    onCapture,
    onModeCamera,
    onModeStudio,
    onModeGallery,
    onToggleFavorite,
    onToggleBeforeAfter,
    onSelectProfileByIndex,
    onToggleHelp,
    onEscape,
  } = handlers;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'Escape') {
        onEscape?.();
        return;
      }

      if (isEditableTarget(e.target)) return;

      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        onToggleHelp?.();
        return;
      }

      if (e.code === 'Space' || e.key === ' ') {
        if (onCapture) {
          e.preventDefault();
          onCapture();
        }
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 'c') {
        onModeCamera?.();
      } else if (lower === 'e') {
        onModeStudio?.();
      } else if (lower === 'g') {
        onModeGallery?.();
      } else if (lower === 'f') {
        onToggleFavorite?.();
      } else if (lower === 'b') {
        onToggleBeforeAfter?.();
      } else if (e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        const profile = ALL_FILM_PROFILES[idx];
        if (profile && onSelectProfileByIndex) {
          onSelectProfileByIndex(profile.id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    enabled,
    onCapture,
    onModeCamera,
    onModeStudio,
    onModeGallery,
    onToggleFavorite,
    onToggleBeforeAfter,
    onSelectProfileByIndex,
    onToggleHelp,
    onEscape,
  ]);
}
