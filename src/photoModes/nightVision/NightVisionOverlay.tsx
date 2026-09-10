import { type FC } from 'react';
import { NIGHT_VISION_PHOSPHOR_COLORS } from './constants';
import { NightVisionPhosphorType } from './types';

export interface NightVisionOverlayProps {
  phosphor?: NightVisionPhosphorType;
}

export const NightVisionOverlay: FC<NightVisionOverlayProps> = ({ phosphor = 'green' }) => {
  const rgb = NIGHT_VISION_PHOSPHOR_COLORS[phosphor] ?? [0.45, 1.0, 0.28];
  const colorStr = `rgb(${Math.round(rgb[0] * 255)}, ${Math.round(rgb[1] * 255)}, ${Math.round(rgb[2] * 255)})`;

  return (
    <div
      data-testid="night-vision-hud-overlay"
      className="absolute inset-0 pointer-events-none z-10 flex flex-col justify-between p-4 sm:p-6 select-none"
      style={{ color: colorStr }}
    >
      {/* Top Header Telemetry */}
      <div className="flex items-center justify-between font-mono text-[10px] sm:text-xs tracking-hud uppercase opacity-65">
        <span>NVG · P43 INTENSIFIER</span>
        <span>IR-LUM [AUTO] · 1.0X</span>
      </div>

      {/* Center Subtle Optical Reticle Crosshair */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-35">
        <svg
          width="32"
          height="32"
          viewBox="0 0 32 32"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
          className="overflow-visible"
        >
          <line x1="6" y1="16" x2="12" y2="16" />
          <line x1="20" y1="16" x2="26" y2="16" />
          <line x1="16" y1="6" x2="16" y2="12" />
          <line x1="16" y1="20" x2="16" y2="26" />
        </svg>
      </div>

      {/* Bottom Corner Telemetry Readout */}
      <div className="flex items-end justify-between font-mono text-[10px] sm:text-xs tracking-hud uppercase">
        <div className="space-y-0.5">
          <div className="opacity-55 text-[9px] sm:text-[10px]">
            PWR [▮▮▮▯] 78%
          </div>
          <div className="font-bold drop-shadow-sm">
            GEN 3 · GAIN 87%
          </div>
        </div>
        <div className="opacity-45 text-[9px]">
          TUBE: MCP-1016
        </div>
      </div>
    </div>
  );
};
