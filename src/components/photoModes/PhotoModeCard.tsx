import { type FC, type KeyboardEvent } from 'react';
import { PhotoModeDefinition } from '../../photoModes';

export interface PhotoModeCardProps {
  mode: PhotoModeDefinition;
  isActive: boolean;
  onSelect: (mode: PhotoModeDefinition) => void;
  className?: string;
}

export const PhotoModeCard: FC<PhotoModeCardProps> = ({
  mode,
  isActive,
  onSelect,
  className = '',
}) => {
  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(mode);
    }
  };

  // Render visual motif icon for the mode card
  const renderVisualMotif = () => {
    switch (mode.id) {
      case 'none':
        return (
          <div className="w-full h-8 flex items-center justify-center bg-gray-950 border border-gray-800/80">
            <span className="w-3 h-3 rounded-full border border-gray-600 border-dashed" />
          </div>
        );
      case 'crt':
        return (
          <div className="w-full h-8 flex flex-col justify-between p-1 bg-gray-950 border border-gray-800/80 relative overflow-hidden">
            <div className="w-full h-[1px] bg-cyan-400/40" />
            <div className="w-full h-[1px] bg-magenta-400/40" />
            <div className="w-full h-[1px] bg-green-400/40" />
            <span className="absolute inset-0 bg-gradient-to-b from-transparent via-white/5 to-transparent pointer-events-none" />
          </div>
        );
      case '1-bit':
        return (
          <div className="w-full h-8 grid grid-cols-4 gap-0.5 p-1 bg-gray-950 border border-gray-800/80">
            <div className="bg-white/90" />
            <div className="bg-black" />
            <div className="bg-white/90" />
            <div className="bg-white/90" />
            <div className="bg-black" />
            <div className="bg-white/90" />
            <div className="bg-black" />
            <div className="bg-white/90" />
          </div>
        );
      case 'receipt':
        return (
          <div className="w-full h-8 flex flex-col justify-between p-1 bg-[#F5F2EB] text-gray-900 border border-gray-800/80">
            <div className="border-b border-dashed border-gray-500 w-full" />
            <div className="space-y-0.5">
              <div className="h-[2px] w-3/4 bg-gray-900" />
              <div className="h-[2px] w-1/2 bg-gray-900" />
            </div>
          </div>
        );
      case 'depth-map':
        return (
          <div className="w-full h-8 bg-gradient-to-r from-blue-600 via-green-500 to-red-500 border border-gray-800/80" />
        );
      case 'blob-tracking':
        return (
          <div className="w-full h-8 flex items-center justify-center bg-gray-950 border border-gray-800/80 relative">
            <span className="w-4 h-4 border border-accent relative">
              <span className="absolute -top-1 -left-1 w-1 h-1 bg-accent" />
            </span>
          </div>
        );
      case 'datamosh':
        return (
          <div className="w-full h-8 flex flex-col justify-center space-y-1 p-1 bg-gray-950 border border-gray-800/80">
            <div className="w-full h-1 bg-purple-500/80 -translate-x-1" />
            <div className="w-full h-1 bg-cyan-400/80 translate-x-1" />
          </div>
        );
      case 'night-vision':
        return (
          <div className="w-full h-8 flex items-center justify-center bg-[#051A08] border border-green-800/60 text-green-400 font-mono text-[8px]">
            <span>P43·NVG</span>
          </div>
        );
      default:
        return (
          <div className="w-full h-8 bg-gray-950 border border-gray-800/80" />
        );
    }
  };

  // Short descriptor for the card
  const getShortDescriptor = () => {
    switch (mode.id) {
      case 'none':
        return 'STANDARD';
      case 'crt':
        return 'CATHODE TUBE';
      case '1-bit':
        return 'BINARY DITHER';
      case 'night-vision':
        return 'INTENSIFIER';
      case 'receipt':
        return 'THERMAL PRINT';
      case 'depth-map':
        return 'LIDAR SENSOR';
      case 'blob-tracking':
        return 'TARGET LOCK';
      case 'datamosh':
        return 'CODEC GLITCH';
      default:
        return mode.category.toUpperCase();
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
      onClick={() => onSelect(mode)}
      onKeyDown={handleKeyDown}
      className={`group relative flex flex-col justify-between w-28 sm:w-32 h-24 p-2 select-none border transition-fade-120 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-gray-300 text-left ${
        isActive
          ? 'bg-gray-900/90 border-gray-300 shadow-scrim'
          : 'bg-gray-950/70 border-gray-800/90 hover:border-gray-700 hover:bg-gray-900/40'
      } ${className}`}
    >
      {/* Visual Preview Motif */}
      <div className="w-full">{renderVisualMotif()}</div>

      {/* Label and Short Descriptor */}
      <div className="mt-1 flex flex-col space-y-0.5">
        <div className="flex items-center justify-between">
          <span
            className={`hud-label text-[11px] tracking-hud uppercase font-bold truncate ${
              isActive ? 'text-gray-100' : 'text-gray-300 group-hover:text-gray-100'
            }`}
          >
            {mode.name || mode.label}
          </span>
          {isActive && (
            <span
              data-testid={`photo-mode-active-${mode.id}`}
              className="w-1.5 h-1.5 rounded-full bg-accent inline-block shadow-sm"
              aria-label="Active"
            />
          )}
        </div>
        <span className="text-[9px] font-mono text-gray-400 truncate leading-none">
          {getShortDescriptor()}
        </span>
      </div>
    </button>
  );
};

