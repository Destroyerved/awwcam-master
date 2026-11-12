import {
  useState,
  useRef,
  useEffect,
  useCallback,
  type FC,
  type PointerEvent as ReactPointerEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ChangeEvent,
} from 'react';
import {
  hexToHsv,
  hsvToHex,
  hsvToRgbNormalized,
  rgbNormalizedToHex,
  rgbNormalizedToHsv,
  normalizeHex,
  generateHueTonalPalette,
} from '../../filters/colorTreatment/colorTreatmentMath';
import {
  hexToRgbNormalized,
  rgbNormalizedToHsl,
  hslToRgbNormalized,
} from '../../filters/tints';
import { parseAnyColor } from '../../filters/colorTreatment/paletteGenerator';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';

export interface ColorChooserProps {
  /** Active / initial color as HEX (e.g. '#829CB8') */
  color?: string;
  /** Synonym for color (for backwards compatibility) */
  initialColor?: string;
  /** Callback fired immediately on any color adjustment */
  onChange?: (hex: string, rgbNormalized: [number, number, number]) => void;
  /** Callback fired when the selection is confirmed */
  onConfirm?: (hex: string, rgbNormalized: [number, number, number]) => void;
  /** Callback fired when cancelled or dismissed */
  onCancel?: () => void;
  /** Synonym for onCancel (modal dismissal) */
  onClose?: () => void;
  /** Controls modal / sheet dialog visibility. Defaults to true */
  isOpen?: boolean;
  /** If true, renders as an inline panel rather than a modal / bottom sheet dialog */
  inline?: boolean;
  /** Panel / dialog title */
  title?: string;
  /** Whether to show browser EyeDropper button when supported (default: true) */
  showEyeDropper?: boolean;
  /** Whether to show HSL inputs (default: true) */
  showHsl?: boolean;
  /** Whether to show recent colors collection (default: true) */
  showRecentColors?: boolean;
  /** Whether to show hue-derived tonal variations field (default: true) */
  showHuePalette?: boolean;
  /** Custom wrapper CSS class */
  className?: string;
}

const STORAGE_KEY_RECENT_COLORS = 'awwcam_recent_colors';

