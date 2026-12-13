import { type FC } from 'react';
import { ALL_FILM_PROFILES } from '../../digicams/registry';
import { useDigicamStore } from '../../stores/digicamStore';

export interface DigicamPreviewProps {
  id: string;
  className?: string;
  isSelected?: boolean;
}

export const DigicamPreview: FC<DigicamPreviewProps> = ({ id, className = '', isSelected = false }) => {
  const customProfiles = useDigicamStore((state) => state.customProfiles);
  const profile =
    customProfiles.find((p) => p.id === id) ??
    ALL_FILM_PROFILES.find((p) => p.id === id);
  const swatch = !id.startsWith('ccd-') ? profile?.swatch : undefined;

  return (
    <div
      data-testid={`digicam-preview-${id}`}
      className={`relative w-16 h-12 rounded-sm overflow-hidden border transition-all duration-150 shrink-0 select-none ${
        isSelected ? 'border-[#E8492A] ring-1 ring-[#E8492A]/50 shadow-sm' : 'border-neutral-800'
      } ${className}`}
    >
      {id === 'ccd-01' && (
        // COOL CCD: Cool cyan sky, cold balanced tones, sharp highlights
        <div className="w-full h-full relative bg-gradient-to-br from-[#4A7A8C] via-[#688D9E] to-[#2D4552]">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_30%,rgba(176,224,240,0.6)_0%,transparent_60%)]" />
          <div className="absolute bottom-0 inset-x-0 h-4 bg-gradient-to-t from-[#1C2C33] to-transparent" />
          <span className="absolute bottom-0.5 right-1 font-mono text-[6px] text-cyan-200/80 font-bold uppercase tracking-wider">
            COOL·CCD
          </span>
        </div>
      )}

      {id === 'ccd-02' && (
        // DIRECT FLASH: High-intensity central xenon burst, deep crushed edge falloff
        <div className="w-full h-full relative bg-[#0D0B0A]">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(255,250,240,0.95)_0%,rgba(240,210,180,0.4)_25%,rgba(13,11,10,0.95)_70%)]" />
          <div className="absolute inset-0 border border-black/40" />
          <span className="absolute bottom-0.5 right-1 font-mono text-[6px] text-amber-200/90 font-bold uppercase tracking-wider">
            FLASH·X
          </span>
        </div>
      )}

      {id === 'ccd-03' && (
        // POCKET COLOR: Warm consumer color science, golden nostalgic compact look
        <div className="w-full h-full relative bg-gradient-to-br from-[#9E6B47] via-[#B8875D] to-[#5C3A24]">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_60%_40%,rgba(255,210,150,0.5)_0%,transparent_65%)]" />
          <div className="absolute bottom-0 inset-x-0 h-3 bg-gradient-to-t from-[#361E10] to-transparent" />
          <span className="absolute bottom-0.5 right-1 font-mono text-[6px] text-amber-100/80 font-bold uppercase tracking-wider">
            POCKET·C
          </span>
        </div>
      )}

      {id === 'ccd-04' && (
        // LOW LIGHT: Moody deep blue/indigo with simulated noise grain
        <div className="w-full h-full relative bg-gradient-to-b from-[#151928] via-[#1E2337] to-[#0A0D15]">
          <div className="absolute top-1 left-2 w-3 h-3 rounded-full bg-amber-400/40 blur-[2px]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_30%,rgba(255,180,80,0.3)_0%,transparent_40%)]" />
          <span className="absolute bottom-0.5 right-1 font-mono text-[6px] text-indigo-300/80 font-bold uppercase tracking-wider">
            LOW·ISO
          </span>
        </div>
      )}

      {id === 'ccd-05' && (
        // SUNNY COMPACT: Vivid saturated green/amber daylight response
        <div className="w-full h-full relative bg-gradient-to-br from-[#386B4D] via-[#4F8762] to-[#254632]">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,rgba(255,240,160,0.7)_0%,transparent_50%)]" />
          <div className="absolute bottom-0 inset-x-0 h-4 bg-gradient-to-t from-[#142A1D] to-transparent" />
          <span className="absolute bottom-0.5 right-1 font-mono text-[6px] text-emerald-100/90 font-bold uppercase tracking-wider">
            SUNNY
          </span>
        </div>
      )}

      {id === 'ccd-06' && (
        // SNAP JPEG: High contrast, sharp edges, blocky punchy punch
        <div className="w-full h-full relative bg-gradient-to-br from-[#A63D2E] via-[#BA5040] to-[#591B12]">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_40%_40%,rgba(255,230,200,0.45)_0%,transparent_60%)]" />
          <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.06)_1px,transparent_1px)] bg-[size:4px_4px]" />
          <span className="absolute bottom-0.5 right-1 font-mono text-[6px] text-rose-100/90 font-bold uppercase tracking-wider">
            SNAP·JPG
          </span>
        </div>
      )}

      {swatch && (
        // Film stocks describe their chip in data (see src/digicams/filmStocks.ts)
        <div className="w-full h-full relative" style={{ background: swatch.background }}>
          {/* Film edge perforations */}
          <div className="absolute top-0 inset-x-0 h-1 bg-[repeating-linear-gradient(90deg,rgba(0,0,0,0.55)_0_2px,transparent_2px_5px)]" />
          <span
            className="absolute bottom-0.5 right-1 font-mono text-[6px] font-bold uppercase tracking-wider"
            style={{ color: swatch.ink }}
          >
            {swatch.label}
          </span>
        </div>
      )}
    </div>
  );
};
