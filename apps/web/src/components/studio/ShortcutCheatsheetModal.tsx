import type { FC } from 'react';

export interface ShortcutCheatsheetModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUTS: ReadonlyArray<{ keys: string; action: string; context: string }> = [
  { keys: 'Space', action: 'Capture shutter frame', context: 'Camera / Studio Live' },
  { keys: 'C', action: 'Switch to Camera view', context: 'Global Desktop' },
  { keys: 'E', action: 'Switch to Desktop Studio Editor', context: 'Global Desktop' },
  { keys: 'G', action: 'Toggle Darkroom Gallery', context: 'Global Desktop' },
  { keys: 'F', action: 'Toggle Favorite on active photo', context: 'Studio / Gallery' },
  { keys: 'B', action: 'Toggle Before / After wipe comparison', context: 'Studio / Review' },
  { keys: '1 – 9', action: 'Quick-select Film / CCD Profile 1–9', context: 'Camera / Studio' },
  { keys: '?', action: 'Show or hide keyboard shortcuts', context: 'Global Desktop' },
  { keys: 'Esc', action: 'Close active drawer or modal', context: 'Global' },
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
      aria-label="Keyboard Shortcuts Cheatsheet"
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#0A0A0A] border border-white/15 text-[#F5F5F0] shadow-2xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
          <div>
            <h3 className="font-mono text-xs font-black tracking-widest uppercase">
              STUDIO KEYBOARD SHORTCUTS
            </h3>
            <p className="font-mono text-[9px] text-gray-400">
              Desktop darkroom &amp; rapid film switching
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="close-shortcut-modal-btn"
            aria-label="Close shortcuts"
            className="w-7 h-7 flex items-center justify-center border border-white/10 font-mono text-xs text-gray-400 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="divide-y divide-white/5">
          {SHORTCUTS.map((item) => (
            <div
              key={item.keys}
              className="py-2 flex items-center justify-between gap-3 font-mono text-[10px]"
            >
              <div>
                <div className="text-gray-200 font-semibold">{item.action}</div>
                <div className="text-[8.5px] text-gray-500 uppercase">{item.context}</div>
              </div>
              <kbd className="px-2 py-0.5 bg-neutral-900 border border-white/15 text-amber-300 font-bold whitespace-nowrap">
                {item.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
