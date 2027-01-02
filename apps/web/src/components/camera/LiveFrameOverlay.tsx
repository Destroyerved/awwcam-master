import type { FC } from 'react';
import { getCameraPaper } from '../../frames/cameraPaper';
import { useFrameOfPhoto } from '../../frames/frameOfPhoto';
import { useDigicamStore } from '../../stores/digicamStore';
import { useSettingsStore } from '../../stores/settingsStore';

export interface LiveFrameOverlayProps {
  frameBounds: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  className?: string;
}

export const LiveFrameOverlay: FC<LiveFrameOverlayProps> = ({
  frameBounds,
  className = '',
}) => {
  const settings = useFrameOfPhoto();
  const isPhoto = useSettingsStore((state) => state.captureMode === 'photo');
  const { frameId, borderWidth, borderColor, innerPadding, cornerRadius, caption, showDate, showTime, showCameraLabel, cameraLabel, showMarkings, frameOpacity } = settings;
  const activeDigicam = useDigicamStore((state) => state.activeDigicam);

  const activeLabel = cameraLabel || activeDigicam?.name || 'AWWCAM CCD-03';

  if (frameId === 'none') {
    return null;
  }

  const { left, top, width, height } = frameBounds;
  if (width <= 0 || height <= 0) return null;

  const paper = getCameraPaper(frameId);
  if (paper) {
    // Videos have no paper around them
    if (!isPhoto) return null;
    const side = (share: number) => Math.round(share * Math.min(width, height));
    const { margins } = paper;
    return (
      <div
        data-testid="live-frame-overlay"
        data-frame-id={frameId}
        aria-hidden="true"
        className={`pointer-events-none absolute z-14 select-none border-solid transition-all duration-200 ${className}`}
        style={{
          left: left - side(margins.left),
          top: top - side(margins.top),
          width: width + side(margins.left) + side(margins.right),
          height: height + side(margins.top) + side(margins.bottom),
          borderWidth: [margins.top, margins.right, margins.bottom, margins.left].map((share) => `${side(share)}px`).join(' '),
          borderImage: `linear-gradient(${paper.paperTop}, ${paper.paperBottom}) 1`,
          clipPath: 'inset(0 round 6px)',
        }}
      />
    );
  }

  // Formatted date string for digicam stamp
  const now = new Date();
  const dateStr = `'${String(now.getFullYear()).slice(-2)} ${String(now.getMonth() + 1).padStart(2, '0')} ${String(now.getDate()).padStart(2, '0')}`;
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const digicamStampText = showTime ? `${dateStr} ${timeStr}` : dateStr;

  return (
    <div
      data-testid="live-frame-overlay"
      data-frame-id={frameId}
      className={`absolute inset-0 pointer-events-none select-none z-14 overflow-hidden transition-all duration-200 ${className}`}
      style={{ opacity: frameOpacity }}
      aria-hidden="true"
    >
      {/* ── 01. CLEAN BORDER ── */}
      {frameId === 'clean_border' && (
        <div
          className="absolute transition-all duration-200"
          style={{
            left: `${left}px`,
            top: `${top}px`,
            width: `${width}px`,
            height: `${height}px`,
            border: `${Math.max(2, Math.round(width * (borderWidth / 200)))}px solid ${borderColor}`,
            padding: `${Math.max(0, Math.round(width * (innerPadding / 200)))}px`,
            borderRadius: cornerRadius > 0 ? `${cornerRadius}px` : undefined,
            boxSizing: 'border-box',
          }}
        />
      )}

      {/* ── 02. INSTANT PRINT (POLAROID STYLE) ── */}
      {frameId === 'instant_print' && (
        <div
          className="absolute flex flex-col justify-end transition-all duration-200 shadow-2xl"
          style={{
            left: `${left}px`,
            top: `${top}px`,
            width: `${width}px`,
            height: `${height}px`,
            borderLeft: `${Math.max(6, Math.round(width * 0.04))}px solid ${borderColor}`,
            borderRight: `${Math.max(6, Math.round(width * 0.04))}px solid ${borderColor}`,
            borderTop: `${Math.max(6, Math.round(height * 0.04))}px solid ${borderColor}`,
            borderBottom: `${Math.max(28, Math.round(height * 0.16))}px solid ${borderColor}`,
            boxSizing: 'border-box',
          }}
        >
          {/* Chin Label / Caption */}
          <div
            className="absolute bottom-1 left-0 right-0 flex flex-col items-center justify-center font-mono text-[9px] sm:text-[11px] text-gray-800"
            style={{ marginBottom: `-${Math.max(24, Math.round(height * 0.14))}px` }}
          >
            {caption && <span className="font-serif italic tracking-wide">{caption}</span>}
            {showDate && !caption && <span className="tracking-widest opacity-75">{dateStr}</span>}
          </div>
        </div>
      )}

      {/* ── 03. DIGICAM DATE STAMP ── */}
      {frameId === 'digicam_date' && (
        <div
          className="absolute transition-all duration-200"
          style={{
            left: `${left}px`,
            top: `${top}px`,
            width: `${width}px`,
            height: `${height}px`,
          }}
        >
          {/* Top-Left Camera Model Label */}
          {showCameraLabel && (
            <div className="absolute top-3 left-3 px-2 py-0.5 bg-black/50 backdrop-blur-sm rounded font-mono text-[10px] sm:text-xs font-bold text-amber-300 tracking-wider shadow-sm border border-amber-500/20">
              {activeLabel.toUpperCase()}
            </div>
          )}

          {/* Bottom-Right Retro Amber LCD Date/Time Stamp */}
          {showDate && (
            <div
              data-testid="digicam-date-stamp-live"
              className="absolute bottom-3 right-3 font-mono text-xs sm:text-sm md:text-base font-bold text-[#FF8500] tracking-wider"
              style={{
                textShadow: '0 0 6px rgba(255, 133, 0, 0.9), 0 0 2px #000',
              }}
            >
              {digicamStampText}
            </div>
          )}
        </div>
      )}

      {/* ── 04. 35MM NEGATIVE FILM REBATE ── */}
      {frameId === 'negative_35mm' && (
        <div
          className="absolute transition-all duration-200"
          style={{
            left: `${left}px`,
            top: `${top}px`,
            width: `${width}px`,
            height: `${height}px`,
          }}
        >
          {/* Top Perforated Rail */}
          <div
            className="absolute top-0 left-0 right-0 bg-black/90 border-b border-neutral-800 flex items-center justify-between px-2 overflow-hidden"
            style={{ height: `${Math.max(16, Math.round(height * 0.08))}px` }}
          >
            {showMarkings && (
              <span className="font-mono text-[8px] sm:text-[9px] font-bold text-[#D4A017] tracking-widest truncate">
                {activeLabel.toUpperCase()} · 400 SAFETY FILM
              </span>
            )}
            <div className="flex gap-2">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="w-2.5 h-1.5 bg-neutral-900 border border-neutral-700 rounded-xs" />
              ))}
            </div>
          </div>

          {/* Bottom Perforated Rail */}
          <div
            className="absolute bottom-0 left-0 right-0 bg-black/90 border-t border-neutral-800 flex items-center justify-between px-2 overflow-hidden"
            style={{ height: `${Math.max(16, Math.round(height * 0.08))}px` }}
          >
            <div className="flex gap-2">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="w-2.5 h-1.5 bg-neutral-900 border border-neutral-700 rounded-xs" />
              ))}
            </div>
            {showMarkings && (
              <span className="font-mono text-[8px] sm:text-[9px] font-bold text-[#D4A017] tracking-widest">
                ▶ 24A · 25
              </span>
            )}
          </div>
        </div>
      )}

      {/* ── 05. 120 MEDIUM FORMAT REBATE ── */}
      {frameId === 'medium_format_120' && (
        <div
          className="absolute border border-neutral-800 transition-all duration-200"
          style={{
            left: `${left}px`,
            top: `${top}px`,
            width: `${width}px`,
            height: `${height}px`,
            boxShadow: 'inset 0 0 0 12px rgba(13, 13, 13, 0.95)',
          }}
        >
          {showMarkings && (
            <div className="absolute top-1 left-0 right-0 text-center font-mono text-[8px] text-neutral-400 font-bold tracking-widest">
              AWWCAM 120 FORMAT · 6x6
            </div>
          )}
          {showMarkings && (
            <div className="absolute bottom-1 left-0 right-0 text-center font-mono text-[8px] text-neutral-400 font-bold tracking-widest">
              ▲ 12 ▲
            </div>
          )}
        </div>
      )}

      {/* ── 06. CINEMA MATTE ── */}
      {frameId === 'cinema_matte' && (
        <div
          className="absolute transition-all duration-200"
          style={{
            left: `${left}px`,
            top: `${top}px`,
            width: `${width}px`,
            height: `${height}px`,
            boxShadow: 'inset 0 0 0 2px rgba(255, 255, 255, 0.4)',
          }}
        >
          <div className="absolute top-2 left-2 font-mono text-[8px] font-bold text-white/60 tracking-wider">
            CINEMA MATTE
          </div>
          <div className="absolute bottom-2 right-2 font-mono text-[8px] font-bold text-white/60 tracking-wider">
            2.39:1 SCOPE
          </div>
        </div>
      )}

      {/* ── 07. GALLERY PRINT ── */}
      {frameId === 'gallery_print' && (
        <div
          className="absolute transition-all duration-200"
          style={{
            left: `${left}px`,
            top: `${top}px`,
            width: `${width}px`,
            height: `${height}px`,
            boxShadow: 'inset 0 0 0 16px #FAFAF8, inset 0 0 0 17px #E5E5E0',
          }}
        >
          {caption && (
            <div className="absolute bottom-1 left-0 right-0 text-center font-serif text-[9px] text-neutral-800 italic tracking-wider">
              {caption}
            </div>
          )}
        </div>
      )}

      {/* ── 08. CONTACT SHEET ── */}
      {frameId === 'contact_sheet' && (
        <div
          className="absolute transition-all duration-200"
          style={{
            left: `${left}px`,
            top: `${top}px`,
            width: `${width}px`,
            height: `${height}px`,
            border: '2px solid rgba(255, 255, 255, 0.25)',
          }}
        >
          {/* Red Grease Pencil Crop Marking */}
          <div className="absolute -top-1 -left-1 w-4 h-4 border-t-2 border-l-2 border-red-500" />
          <div className="absolute -bottom-1 -right-1 w-4 h-4 border-b-2 border-r-2 border-red-500" />
          <div className="absolute top-1 left-2 font-mono text-[8px] font-bold text-red-400">
            FRAME #18 [PROOF]
          </div>
        </div>
      )}

      {/* ── 09. VIEWFINDER CORNERS ── */}
      {frameId === 'viewfinder_corners' && (
        <div
          className="absolute transition-all duration-200"
          style={{
            left: `${left}px`,
            top: `${top}px`,
            width: `${width}px`,
            height: `${height}px`,
          }}
        >
          <div className="absolute top-2 left-2 w-5 h-5 border-t-2 border-l-2 border-amber-400" />
          <div className="absolute top-2 right-2 w-5 h-5 border-t-2 border-r-2 border-amber-400" />
          <div className="absolute bottom-2 left-2 w-5 h-5 border-b-2 border-l-2 border-amber-400" />
          <div className="absolute bottom-2 right-2 w-5 h-5 border-b-2 border-r-2 border-amber-400" />
          {/* Center reticle */}
          <div className="absolute inset-0 flex items-center justify-center opacity-40">
            <div className="w-4 h-[1px] bg-amber-400" />
            <div className="h-4 w-[1px] bg-amber-400 absolute" />
          </div>
        </div>
      )}

      {/* ── 10. MINIMAL WHITE ── */}
      {frameId === 'minimal_white' && (
        <div
          className="absolute transition-all duration-200"
          style={{
            left: `${left}px`,
            top: `${top}px`,
            width: `${width}px`,
            height: `${height}px`,
            border: `${Math.max(2, Math.round(width * ((borderWidth || 3) / 100)))}px solid #FFFFFF`,
            boxSizing: 'border-box',
          }}
        />
      )}

      {/* ── 11. MINIMAL BLACK ── */}
      {frameId === 'minimal_black' && (
        <div
          className="absolute transition-all duration-200"
          style={{
            left: `${left}px`,
            top: `${top}px`,
            width: `${width}px`,
            height: `${height}px`,
            border: `${Math.max(2, Math.round(width * ((borderWidth || 3) / 100)))}px solid #0A0A0A`,
            boxSizing: 'border-box',
          }}
        />
      )}
    </div>
  );
};