export const ColorChooser: FC<ColorChooserProps> = ({
  color,
  initialColor,
  onChange,
  onConfirm,
  onCancel,
  onClose,
  isOpen = true,
  inline = false,
  title = 'CHOOSE COLOR',
  showEyeDropper = true,
  showHsl = true,
  showRecentColors = true,
  showHuePalette = true,
  className = '',
}) => {
  const storeSavedSwatches = useColorTreatmentStore((s) => s.savedSwatches);
  const storeSaveSwatch = useColorTreatmentStore((s) => s.saveSwatch);
  const storeAddRecentColor = useColorTreatmentStore((s) => s.addRecentColor);
  const storeRemoveRecentColor = useColorTreatmentStore((s) => s.removeRecentColor);
  const favoriteColors = useColorTreatmentStore((s) => s.favoriteColors);
  const toggleFavoriteColor = useColorTreatmentStore((s) => s.toggleFavoriteColor);
  const removeFavoriteColor = useColorTreatmentStore((s) => s.removeFavoriteColor);

  // Normalize initial color (fallback to classic Awwcam slate #829CB8)
  const baseInitialHex = normalizeHex(color || initialColor || '') || '#829CB8';

  const [hue, setHue] = useState<number>(0); // 0..360
  const [saturation, setSaturation] = useState<number>(1); // 0..1
  const [value, setValue] = useState<number>(1); // 0..1
  const [hexInput, setHexInput] = useState<string>(baseInitialHex);
  const [recentColors, setRecentColors] = useState<string[]>(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        const stored = localStorage.getItem(STORAGE_KEY_RECENT_COLORS);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            return parsed.map((c) => normalizeHex(c) || c).filter(Boolean);
          }
        }
      }
    } catch {
      // LocalStorage access failure fallback
    }
    return [];
  });

  const svPlaneRef = useRef<HTMLDivElement>(null);
  const hueSliderRef = useRef<HTMLDivElement>(null);
  const brightnessSliderRef = useRef<HTMLDivElement>(null);
  const isDraggingSvRef = useRef<boolean>(false);
  const isDraggingHueRef = useRef<boolean>(false);
  const isDraggingBrightnessRef = useRef<boolean>(false);

  // Synchronize internal state whenever initial color or isOpen changes
  useEffect(() => {
    if (isOpen) {
      const normalized = normalizeHex(color || initialColor || '') || '#829CB8';
      const hsv = hexToHsv(normalized);
      setHue(hsv.hue);
      setSaturation(hsv.saturation);
      setValue(hsv.value);
      setHexInput(normalized);
    }
  }, [isOpen, color, initialColor]);

  // Derived current color representations
  const currentHex = hsvToHex(hue, saturation, value);
  const currentRgbNormalized = hsvToRgbNormalized(hue, saturation, value);
  const currentRgb = {
    r: Math.round(currentRgbNormalized[0] * 255),
    g: Math.round(currentRgbNormalized[1] * 255),
    b: Math.round(currentRgbNormalized[2] * 255),
  };
  const currentHsl = rgbNormalizedToHsl(currentRgbNormalized);
  const pureHueHex = hsvToHex(hue, 1, 1);
  const dynamicHueSwatches = showHuePalette ? generateHueTonalPalette(hue) : [];

  // Browser EyeDropper API capability check
  const isEyeDropperAvailable =
    showEyeDropper && typeof window !== 'undefined' && 'EyeDropper' in window;

  // ── Color Commit Helper ──────────────────────────────────────────────────
  const commitColor = useCallback(
    (h: number, s: number, v: number) => {
      const hex = hsvToHex(h, s, v);
      const rgbNorm = hsvToRgbNormalized(h, s, v);
      setHexInput(hex);
      onChange?.(hex, rgbNorm);
    },
    [onChange]
  );

  // Directly sets an arbitrary hex color safely
  const handleSelectHexColor = useCallback(
    (rawHex: string) => {
      const norm = normalizeHex(rawHex);
      if (!norm) return;
      const hsv = hexToHsv(norm);
      setHue(hsv.hue);
      setSaturation(hsv.saturation);
      setValue(hsv.value);
      setHexInput(norm);
      const rgbNorm = hsvToRgbNormalized(hsv.hue, hsv.saturation, hsv.value);
      onChange?.(norm, rgbNorm);
    },
    [onChange]
  );

  // ── Recent Colors Persistence ───────────────────────────────────────────
  const saveToRecents = useCallback(
    (hex: string) => {
      const norm = normalizeHex(hex);
      if (!norm) return;
      setRecentColors((prev) => {
        const filtered = prev.filter((c) => c.toUpperCase() !== norm.toUpperCase());
        const updated = [norm, ...filtered].slice(0, 10);
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(STORAGE_KEY_RECENT_COLORS, JSON.stringify(updated));
          }
        } catch {
          // Ignore write failures in private/sandboxed windows
        }
        return updated;
      });
      storeAddRecentColor?.(norm);
    },
    [storeAddRecentColor]
  );

  // ── SV Plane Pointer Events ──────────────────────────────────────────────
  const handleSvPointerMove = useCallback(
    (clientX: number, clientY: number) => {
      if (!svPlaneRef.current) return;
      const rect = svPlaneRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, clientX - rect.x));
      const y = Math.max(0, Math.min(rect.height, clientY - rect.y));

      const s = Math.min(1.0, Math.max(0.0, x / rect.width));
      const v = Math.min(1.0, Math.max(0.0, 1.0 - y / rect.height));

      setSaturation(s);
      setValue(v);
      commitColor(hue, s, v);
    },
    [hue, commitColor]
  );

  const onSvPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    isDraggingSvRef.current = true;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    handleSvPointerMove(e.clientX, e.clientY);
  };

  const onSvPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isDraggingSvRef.current) {
      handleSvPointerMove(e.clientX, e.clientY);
    }
  };

  const onSvPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    isDraggingSvRef.current = false;
    try {
      (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignored
    }
  };

  // Keyboard navigation on SV plane (Arrow keys)
  const onSvKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    let nextS = saturation;
    let nextV = value;
    let handled = false;

    if (e.key === 'ArrowLeft') {
      nextS = Math.max(0.0, saturation - step);
      handled = true;
    } else if (e.key === 'ArrowRight') {
      nextS = Math.min(1.0, saturation + step);
      handled = true;
    } else if (e.key === 'ArrowUp') {
      nextV = Math.min(1.0, value + step);
      handled = true;
    } else if (e.key === 'ArrowDown') {
      nextV = Math.max(0.0, value - step);
      handled = true;
    }

    if (handled) {
      e.preventDefault();
      setSaturation(nextS);
      setValue(nextV);
      commitColor(hue, nextS, nextV);
    }
  };

  // ── Hue Spectrum Pointer & Keyboard Events ──────────────────────────────
  const handleHuePointerMove = useCallback(
    (clientX: number) => {
      if (!hueSliderRef.current) return;
      const rect = hueSliderRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, clientX - rect.x));
      const h = Math.round(Math.min(360, Math.max(0, (x / rect.width) * 360))) % 360;

      setHue(h);
      commitColor(h, saturation, value);
    },
    [saturation, value, commitColor]
  );

  const onHuePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    isDraggingHueRef.current = true;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    handleHuePointerMove(e.clientX);
  };

  const onHuePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isDraggingHueRef.current) {
      handleHuePointerMove(e.clientX);
    }
  };

  const onHuePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    isDraggingHueRef.current = false;
    try {
      (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignored
    }
  };

  const onHueKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 1;
    let handled = false;
    let nextH = hue;

    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      nextH = (hue - step + 360) % 360;
      handled = true;
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      nextH = (hue + step) % 360;
      handled = true;
    }

    if (handled) {
      e.preventDefault();
      setHue(nextH);
      commitColor(nextH, saturation, value);
    }
  };

  // ── Brightness / Lightness Pointer & Keyboard Events (Requirement 6) ────
  const handleBrightnessPointerMove = useCallback(
    (clientX: number) => {
      if (!brightnessSliderRef.current) return;
      const rect = brightnessSliderRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, clientX - rect.x));
      const v = Math.min(1.0, Math.max(0.0, x / rect.width));

      setValue(v);
      commitColor(hue, saturation, v);
    },
    [hue, saturation, commitColor]
  );

  const onBrightnessPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    isDraggingBrightnessRef.current = true;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    handleBrightnessPointerMove(e.clientX);
  };

  const onBrightnessPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isDraggingBrightnessRef.current) {
      handleBrightnessPointerMove(e.clientX);
    }
  };

  const onBrightnessPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    isDraggingBrightnessRef.current = false;
    try {
      (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignored
    }
  };

  const onBrightnessKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 0.1 : 0.02;
    let handled = false;
    let nextV = value;

    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      nextV = Math.max(0.0, value - step);
      handled = true;
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      nextV = Math.min(1.0, value + step);
      handled = true;
    }

    if (handled) {
      e.preventDefault();
      setValue(nextV);
      commitColor(hue, saturation, nextV);
    }
  };

  const handleRemoveRecentColor = (hexToRemove: string) => {
    const norm = normalizeHex(hexToRemove) || hexToRemove;
    setRecentColors((prev) => {
      const updated = prev.filter((c) => c.toUpperCase() !== norm.toUpperCase());
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(STORAGE_KEY_RECENT_COLORS, JSON.stringify(updated));
        }
      } catch {
        // Ignored
      }
      return updated;
    });
    storeRemoveRecentColor?.(norm);
  };

  // ── Manual Input Handlers ───────────────────────────────────────────────
  const handleHexInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.trim();
    setHexInput(raw);

    // Validate and update when valid hex or color string formed
    const parsed = parseAnyColor(raw);
    if (parsed) {
      const hsv = hexToHsv(parsed.hex);
      setHue(hsv.hue);
      setSaturation(hsv.saturation);
      setValue(hsv.value);
      onChange?.(parsed.hex, parsed.rgbNormalized);
    }
  };

  const handleRgbChange = (channel: 'r' | 'g' | 'b', valStr: string) => {
    const parsed = parseInt(valStr, 10);
    const clamped = isNaN(parsed) ? 0 : Math.min(255, Math.max(0, parsed));

    const newR = channel === 'r' ? clamped : currentRgb.r;
    const newG = channel === 'g' ? clamped : currentRgb.g;
    const newB = channel === 'b' ? clamped : currentRgb.b;

    const rgbNorm: [number, number, number] = [newR / 255, newG / 255, newB / 255];
    const hsv = rgbNormalizedToHsv(rgbNorm);
    const hex = rgbNormalizedToHex(rgbNorm);

    setHue(hsv.hue);
    setSaturation(hsv.saturation);
    setValue(hsv.value);
    setHexInput(hex);
    onChange?.(hex, rgbNorm);
  };

  const handleHslChange = (channel: 'h' | 's' | 'l', valStr: string) => {
    const parsed = parseInt(valStr, 10);
    const maxVal = channel === 'h' ? 360 : 100;
    const clamped = isNaN(parsed) ? 0 : Math.min(maxVal, Math.max(0, parsed));

    const newH = channel === 'h' ? clamped % 360 : currentHsl.hue;
    const newS = channel === 's' ? clamped : currentHsl.saturation;
    const newL = channel === 'l' ? clamped : currentHsl.lightness;

    const rgbNorm = hslToRgbNormalized(newH, newS, newL);
    const hsv = rgbNormalizedToHsv(rgbNorm);
    const hex = rgbNormalizedToHex(rgbNorm);

    setHue(hsv.hue);
    setSaturation(hsv.saturation);
    setValue(hsv.value);
    setHexInput(hex);
    onChange?.(hex, rgbNorm);
  };

  // ── EyeDropper API Invocation ───────────────────────────────────────────
  const handleOpenEyeDropper = async () => {
    if (!isEyeDropperAvailable) return;
    try {
      const eyeDropper = new (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper();
      const result = await eyeDropper.open();
      if (result?.sRGBHex) {
        handleSelectHexColor(result.sRGBHex);
      }
    } catch {
      // User cancelled picker, do nothing
    }
  };

  // ── Confirm & Cancel Actions ─────────────────────────────────────────────
  const handleConfirm = useCallback(() => {
    saveToRecents(currentHex);
    if (onConfirm) {
      onConfirm(currentHex, currentRgbNormalized);
    } else {
      onClose?.();
    }
  }, [saveToRecents, currentHex, currentRgbNormalized, onConfirm, onClose]);

  const handleCancel = useCallback(() => {
    // Revert to initial color
    const norm = normalizeHex(baseInitialHex) || '#829CB8';
    const rgbNorm = hexToRgbNormalized(norm);
    onChange?.(norm, rgbNorm);
    if (onCancel) {
      onCancel();
    } else {
      onClose?.();
    }
  }, [baseInitialHex, onChange, onCancel, onClose]);

  // Keyboard Escape / Enter listener
  useEffect(() => {
    if (!isOpen || inline) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        handleCancel();
      } else if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'TEXTAREA') {
        e.stopPropagation();
        handleConfirm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, inline, handleCancel, handleConfirm]);

  if (!isOpen) return null;

  // ── Core Chooser Panel Body ──────────────────────────────────────────────
  const pickerContent = (
    <div
      data-testid="color-chooser"
      className={`w-full bg-[#0A0A0A] border border-white/15 rounded-md p-3.5 flex flex-col gap-3 shadow-2xl text-[#F5F5F0] font-mono text-xs select-none ${className}`}
    >
      {/* ── HEADER ── */}
      <div className="flex items-center justify-between border-b border-white/10 pb-2">
        <span className="font-bold tracking-widest uppercase text-[11px] text-white">
          {title}
        </span>
        {!inline && (
          <button
            type="button"
            data-testid="color-chooser-close-btn"
            onClick={handleCancel}
            aria-label="Close color chooser"
            className="w-6 h-6 flex items-center justify-center rounded text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            ✕
          </button>
        )}
      </div>

      {/* ── 1. LARGE SATURATION / VALUE 2D PLANE ── */}
      <div
        ref={svPlaneRef}
        tabIndex={0}
        role="slider"
        aria-label="Saturation and Value plane"
        aria-valuetext={`Saturation ${Math.round(saturation * 100)}%, Brightness ${Math.round(value * 100)}%`}
        aria-valuenow={Math.round(saturation * 100)}
        data-testid="color-chooser-sv-plane"
        onPointerDown={onSvPointerDown}
        onPointerMove={onSvPointerMove}
        onPointerUp={onSvPointerUp}
        onKeyDown={onSvKeyDown}
        className="w-full aspect-square sm:aspect-4/3 max-h-48 rounded-sm border border-white/20 relative cursor-crosshair touch-none overflow-hidden shrink-0 focus-visible:ring-2 focus-visible:ring-[#E8492A] focus-visible:outline-none"
        style={{
          backgroundColor: pureHueHex,
          backgroundImage: `
            linear-gradient(to right, #FFFFFF, transparent),
            linear-gradient(to bottom, transparent, #000000)
          `,
        }}
      >
        {/* Reticle Target */}
        <div
          data-testid="color-chooser-sv-reticle"
          className="w-4 h-4 rounded-full border-2 border-white shadow-[0_0_2px_rgba(0,0,0,0.8)] pointer-events-none -translate-x-1/2 -translate-y-1/2 absolute"
          style={{
            left: `${Math.round(saturation * 100)}%`,
            top: `${Math.round((1.0 - value) * 100)}%`,
            backgroundColor: currentHex,
          }}
        />
      </div>

      {/* ── 2. HORIZONTAL HUE SPECTRUM ── */}
      <div className="space-y-1">
        <div className="flex justify-between text-[9px] text-neutral-400 uppercase tracking-wider">
          <span>HUE SPECTRUM</span>
          <span className="tabular-nums font-bold text-white">{Math.round(hue)}°</span>
        </div>
        <div
          ref={hueSliderRef}
          tabIndex={0}
          role="slider"
          aria-label="Hue Spectrum"
          aria-valuenow={Math.round(hue)}
          aria-valuemin={0}
          aria-valuemax={360}
          data-testid="color-chooser-hue-slider"
          onPointerDown={onHuePointerDown}
          onPointerMove={onHuePointerMove}
          onPointerUp={onHuePointerUp}
          onKeyDown={onHueKeyDown}
          className="w-full h-4 rounded-sm border border-white/20 relative cursor-pointer touch-none shrink-0 focus-visible:ring-2 focus-visible:ring-[#E8492A] focus-visible:outline-none"
          style={{
            background:
              'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
          }}
        >
          {/* Hue Draggable Thumb */}
          <div
            data-testid="color-chooser-hue-thumb"
            className="w-2.5 h-5 -top-0.5 rounded-xs bg-white border border-black/60 shadow -translate-x-1/2 absolute pointer-events-none"
            style={{
              left: `${Math.round((hue / 360) * 100)}%`,
            }}
          />
        </div>
      </div>

      {/* ── BRIGHTNESS CONTROL (Requirement 6) ── */}
      <div className="space-y-1">
        <div className="flex justify-between text-[9px] text-neutral-400 uppercase tracking-wider">
          <span>BRIGHTNESS</span>
          <span className="tabular-nums font-bold text-white">{Math.round(value * 100)}%</span>
        </div>
        <div
          ref={brightnessSliderRef}
          tabIndex={0}
          role="slider"
          aria-label="Brightness Control"
          aria-valuenow={Math.round(value * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          data-testid="color-chooser-brightness-slider"
          onPointerDown={onBrightnessPointerDown}
          onPointerMove={onBrightnessPointerMove}
          onPointerUp={onBrightnessPointerUp}
          onKeyDown={onBrightnessKeyDown}
          className="w-full h-4 rounded-sm border border-white/20 relative cursor-pointer touch-none shrink-0 focus-visible:ring-2 focus-visible:ring-[#E8492A] focus-visible:outline-none"
          style={{
            background: `linear-gradient(to right, #000000, ${hsvToHex(hue, saturation, 1.0)})`,
          }}
        >
          {/* Brightness Draggable Thumb */}
          <div
            data-testid="color-chooser-brightness-thumb"
            className="w-2.5 h-5 -top-0.5 rounded-xs bg-white border border-black/60 shadow -translate-x-1/2 absolute pointer-events-none"
            style={{
              left: `${Math.round(value * 100)}%`,
            }}
          />
        </div>
      </div>

      {/* ── 3. PREVIEW & HEX INPUT ROW ── */}
      <div className="flex items-center gap-2 pt-1 border-t border-white/10">
        {/* Preview: Split Initial vs Current Swatch */}
        <div className="flex items-center rounded-sm overflow-hidden border border-white/20 shrink-0 shadow-inner">
          <button
            type="button"
            data-testid="color-chooser-initial-swatch"
            aria-label={`Revert to initial color: ${baseInitialHex}`}
            title="Click to revert to initial color"
            onClick={() => handleSelectHexColor(baseInitialHex)}
            className="w-6 h-9 cursor-pointer hover:opacity-80 transition-opacity relative group"
            style={{ backgroundColor: baseInitialHex }}
          >
            <span className="sr-only">Revert</span>
          </button>
          <div
            data-testid="color-chooser-preview-swatch"
            aria-label={`Current color: ${currentHex}`}
            className="w-8 h-9 shadow-inner"
            style={{ backgroundColor: currentHex }}
          />
        </div>

        {/* HEX Input */}
        <div className="flex-1 flex flex-col">
          <span className="text-[8.5px] text-neutral-400 uppercase tracking-wider font-semibold">
            HEX COLOR
          </span>
          <div className="flex items-center gap-1 bg-black border border-white/15 px-2 py-1 rounded-sm mt-0.5 focus-within:border-white/50">
            <span className="text-neutral-500 text-xs">#</span>
            <input
              type="text"
              data-testid="color-chooser-hex-input"
              aria-label="HEX Color"
              value={hexInput.replace(/^#/, '')}
              onChange={handleHexInputChange}
              maxLength={6}
              placeholder="829CB8"
              className="w-full bg-transparent text-white font-mono text-xs uppercase tracking-widest focus:outline-none"
            />
          </div>
        </div>

        {/* Favorite toggle for current color */}
        <button
          type="button"
          data-testid="color-chooser-favorite-btn"
          aria-label={favoriteColors.includes(currentHex) ? 'Remove from favorites' : 'Add to favorites'}
          title={favoriteColors.includes(currentHex) ? 'Remove from favorites' : 'Add to favorites'}
          onClick={() => toggleFavoriteColor(currentHex)}
          className={`w-9 h-9 mt-3.5 flex items-center justify-center rounded-sm border transition-colors cursor-pointer shrink-0 ${
            favoriteColors.includes(currentHex)
              ? 'bg-amber-500/20 border-amber-500/60 text-amber-400 hover:bg-amber-500/30'
              : 'bg-neutral-900 border-white/20 text-neutral-400 hover:text-amber-300 hover:border-white/40'
          }`}
        >
          <span className="text-sm">{favoriteColors.includes(currentHex) ? '★' : '☆'}</span>
        </button>

        {/* EyeDropper button (only if supported) */}
        {isEyeDropperAvailable && (
          <button
            type="button"
            data-testid="color-chooser-eyedropper-btn"
            aria-label="Pick color from screen"
            title="Pick color from screen"
            onClick={handleOpenEyeDropper}
            className="w-9 h-9 mt-3.5 flex items-center justify-center rounded-sm bg-neutral-900 border border-white/20 hover:border-white/50 text-neutral-300 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m14 7 3 3m-3-3a2.828 2.828 0 1 0-4-4l-7 7v4h4l7-7Z" />
              <path d="M4 20h.01" />
            </svg>
          </button>
        )}
      </div>

      {/* ── 4. RGB NUMERICAL INPUTS ── */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[8.5px] uppercase tracking-wider text-neutral-400 font-semibold">
          <span>RGB VALUES</span>
          <span className="text-[8px] text-neutral-500">0–255</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {(['r', 'g', 'b'] as const).map((channel) => (
            <div
              key={channel}
              className="flex items-center bg-black border border-white/15 px-1.5 py-0.5 rounded-sm"
            >
              <span className="text-neutral-500 uppercase text-[9px] mr-1">{channel}</span>
              <input
                type="number"
                min={0}
                max={255}
                data-testid={`color-chooser-rgb-${channel}`}
                aria-label={`RGB ${channel.toUpperCase()}`}
                value={currentRgb[channel]}
                onChange={(e) => handleRgbChange(channel, e.target.value)}
                className="w-full bg-transparent text-white font-mono text-xs tabular-nums text-right focus:outline-none"
              />
            </div>
          ))}
        </div>
      </div>

      {/* ── 5. OPTIONAL HSL NUMERICAL INPUTS ── */}
      {showHsl && (
        <div className="space-y-1">
          <span className="text-[8.5px] text-neutral-400 uppercase tracking-wider font-semibold">
            HSL VALUES
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            <div className="flex items-center bg-black border border-white/15 px-1.5 py-0.5 rounded-sm">
              <span className="text-neutral-500 text-[9px] mr-1">H</span>
              <input
                type="number"
                min={0}
                max={360}
                data-testid="color-chooser-hsl-h"
                aria-label="HSL Hue"
                value={currentHsl.hue}
                onChange={(e) => handleHslChange('h', e.target.value)}
                className="w-full bg-transparent text-white font-mono text-xs tabular-nums text-right focus:outline-none"
              />
            </div>
            <div className="flex items-center bg-black border border-white/15 px-1.5 py-0.5 rounded-sm">
              <span className="text-neutral-500 text-[9px] mr-1">S%</span>
              <input
                type="number"
                min={0}
                max={100}
                data-testid="color-chooser-hsl-s"
                aria-label="HSL Saturation"
                value={currentHsl.saturation}
                onChange={(e) => handleHslChange('s', e.target.value)}
                className="w-full bg-transparent text-white font-mono text-xs tabular-nums text-right focus:outline-none"
              />
            </div>
            <div className="flex items-center bg-black border border-white/15 px-1.5 py-0.5 rounded-sm">
              <span className="text-neutral-500 text-[9px] mr-1">L%</span>
              <input
                type="number"
                min={0}
                max={100}
                data-testid="color-chooser-hsl-l"
                aria-label="HSL Lightness"
                value={currentHsl.lightness}
                onChange={(e) => handleHslChange('l', e.target.value)}
                className="w-full bg-transparent text-white font-mono text-xs tabular-nums text-right focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* ── 5. UNLABELED HUE-DERIVED TONAL PALETTE (Requirement 4) ── */}
      {showHuePalette && dynamicHueSwatches.length > 0 && (
        <div className="space-y-1">
          <span className="text-[8.5px] text-neutral-400 uppercase tracking-wider font-semibold">
            TONAL VARIATIONS
          </span>
          <div
            data-testid="color-chooser-hue-palette"
            className="grid grid-cols-5 gap-1.5 p-1.5 bg-black/60 border border-white/10 rounded-sm"
          >
            {dynamicHueSwatches.map((swatchHex, i) => (
              <button
                key={`${swatchHex}-${i}`}
                type="button"
                data-testid="color-chooser-hue-swatch"
                aria-label={`Tonal swatch ${swatchHex}`}
                onClick={() => handleSelectHexColor(swatchHex)}
                className="h-5 rounded-xs border border-white/15 hover:scale-105 hover:border-white transition-transform cursor-pointer"
                style={{ backgroundColor: swatchHex }}
              />
            ))}
          </div>
        </div>
      )}

      {/* ── 6. RECENT COLORS (Requirement 7) ── */}
      {showRecentColors && recentColors.length > 0 && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[8.5px] uppercase tracking-wider text-neutral-400 font-semibold">
            <span>RECENT COLORS</span>
            <button
              type="button"
              data-testid="color-chooser-clear-recents-btn"
              onClick={() => {
                setRecentColors([]);
                try {
                  if (typeof localStorage !== 'undefined') {
                    localStorage.removeItem(STORAGE_KEY_RECENT_COLORS);
                  }
                } catch {
                  // Ignored
                }
                storeRemoveRecentColor?.('');
              }}
              className="text-[8px] text-neutral-500 hover:text-white transition-colors cursor-pointer uppercase font-semibold"
            >
              CLEAR
            </button>
          </div>
          <div
            data-testid="color-chooser-recent-colors"
            className="flex items-center gap-1.5 flex-wrap"
          >
            {recentColors.map((rc, idx) => {
              const cleanKey = rc.replace('#', '');
              return (
                <div key={`${rc}-${idx}`} className="relative group">
                  <button
                    type="button"
                    data-testid="color-chooser-recent-swatch"
                    aria-label={`Recent color ${rc}`}
                    onClick={() => handleSelectHexColor(rc)}
                    className="w-5 h-5 rounded-xs border border-white/20 hover:scale-110 hover:border-white transition-transform cursor-pointer shadow-xs"
                    style={{ backgroundColor: rc }}
                  />
                  {/* Remove button for recent color */}
                  <button
                    type="button"
                    data-testid={`color-chooser-remove-recent-${cleanKey}`}
                    aria-label={`Remove ${rc} from recent colors`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveRecentColor(rc);
                    }}
                    className="absolute -top-1 -right-1 w-3 h-3 bg-black/90 text-neutral-400 hover:text-white rounded-full flex items-center justify-center text-[7px] leading-none opacity-0 group-hover:opacity-100 transition-opacity border border-white/30 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── 7. FAVORITE COLORS (Requirement 8) ── */}
      {favoriteColors.length > 0 && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[8.5px] uppercase tracking-wider text-neutral-400 font-semibold">
            <span>FAVORITE COLORS</span>
          </div>
          <div
            data-testid="color-chooser-favorite-colors"
            className="flex items-center gap-1.5 flex-wrap"
          >
            {favoriteColors.map((favHex) => {
              const cleanKey = favHex.replace('#', '');
              return (
                <div key={favHex} className="relative group">
                  <button
                    type="button"
                    data-testid="color-chooser-favorite-swatch"
                    aria-label={`Favorite color ${favHex}`}
                    title={favHex}
                    onClick={() => handleSelectHexColor(favHex)}
                    className="w-5 h-5 rounded-xs border border-white/20 hover:scale-110 hover:border-white transition-transform cursor-pointer shadow-xs"
                    style={{ backgroundColor: favHex }}
                  />
                  <button
                    type="button"
                    data-testid={`color-chooser-remove-favorite-${cleanKey}`}
                    aria-label={`Remove ${favHex} from favorites`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFavoriteColor(favHex);
                    }}
                    className="absolute -top-1 -right-1 w-3 h-3 bg-black/90 text-neutral-400 hover:text-white rounded-full flex items-center justify-center text-[7px] leading-none opacity-0 group-hover:opacity-100 transition-opacity border border-white/30 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── 8. SAVED SWATCHES (Optional helper) ── */}
      {storeSavedSwatches.length > 0 && (
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[8.5px] text-neutral-400 uppercase tracking-wider font-semibold">
              SAVED SWATCHES
            </span>
            <button
              type="button"
              data-testid="color-chooser-save-swatch-btn"
              onClick={() => storeSaveSwatch(currentHex)}
              className="text-[9px] text-[#E8492A] hover:text-white transition-colors cursor-pointer uppercase tracking-wider font-semibold"
            >
              + SAVE SWATCH
            </button>
          </div>
          <div
            data-testid="color-chooser-saved-swatches"
            className="flex items-center gap-1.5 flex-wrap max-h-14 overflow-y-auto hide-scrollbar"
          >
            {storeSavedSwatches.map((swatch) => (
              <button
                key={swatch.id}
                type="button"
                data-testid="color-chooser-saved-swatch"
                aria-label={swatch.label || swatch.hex}
                title={swatch.label || swatch.hex}
                onClick={() => handleSelectHexColor(swatch.hex)}
                className="w-5 h-5 rounded-xs border border-white/20 hover:scale-110 hover:border-white transition-transform cursor-pointer"
                style={{ backgroundColor: swatch.hex }}
              />
            ))}
          </div>
        </div>
      )}

      {/* ── 8. CONFIRM / CANCEL ACTIONS ── */}
      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/10">
        <button
          type="button"
          data-testid="color-chooser-cancel-btn"
          onClick={handleCancel}
          className="py-1.5 bg-neutral-900 hover:bg-neutral-800 border border-white/15 hover:border-white/30 text-neutral-300 font-mono text-xs uppercase tracking-wider rounded-sm transition-colors cursor-pointer text-center font-semibold"
        >
          CANCEL
        </button>
        <button
          type="button"
          data-testid="color-chooser-confirm-btn"
          onClick={handleConfirm}
          className="py-1.5 bg-[#E8492A] hover:bg-[#D03E20] border border-[#E8492A] text-white font-mono text-xs uppercase tracking-widest rounded-sm transition-colors cursor-pointer text-center font-bold shadow-md"
        >
          CONFIRM
        </button>
      </div>
    </div>
  );

  // If inline, render content directly
  if (inline) {
    return pickerContent;
  }

  // Responsive Modal / Bottom Sheet
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="color-chooser-modal-backdrop"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm select-none animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleCancel();
        }
      }}
    >
      <div
        data-testid="color-chooser-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[340px] max-h-[88vh] overflow-y-auto max-sm:rounded-t-2xl max-sm:rounded-b-none sm:rounded-lg shadow-2xl"
      >
        {/* Mobile touch grab handle */}
        <div className="w-10 h-1 bg-white/30 rounded-full mx-auto my-2 sm:hidden shrink-0" />
        {pickerContent}
      </div>
    </div>
  );
};

export default ColorChooser;
