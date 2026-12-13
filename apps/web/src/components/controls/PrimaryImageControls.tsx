import { useState, type FC } from 'react';
import { FilterStrip } from './FilterStrip';
import { PaletteStrip } from './PaletteStrip';
import { ToneControlStrip } from './ToneControlStrip';
import type { ToneParameters } from '../../rendering/WebGL2Renderer';

export interface PrimaryImageControlsProps {
  className?: string;
  rendererPush?: (params: Partial<ToneParameters>, durationMs?: number) => void;
}

export type PrimarySection = 'none' | 'look' | 'palette' | 'tone';

export const PrimaryImageControls: FC<PrimaryImageControlsProps> = ({
  className = '',
  rendererPush,
}) => {
  const [activeSection, setActiveSection] = useState<PrimarySection>('look');

  const handleToggleSection = (section: PrimarySection) => {
    setActiveSection((prev) => (prev === section ? 'none' : section));
  };

  return (
    <div
      data-testid="primary-image-controls"
      className={`w-full flex flex-col items-center select-none ${className}`}
    >
      {/* ── ACTIVE CONTROL STRIP ─────────────────────────────────── */}
      <div className="w-full mb-3 min-h-[52px] flex items-center justify-center">
        {activeSection === 'look' && (
          <div data-testid="look-section-container" className="w-full animate-in fade-in duration-150">
            <FilterStrip rendererPush={rendererPush} />
          </div>
        )}

        {activeSection === 'palette' && (
          <div data-testid="palette-section-container" className="w-full animate-in fade-in duration-150">
            <PaletteStrip rendererPush={rendererPush} />
          </div>
        )}

        {activeSection === 'tone' && (
          <div data-testid="tone-section-container" className="w-full animate-in fade-in duration-150">
            <ToneControlStrip rendererPush={rendererPush} />
          </div>
        )}
      </div>

      {/* ── SECTION SWITCHER TABS ────────────────────────────────── */}
      <div
        role="tablist"
        aria-label="Primary Image Controls"
        className="flex items-center gap-1.5 p-1 bg-black/80 border border-gray-800 shadow-sm"
      >
        <button
          type="button"
          role="tab"
          id="tab-look"
          aria-selected={activeSection === 'look'}
          data-testid="tab-look-btn"
          onClick={() => handleToggleSection('look')}
          className={`px-3 py-1 font-mono text-[10px] sm:text-[11px] tracking-hud uppercase transition-all cursor-pointer ${
            activeSection === 'look'
              ? 'bg-[#F5F5F0] text-black font-black'
              : 'text-gray-400 hover:text-white hover:bg-gray-900'
          }`}
        >
          LOOK
        </button>

        <button
          type="button"
          role="tab"
          id="tab-palette"
          aria-selected={activeSection === 'palette'}
          data-testid="tab-palette-btn"
          onClick={() => handleToggleSection('palette')}
          className={`px-3 py-1 font-mono text-[10px] sm:text-[11px] tracking-hud uppercase transition-all cursor-pointer ${
            activeSection === 'palette'
              ? 'bg-[#F5F5F0] text-black font-black'
              : 'text-gray-400 hover:text-white hover:bg-gray-900'
          }`}
        >
          PALETTE
        </button>

        <button
          type="button"
          role="tab"
          id="tab-tone"
          aria-selected={activeSection === 'tone'}
          data-testid="tab-tone-btn"
          onClick={() => handleToggleSection('tone')}
          className={`px-3 py-1 font-mono text-[10px] sm:text-[11px] tracking-hud uppercase transition-all cursor-pointer ${
            activeSection === 'tone'
              ? 'bg-[#F5F5F0] text-black font-black'
              : 'text-gray-400 hover:text-white hover:bg-gray-900'
          }`}
        >
          TONE
        </button>
      </div>
    </div>
  );
};
