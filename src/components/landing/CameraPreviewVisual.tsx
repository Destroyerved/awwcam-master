import { type FC } from 'react';
import { type CameraDefinition } from '../common/cameraRegistry';

export interface CameraPreviewVisualProps {
  camera: CameraDefinition;
  className?: string;
  isHero?: boolean;
}

export const CameraPreviewVisual: FC<CameraPreviewVisualProps> = ({
  camera,
  className = '',
  isHero = false,
}) => {
  const { id } = camera;

  return (
    <div
      className={`relative w-full h-full overflow-hidden bg-[#0A0A0A] flex items-center justify-center select-none ${className}`}
      data-testid={`camera-visual-${id}`}
    >
      {/* ── BASE SUBJECT: Art-directed architectural silhouette & portrait ── */}
      <div className="absolute inset-0 flex items-center justify-center">
        {/* Architectural arch & subject geometry */}
        <svg
          viewBox="0 0 400 500"
          className="w-full h-full object-cover"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="skyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#d4d4d8" />
              <stop offset="50%" stopColor="#71717a" />
              <stop offset="100%" stopColor="#27272a" />
            </linearGradient>
            <linearGradient id="wallGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#52525b" />
              <stop offset="100%" stopColor="#18181b" />
            </linearGradient>
            <linearGradient id="lightBeam" x1="0%" y1="0%" x2="100%" y2="80%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Background Tone */}
          <rect width="400" height="500" fill="url(#skyGrad)" />

          {/* Sun / Spotlight circle */}
          <circle cx="200" cy="180" r="110" fill="#f4f4f5" opacity="0.6" />

          {/* Architectural Archway */}
          <path
            d="M 50 500 L 50 200 A 150 150 0 0 1 350 200 L 350 500 Z"
            fill="none"
            stroke="#18181b"
            strokeWidth="32"
          />

          {/* Light Shaft */}
          <polygon points="50,200 350,200 400,500 0,500" fill="url(#lightBeam)" />

          {/* Standing Figure Silhouette */}
          <g transform="translate(200, 310)">
            {/* Head */}
            <circle cx="0" cy="-60" r="16" fill="#09090b" />
            {/* Neck / Collar */}
            <path d="M -8 -44 L 8 -44 L 12 -30 L -12 -30 Z" fill="#09090b" />
            {/* Torso / Coat */}
            <path d="M -22 -30 L 22 -30 L 28 60 L -28 60 Z" fill="#09090b" />
            {/* Legs */}
            <rect x="-18" y="60" width="14" height="90" fill="#09090b" />
            <rect x="4" y="60" width="14" height="90" fill="#09090b" />
          </g>

          {/* Horizon & Floor perspective grid */}
          <line x1="0" y1="460" x2="400" y2="460" stroke="#09090b" strokeWidth="2" />
          <line x1="100" y1="460" x2="40" y2="500" stroke="#27272a" strokeWidth="1.5" />
          <line x1="200" y1="460" x2="200" y2="500" stroke="#27272a" strokeWidth="1.5" />
          <line x1="300" y1="460" x2="360" y2="500" stroke="#27272a" strokeWidth="1.5" />
        </svg>
      </div>

      {/* ── CAMERA-SPECIFIC VISUAL TREATMENT ────────────────────────── */}

      {/* 1. CLASSIC: Clean 35mm monochrome, subtle vignette */}
      {id === 'cam-classic' && (
        <div className="absolute inset-0 pointer-events-none mix-blend-multiply bg-radial-vignette opacity-50" />
      )}

      {/* 2. NOIR: High-contrast crushed blacks, heavy grain */}
      {id === 'cam-noir' && (
        <>
          <div className="absolute inset-0 pointer-events-none bg-black/30 backdrop-contrast-[1.6] backdrop-brightness-90" />
          <div className="absolute inset-0 pointer-events-none bg-radial-heavy-vignette" />
          <div className="absolute inset-0 pointer-events-none bg-noise-heavy opacity-25" />
        </>
      )}

      {/* 3. SILVER: Luminous highlights, soft silver glow */}
      {id === 'cam-silver' && (
        <>
          <div className="absolute inset-0 pointer-events-none backdrop-brightness-110 backdrop-contrast-[0.95]" />
          <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-gray-900/40 via-transparent to-white/10" />
        </>
      )}

      {/* 4. SOFT MONO: Low contrast gentle tonal range */}
      {id === 'cam-soft-mono' && (
        <div className="absolute inset-0 pointer-events-none backdrop-contrast-[0.8] backdrop-brightness-105 bg-gray-500/10" />
      )}

      {/* 5. HIGH CONTRAST: Pure stark black & white */}
      {id === 'cam-high-contrast' && (
        <div className="absolute inset-0 pointer-events-none backdrop-contrast-[2.0] backdrop-brightness-[0.9]" />
      )}

      {/* 6. FADED: Lifted blacks, vintage matte feel */}
      {id === 'cam-faded' && (
        <div className="absolute inset-0 pointer-events-none bg-gray-400/20 mix-blend-screen backdrop-contrast-[0.75]" />
      )}

      {/* 7. DEEP BLACK: Crushed deep shadows */}
      {id === 'cam-deep-black' && (
        <div className="absolute inset-0 pointer-events-none backdrop-contrast-[1.4] backdrop-brightness-[0.8] bg-black/25" />
      )}

      {/* 8. CRT: Curved scanlines, barrel distortion, RGB phosphor aberration */}
      {id === 'cam-crt' && (
        <>
          {/* CRT Scanline bars */}
          <div className="absolute inset-0 pointer-events-none bg-scanlines opacity-75" />
          {/* CRT Curved tube shadow vignette */}
          <div className="absolute inset-0 pointer-events-none border-[12px] border-black/80 rounded-[32px] shadow-inner" />
          {/* Chromatic aberration overlay */}
          <div className="absolute inset-0 pointer-events-none mix-blend-screen bg-gradient-to-r from-red-500/20 via-transparent to-cyan-500/20" />
          <div className="absolute bottom-4 left-4 font-mono text-[9px] tracking-widest text-emerald-400/80 uppercase">
            CH: 03 · 60HZ · NTSC
          </div>
        </>
      )}

      {/* 9. 1-BIT: Bayer matrix ordered dither effect */}
      {id === 'cam-1bit' && (
        <>
          <div className="absolute inset-0 pointer-events-none backdrop-contrast-[3.0] backdrop-grayscale" />
          <div className="absolute inset-0 pointer-events-none bg-dither-pattern opacity-85 mix-blend-overlay" />
          <div className="absolute top-4 right-4 font-mono text-[9px] tracking-widest text-white/70">
            BAYER 4X4
          </div>
        </>
      )}

      {/* 10. NIGHT VISION: Green phosphor glow, noise, circular tube mask, telemetry */}
      {id === 'cam-night-vision' && (
        <>
          {/* Green phosphor tint & high contrast */}
          <div className="absolute inset-0 pointer-events-none bg-emerald-950/70 mix-blend-color backdrop-contrast-[1.5]" />
          <div className="absolute inset-0 pointer-events-none bg-emerald-500/25 mix-blend-screen" />
          <div className="absolute inset-0 pointer-events-none bg-noise-heavy opacity-40 mix-blend-overlay" />
          {/* Night vision tube circular aperture */}
          <div className="absolute inset-0 pointer-events-none rounded-full border-[28px] sm:border-[40px] border-[#0A0A0A] shadow-[0_0_80px_rgba(0,0,0,0.9)_inset]" />
          {/* HUD Reticle */}
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="w-24 h-24 border border-emerald-400/40 rounded-full flex items-center justify-center">
              <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />
            </div>
          </div>
          <div className="absolute top-6 left-6 font-mono text-[9px] tracking-hud text-emerald-400 font-bold">
            GAIN: +18dB · P43
          </div>
          <div className="absolute bottom-6 right-6 font-mono text-[9px] tracking-hud text-emerald-400 font-bold">
            BAT: 94% · IR ON
          </div>
        </>
      )}

      {/* 11. RECEIPT: Thermal paper print, zigzag tear edge, dither texture */}
      {id === 'cam-receipt' && (
        <>
          <div className="absolute inset-0 pointer-events-none bg-[#ece8de]/80 mix-blend-color-burn" />
          <div className="absolute inset-0 pointer-events-none backdrop-contrast-[2.5]" />
          <div className="absolute inset-0 pointer-events-none bg-receipt-paper opacity-60" />
          {/* Thermal print header banner */}
          <div className="absolute top-0 inset-x-0 bg-black/90 text-white font-mono text-[8px] py-1 text-center tracking-widest uppercase">
            *** AWWCAM THERMAL PRINT ***
          </div>
          {/* Perforated tear bottom */}
          <div className="absolute bottom-0 inset-x-0 h-3 bg-[#0A0A0A] [clip-path:polygon(0%_100%,5%_0%,10%_100%,15%_0%,20%_100%,25%_0%,30%_100%,35%_0%,40%_100%,45%_0%,50%_100%,55%_0%,60%_100%,65%_0%,70%_100%,75%_0%,80%_100%,85%_0%,90%_100%,95%_0%,100%_100%)]" />
        </>
      )}

      {/* 12. DEPTH MAP: Pseudo-LiDAR infrared / turbo spectrum gradient */}
      {id === 'cam-depth' && (
        <>
          <div className="absolute inset-0 pointer-events-none bg-gradient-to-tr from-purple-900 via-rose-600 to-amber-300 mix-blend-hue" />
          <div className="absolute inset-0 pointer-events-none backdrop-contrast-[1.8]" />
          <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-transparent via-cyan-500/20 to-indigo-900/60 mix-blend-screen" />
          <div className="absolute top-4 left-4 font-mono text-[9px] tracking-hud text-amber-300 uppercase font-bold">
            Z-MAP: TURBO · 0.2M–8.0M
          </div>
        </>
      )}

      {/* 13. BLOB TRACK: Computer vision bounding reticles & target lock */}
      {id === 'cam-blob' && (
        <>
          <div className="absolute inset-0 pointer-events-none bg-black/20" />
          {/* Target Reticles */}
          <div className="absolute top-[32%] left-[42%] w-16 h-28 border border-[#E8492A] pointer-events-none flex flex-col justify-between p-1">
            <div className="flex justify-between items-center text-[7px] font-mono text-[#E8492A] font-bold">
              <span>TARGET #1</span>
              <span>98%</span>
            </div>
            <div className="text-[7px] font-mono text-[#E8492A]">
              X:0.45 Y:0.38
            </div>
          </div>
          {/* Secondary bounding box */}
          <div className="absolute top-[22%] left-[34%] w-32 h-44 border border-cyan-400/60 border-dashed pointer-events-none" />
          <div className="absolute bottom-4 left-4 font-mono text-[9px] tracking-hud text-cyan-400 font-bold uppercase">
            CV LOCK: ACTIVE · 2 TARGETS
          </div>
        </>
      )}

      {/* 14. DATA MOSH: Codec motion glitch & pixel smear streaks */}
      {id === 'cam-datamosh' && (
        <>
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            <div className="absolute top-[30%] inset-x-0 h-10 bg-fuchsia-600/30 mix-blend-difference translate-x-4 skew-x-12" />
            <div className="absolute top-[55%] inset-x-0 h-16 bg-cyan-400/30 mix-blend-color-dodge -translate-x-6 -skew-x-6" />
            <div className="absolute top-[40%] inset-x-0 h-4 bg-emerald-400/40 mix-blend-screen translate-x-10" />
          </div>
          <div className="absolute top-4 right-4 font-mono text-[9px] tracking-widest text-fuchsia-400 font-bold uppercase">
            I-FRAME: DROPPED
          </div>
        </>
      )}

      {/* Subtle Frame Corner Markers */}
      <div className="absolute top-2 left-2 w-2 h-2 border-t border-l border-white/30 pointer-events-none" />
      <div className="absolute top-2 right-2 w-2 h-2 border-t border-r border-white/30 pointer-events-none" />
      <div className="absolute bottom-2 left-2 w-2 h-2 border-b border-l border-white/30 pointer-events-none" />
      <div className="absolute bottom-2 right-2 w-2 h-2 border-b border-r border-white/30 pointer-events-none" />

      {/* Camera Identifier Badge */}
      {isHero && (
        <div className="absolute top-3 left-3 px-2 py-0.5 bg-black/70 border border-white/20 font-mono text-[9px] tracking-widest text-[#F5F5F0] uppercase">
          {camera.category} · {camera.meta}
        </div>
      )}
    </div>
  );
};
