import { type FC } from 'react';

export interface PhotoModePreviewProps {
  modeId: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const PhotoModePreview: FC<PhotoModePreviewProps> = ({
  modeId,
  className = '',
  size = 'md',
}) => {
  const sizeClasses = {
    sm: 'w-7 h-7',
    md: 'w-10 h-10',
    lg: 'w-14 h-14',
  }[size];

  return (
    <div
      data-testid={`photo-mode-preview-${modeId}`}
      className={`relative shrink-0 overflow-hidden bg-black border border-gray-800 flex items-center justify-center select-none ${sizeClasses} ${className}`}
    >
      {/* 1. NONE: Clean raw sensor passthrough */}
      {modeId === 'none' && (
        <div className="w-full h-full flex items-center justify-center bg-gray-950">
          <div className="w-4 h-4 rounded-full border border-dashed border-gray-600 flex items-center justify-center">
            <div className="w-1.5 h-1.5 rounded-full bg-gray-400" />
          </div>
        </div>
      )}

      {/* 2. CRT: Scanline horizontal bars & curved tube effect */}
      {modeId === 'crt' && (
        <div className="w-full h-full relative bg-gray-900 overflow-hidden flex flex-col justify-around py-0.5">
          <div className="absolute inset-0 bg-scanlines opacity-80" />
          <div className="absolute inset-0 rounded-[4px] border border-emerald-500/40" />
          <div className="w-full h-[1px] bg-emerald-400/80" />
          <div className="w-full h-[1px] bg-emerald-400/40" />
          <div className="w-full h-[1px] bg-cyan-400/60" />
          <div className="w-full h-[1px] bg-emerald-400/80" />
        </div>
      )}

      {/* 3. 1-BIT: Bayer ordered dither matrix */}
      {modeId === '1-bit' && (
        <div className="w-full h-full relative bg-black flex flex-wrap p-0.5">
          <div className="w-1/2 h-1/2 bg-white" />
          <div className="w-1/2 h-1/2 bg-black flex items-center justify-center">
            <div className="w-1 h-1 bg-white" />
          </div>
          <div className="w-1/2 h-1/2 bg-black flex items-center justify-center">
            <div className="w-1 h-1 bg-white" />
          </div>
          <div className="w-1/2 h-1/2 bg-white" />
        </div>
      )}

      {/* 4. NIGHT VISION: Green phosphor circle with reticle */}
      {modeId === 'night-vision' && (
        <div className="w-full h-full relative bg-black flex items-center justify-center">
          <div className="w-7 h-7 rounded-full bg-emerald-950 border border-emerald-500 flex items-center justify-center shadow-[0_0_8px_rgba(16,185,129,0.3)]">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          </div>
        </div>
      )}

      {/* 5. RECEIPT: Thermal paper fibrous texture with zigzag bottom */}
      {modeId === 'receipt' && (
        <div className="w-full h-full relative bg-[#e5dfd3] flex flex-col justify-between p-0.5">
          <div className="w-full h-1 bg-black/80" />
          <div className="w-3/4 h-0.5 bg-black/60" />
          <div className="w-1/2 h-0.5 bg-black/60" />
          <div className="w-full h-1 bg-black [clip-path:polygon(0%_100%,25%_0%,50%_100%,75%_0%,100%_100%)]" />
        </div>
      )}

      {/* 6. DEPTH MAP: False-color thermal depth gradient */}
      {modeId === 'depth-map' && (
        <div className="w-full h-full bg-gradient-to-tr from-purple-800 via-rose-500 to-amber-300" />
      )}

      {/* 7. BLOB TRACKING: CV Target bounding box and lock reticle */}
      {modeId === 'blob-tracking' && (
        <div className="w-full h-full relative bg-gray-950 flex items-center justify-center p-1">
          <div className="w-5 h-5 border border-[#E8492A] flex items-center justify-center">
            <div className="w-1 h-1 bg-[#E8492A]" />
          </div>
        </div>
      )}

      {/* 8. DATA MOSH: Codec glitch displacement bands */}
      {modeId === 'datamosh' && (
        <div className="w-full h-full relative bg-black overflow-hidden flex flex-col justify-around">
          <div className="w-full h-1 bg-fuchsia-500 translate-x-1" />
          <div className="w-full h-1 bg-cyan-400 -translate-x-1" />
          <div className="w-full h-1 bg-emerald-400 translate-x-1.5" />
        </div>
      )}
    </div>
  );
};
