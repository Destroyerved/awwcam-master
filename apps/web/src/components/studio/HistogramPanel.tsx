import { useMemo, useState, type FC } from 'react';
import type { HistogramData } from '../../utils/histogram';

export interface HistogramPanelProps {
  histogram: HistogramData | null;
  showZebraClipping: boolean;
  onToggleZebraClipping: () => void;
  className?: string;
}

type ChannelView = 'rgb' | 'luma';

function buildPath(bins: Uint32Array, maxCount: number, width: number, height: number): string {
  if (maxCount <= 0) return '';
  const stepX = width / 255;
  let d = `M 0 ${height}`;
  for (let i = 0; i < 256; i++) {
    const norm = Math.min(1, bins[i] / maxCount);
    const x = (i * stepX).toFixed(2);
    const y = (height - norm * (height - 4)).toFixed(2);
    d += ` L ${x} ${y}`;
  }
  d += ` L ${width} ${height} Z`;
  return d;
}

export const HistogramPanel: FC<HistogramPanelProps> = ({
  histogram,
  showZebraClipping,
  onToggleZebraClipping,
  className = '',
}) => {
  const [channelView, setChannelView] = useState<ChannelView>('rgb');

  const paths = useMemo(() => {
    if (!histogram) return null;
    const w = 256;
    const h = 76;
    return {
      r: buildPath(histogram.r, histogram.maxBinCount, w, h),
      g: buildPath(histogram.g, histogram.maxBinCount, w, h),
      b: buildPath(histogram.b, histogram.maxBinCount, w, h),
      luma: buildPath(histogram.luma, histogram.maxBinCount, w, h),
    };
  }, [histogram]);

  return (
    <div
      data-testid="histogram-panel"
      className={`p-3 border border-white/10 bg-black/50 space-y-2 ${className}`}
    >
      <div className="flex items-center justify-between">
        <span className="font-mono text-[9px] font-bold tracking-widest uppercase text-gray-300">
          HISTOGRAM
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setChannelView('rgb')}
            data-testid="histogram-mode-rgb"
            className={`px-1.5 py-0.5 font-mono text-[8px] uppercase border cursor-pointer ${
              channelView === 'rgb'
                ? 'bg-white text-black border-white font-bold'
                : 'border-white/10 text-gray-400 hover:text-white'
            }`}
          >
            RGB
          </button>
          <button
            type="button"
            onClick={() => setChannelView('luma')}
            data-testid="histogram-mode-luma"
            className={`px-1.5 py-0.5 font-mono text-[8px] uppercase border cursor-pointer ${
              channelView === 'luma'
                ? 'bg-white text-black border-white font-bold'
                : 'border-white/10 text-gray-400 hover:text-white'
            }`}
          >
            LUMA
          </button>
          <button
            type="button"
            onClick={onToggleZebraClipping}
            data-testid="histogram-zebra-btn"
            aria-pressed={showZebraClipping}
            title="Highlight clipping zebra overlay"
            className={`px-1.5 py-0.5 font-mono text-[8px] uppercase border cursor-pointer ${
              showZebraClipping
                ? 'bg-[#E8492A] text-white border-[#E8492A] font-bold'
                : 'border-white/10 text-gray-400 hover:text-white'
            }`}
          >
            ZEBRA
          </button>
        </div>
      </div>

      <div className="relative w-full h-20 bg-[#050505] border border-white/10 overflow-hidden">
        {paths ? (
          <svg
            viewBox="0 0 256 76"
            preserveAspectRatio="none"
            className="w-full h-full block"
            aria-label="RGB and luminance histogram"
          >
            {/* Quarter tonal grid lines */}
            <line x1="64" y1="0" x2="64" y2="76" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
            <line x1="128" y1="0" x2="128" y2="76" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
            <line x1="192" y1="0" x2="192" y2="76" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />

            {channelView === 'rgb' ? (
              <>
                <path d={paths.r} fill="rgba(239,68,68,0.38)" stroke="rgba(248,113,113,0.8)" strokeWidth="0.7" />
                <path d={paths.g} fill="rgba(34,197,94,0.35)" stroke="rgba(74,222,128,0.8)" strokeWidth="0.7" />
                <path d={paths.b} fill="rgba(59,130,246,0.38)" stroke="rgba(96,165,250,0.8)" strokeWidth="0.7" />
                <path d={paths.luma} fill="none" stroke="rgba(245,245,240,0.55)" strokeWidth="0.8" />
              </>
            ) : (
              <path
                d={paths.luma}
                fill="rgba(245,245,240,0.45)"
                stroke="rgba(255,255,255,0.9)"
                strokeWidth="0.9"
              />
            )}
          </svg>
        ) : (
          <div className="w-full h-full flex items-center justify-center font-mono text-[8.5px] text-gray-600 uppercase">
            AWAITING FRAME SIGNAL
          </div>
        )}
      </div>

      {histogram && (
        <div className="flex items-center justify-between font-mono text-[8.5px] text-gray-400">
          <span>
            SHADOW CLIP:{' '}
            <strong className={histogram.clippedShadowsPct > 5 ? 'text-sky-300' : 'text-gray-300'}>
              {histogram.clippedShadowsPct}%
            </strong>
          </span>
          <span>AVG: {histogram.meanLuma}%</span>
          <span>
            HI CLIP:{' '}
            <strong className={histogram.clippedHighlightsPct > 2 ? 'text-[#E8492A]' : 'text-gray-300'}>
              {histogram.clippedHighlightsPct}%
            </strong>
          </span>
        </div>
      )}
    </div>
  );
};
