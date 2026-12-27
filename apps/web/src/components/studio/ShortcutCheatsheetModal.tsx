import type { FC } from 'react';

export interface ShortcutCheatsheetModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUTS: ReadonlyArray<{ keys: string; action: string }> = [
  { keys: 'Space', action: 'Take a photo' },
  { keys: 'C', action: 'Camera' },
  { keys: 'E', action: 'Studio' },
  { keys: 'G', action: 'Gallery' },
  { keys: 'F', action: 'Add the photo to your favorites' },
  { keys: 'B', action: 'Compare before and after' },
  { keys: '1 – 9', action: 'Pick one of the first nine looks' },
  { keys: '?', action: 'Show or hide this list' },
  { keys: 'Esc', action: 'Close' },
];

export const ShortcutCheatsheetModal: FC<ShortcutCheatsheetModalProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      data-testid="shortcut-cheatsheet-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-surface text-foreground shadow-2xl space-y-4 rounded-3xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
          <div>
            <h3 className="font-display text-xl font-bold">Shortcuts</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="close-shortcut-modal-btn"
            aria-label="Close shortcuts"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-800 text-sm text-gray-400 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="divide-y divide-white/5">
          {SHORTCUTS.map((item) => (
            <div
              key={item.keys}
              className="py-2 flex items-center justify-between gap-3 text-sm"
            >
              <span className="text-gray-200">{item.action}</span>
              <kbd className="whitespace-nowrap rounded-lg bg-gray-800 px-2.5 py-1 text-xs font-bold text-blush">
                {item.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
