import { type FC, type KeyboardEvent } from 'react';
import { PhotoModeDefinition } from '../../photoModes';

export interface PhotoModeCardProps {
  mode: PhotoModeDefinition;
  isActive: boolean;
  onSelect: (mode: PhotoModeDefinition) => void;
  onHover?: (mode: PhotoModeDefinition | null) => void;
  onFocus?: (mode: PhotoModeDefinition) => void;
  onBlur?: () => void;
  className?: string;
}

export const PhotoModeCard: FC<PhotoModeCardProps> = ({
  mode,
  isActive,
  onSelect,
  onHover,
  onFocus,
  onBlur,
  className = '',
}) => {
  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(mode);
    }
  };

  // Concise display label (e.g. NONE, CRT, 1-BIT, NIGHT, RECEIPT, DEPTH, BLOB, MOSH)
  const displayLabel = mode.shortLabel || mode.name || mode.label;

  // Lightweight visual motif icon (minimal micro-graphic for representative preview without GPU waste)
  const renderVisualMotif = () => {
    switch (mode.id) {
      case 'none':
        return (
          <span
            className={`w-2.5 h-2.5 rounded-full border border-dashed flex-shrink-0 ${
              isActive ? 'border-gray-950' : 'border-gray-500'
            }`}
          />
        );
      case 'crt':
        return (
          <span
            className={`w-2.5 h-2.5 flex flex-col justify-between p-[1px] border flex-shrink-0 ${
              isActive ? 'border-gray-950 bg-gray-200' : 'border-gray-700 bg-gray-900'
            }`}
          >
            <span className="w-full h-[1px] bg-cyan-400" />
            <span className="w-full h-[1px] bg-magenta-400" />
          </span>
        );
      case '1-bit':
        return (
          <span
            className={`w-2.5 h-2.5 grid grid-cols-2 gap-[1px] p-[1px] border flex-shrink-0 ${
              isActive ? 'border-gray-950 bg-gray-200' : 'border-gray-700 bg-gray-900'
            }`}
          >
            <span className={isActive ? 'bg-black' : 'bg-white'} />
            <span className={isActive ? 'bg-white' : 'bg-black'} />
            <span className={isActive ? 'bg-white' : 'bg-black'} />
            <span className={isActive ? 'bg-black' : 'bg-white'} />
          </span>
        );
      case 'night-vision':
        return (
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 border border-emerald-400/80 flex-shrink-0 shadow-sm" />
        );
      case 'receipt':
        return (
          <span
            className={`w-2.5 h-2.5 flex flex-col justify-between p-[1px] border flex-shrink-0 ${
              isActive ? 'border-gray-950 bg-[#F5F2EB]' : 'border-gray-700 bg-[#E8E4D9]'
            }`}
          >
            <span className="w-full h-[1px] bg-gray-900" />
            <span className="w-2/3 h-[1px] bg-gray-900" />
          </span>
        );
      case 'depth-map':
        return (
          <span className="w-2.5 h-2.5 rounded-[1px] bg-gradient-to-r from-blue-500 via-green-400 to-amber-500 border border-gray-700 flex-shrink-0" />
        );
      case 'blob-tracking':
        return (
          <span
            className={`w-2.5 h-2.5 flex items-center justify-center border flex-shrink-0 ${
              isActive ? 'border-gray-950' : 'border-accent'
            }`}
          >
            <span className={`w-1 h-1 ${isActive ? 'bg-gray-950' : 'bg-accent'}`} />
          </span>
        );
      case 'datamosh':
        return (
          <span className="w-2.5 h-2.5 flex flex-col justify-center space-y-[1px] border border-gray-700 flex-shrink-0">
            <span className="w-full h-[1px] bg-purple-500" />
            <span className="w-full h-[1px] bg-cyan-400" />
          </span>
        );
      default:
        return (
          <span
            className={`w-2.5 h-2.5 border flex-shrink-0 ${
              isActive ? 'border-gray-950' : 'border-gray-700'
            }`}
          />
        );
    }
  };

  return (
    <button
      type="button"
      role="radio"
      aria-checked={isActive}
      tabIndex={isActive ? 0 : -1}
      data-testid={`photo-mode-card-${mode.id}`}
      data-mode-id={mode.id}
      aria-label={`Photo mode: ${mode.name || mode.label}`}
      title={mode.description}
      onClick={() => onSelect(mode)}
      onKeyDown={handleKeyDown}
      onPointerEnter={() => onHover?.(mode)}
      onPointerLeave={() => onHover?.(null)}
      onFocus={() => onFocus?.(mode)}
      onBlur={() => onBlur?.()}
      className={`group relative flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 min-h-[34px] sm:min-h-[36px] select-none border transition-all duration-150 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-gray-300 whitespace-nowrap ${
        isActive
          ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold shadow-sm'
          : 'bg-gray-950/85 text-gray-400 border-gray-800 hover:text-gray-100 hover:border-gray-600 hover:bg-gray-900/90'
      } ${className}`}
    >
      {/* Micro Visual Preview Motif */}
      {renderVisualMotif()}

      {/* Mode Label with Sharp Bracket Treatment for Active State */}
      <span className="hud-label text-[10px] sm:text-[11px] tracking-hud uppercase font-bold flex items-center">
        {isActive && <span className="opacity-40 font-mono text-[9px] mr-0.5" aria-hidden="true">[</span>}
        <span>{displayLabel}</span>
        {isActive && <span className="opacity-40 font-mono text-[9px] ml-0.5" aria-hidden="true">]</span>}
      </span>

      {/* Active Dot / Indicator */}
      {isActive && (
        <span
          data-testid={`photo-mode-active-${mode.id}`}
          className="w-1.5 h-1.5 rounded-full bg-accent inline-block shadow-sm ml-0.5"
          aria-label="Active"
        />
      )}
    </button>
  );
};
