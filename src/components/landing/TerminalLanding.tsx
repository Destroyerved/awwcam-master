import { useState, useEffect, useCallback, useRef, type FC, type KeyboardEvent, type MouseEvent } from 'react';
import { TerminalTheme, TerminalAccent } from '../../types/ui';
import { useUIStore } from '../../stores/uiStore';

export interface TerminalLandingProps {
  onEnterCamera: (options?: { dontShowAgain?: boolean }) => void;
  initialTheme?: TerminalTheme;
  initialAccent?: TerminalAccent;
  onThemeChange?: (theme: TerminalTheme) => void;
  onAccentChange?: (accent: TerminalAccent) => void;
  className?: string;
}

interface LogEntry {
  text: string;
}

const BOOT_LOGS: readonly LogEntry[] = [
  { text: '>> [ctOS_SYS_BOOT: v4.19.2-RELEASE_x86_64]' },
  { text: '>> INITIALIZING CTOS HARDWARE PROBE...' },
  { text: '>> ESTABLISHING SECURE UPLINK TO CHICAGO GRID... [OK]' },
  { text: '>> INJECTING DEDSEC PAYLOAD // 0x7FFF92A8E104' },
  { text: '>> BYPASSING SENSOR ENCRYPTION & FIREWALL... [BYPASSED]' },
  { text: '>> HIJACKING OPTICAL CAMERA STREAM... [LOCK: ACQUIRED]' },
  { text: '>> COMPILING REAL-TIME RECTIFY & GL SHADERS... [DONE]' },
  { text: '>> ACCESS GRANTED // DEDSEC OPERATIVE IDENTIFIED.' },
];

export interface AccentConfig {
  id: TerminalAccent;
  label: string;
  hex: string;
  glow: string;
  boxGlow: string;
}

export const TERMINAL_ACCENTS: Record<TerminalAccent, AccentConfig> = {
  cyan: {
    id: 'cyan',
    label: 'CYAN',
    hex: '#00F0FF',
    glow: '0 0 8px rgba(0, 240, 255, 0.6), 0 0 16px rgba(0, 240, 255, 0.25)',
    boxGlow: '0 0 12px rgba(0, 240, 255, 0.25)',
  },
  amber: {
    id: 'amber',
    label: 'AMBER',
    hex: '#FFB000',
    glow: '0 0 8px rgba(255, 176, 0, 0.6), 0 0 16px rgba(255, 176, 0, 0.25)',
    boxGlow: '0 0 12px rgba(255, 176, 0, 0.25)',
  },
  red: {
    id: 'red',
    label: 'RED',
    hex: '#FF3B30',
    glow: '0 0 8px rgba(255, 59, 48, 0.6), 0 0 16px rgba(255, 59, 48, 0.25)',
    boxGlow: '0 0 12px rgba(255, 59, 48, 0.25)',
  },
  green: {
    id: 'green',
    label: 'GREEN',
    hex: '#00FF66',
    glow: '0 0 8px rgba(0, 255, 102, 0.6), 0 0 16px rgba(0, 255, 102, 0.25)',
    boxGlow: '0 0 12px rgba(0, 255, 102, 0.25)',
  },
};

export const TerminalLanding: FC<TerminalLandingProps> = ({
  onEnterCamera,
  initialTheme,
  initialAccent,
  onThemeChange,
  onAccentChange,
  className = '',
}) => {
  const storeAccent = useUIStore((state) => state.terminalAccent);
  const storeHasBooted = useUIStore((state) => state.hasBooted);
  const setStoreAccent = useUIStore((state) => state.setTerminalAccent);
  const setStoreHasBooted = useUIStore((state) => state.setHasBooted);

  const normalizeAccent = (val?: string): TerminalAccent => {
    if (val === 'orange') return 'amber';
    if (val === 'amber' || val === 'red' || val === 'green' || val === 'cyan') return val;
    return storeAccent || 'cyan';
  };

  const currentAccent = normalizeAccent(initialAccent || initialTheme);
  const [accent, setAccent] = useState<TerminalAccent>(currentAccent);

  // Skip typewriter sequence on subsequent visits in the same session
  const [isBootComplete, setIsBootComplete] = useState<boolean>(storeHasBooted);
  const [typedLines, setTypedLines] = useState<string[]>(
    storeHasBooted ? BOOT_LOGS.map((l) => l.text) : []
  );
  const [currentLineIndex, setCurrentLineIndex] = useState(
    storeHasBooted ? BOOT_LOGS.length : 0
  );
  const [currentCharIndex, setCurrentCharIndex] = useState(0);
  const [isGlitching, setIsGlitching] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const [liveTimestamp, setLiveTimestamp] = useState('');

  const containerRef = useRef<HTMLDivElement>(null);
  const animationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clockTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Check prefers-reduced-motion
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // Live system clock updater
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setLiveTimestamp(now.toISOString().replace('T', ' ').substring(0, 19) + ' UTC');
    };
    updateClock();
    clockTimerRef.current = setInterval(updateClock, 1000);
    return () => {
      if (clockTimerRef.current) clearInterval(clockTimerRef.current);
    };
  }, []);

  // Immediate finish if reduced motion is requested
  useEffect(() => {
    if (prefersReducedMotion && !isBootComplete) {
      setTypedLines(BOOT_LOGS.map((l) => l.text));
      setIsBootComplete(true);
      setStoreHasBooted(true);
    }
  }, [prefersReducedMotion, isBootComplete, setStoreHasBooted]);

  // Fast typewriter animation engine
  useEffect(() => {
    if (prefersReducedMotion || isBootComplete) return;

    if (currentLineIndex >= BOOT_LOGS.length) {
      setIsBootComplete(true);
      setStoreHasBooted(true);
      return;
    }

    const targetLine = BOOT_LOGS[currentLineIndex].text;

    if (currentCharIndex < targetLine.length) {
      animationTimerRef.current = setTimeout(() => {
        const nextChar = targetLine.slice(0, currentCharIndex + 1);
        setTypedLines((prev) => {
          const updated = [...prev];
          updated[currentLineIndex] = nextChar;
          return updated;
        });
        setCurrentCharIndex((prev) => prev + 1);
      }, 16);
    } else {
      animationTimerRef.current = setTimeout(() => {
        setCurrentLineIndex((prev) => prev + 1);
        setCurrentCharIndex(0);
      }, 80);
    }

    return () => {
      if (animationTimerRef.current) clearTimeout(animationTimerRef.current);
    };
  }, [currentLineIndex, currentCharIndex, isBootComplete, prefersReducedMotion, setStoreHasBooted]);

  // Auto-focus container for keyboard accessibility on mount
  useEffect(() => {
    containerRef.current?.focus();
  }, []);

  // Accent selection handler
  const handleSelectAccent = useCallback(
    (newAccent: TerminalAccent, e?: MouseEvent) => {
      e?.stopPropagation();
      setAccent(newAccent);
      setStoreAccent(newAccent);
      onAccentChange?.(newAccent);
      onThemeChange?.(newAccent);
    },
    [setStoreAccent, onAccentChange, onThemeChange]
  );

  // Cycle accent toggle (for keyboard 't' hotkey & theme button)
  const handleToggleTheme = useCallback(
    (e?: MouseEvent) => {
      e?.stopPropagation();
      const accentKeys: TerminalAccent[] = ['cyan', 'amber', 'red', 'green'];
      const currentIndex = accentKeys.indexOf(accent);
      const nextIndex = (currentIndex + 1) % accentKeys.length;
      handleSelectAccent(accentKeys[nextIndex]);
    },
    [accent, handleSelectAccent]
  );

  // Skip boot sequence immediately without proceeding
  const handleSkipBoot = useCallback((e?: MouseEvent) => {
    e?.stopPropagation();
    if (animationTimerRef.current) {
      clearTimeout(animationTimerRef.current);
      animationTimerRef.current = null;
    }
    setTypedLines(BOOT_LOGS.map((l) => l.text));
    setIsBootComplete(true);
    setStoreHasBooted(true);
  }, [setStoreHasBooted]);

  // Trigger camera access with Watch_Dogs glitch transition
  // If boot is still animating, instantly completes all lines AND launches transition
  const handleProceed = useCallback(() => {
    if (isGlitching) return;

    if (animationTimerRef.current) {
      clearTimeout(animationTimerRef.current);
      animationTimerRef.current = null;
    }

    // Instantly fill all boot lines
    setTypedLines(BOOT_LOGS.map((l) => l.text));
    setIsBootComplete(true);
    setStoreHasBooted(true);

    if (prefersReducedMotion) {
      onEnterCamera({ dontShowAgain });
      return;
    }

    setIsGlitching(true);
    setTimeout(() => {
      onEnterCamera({ dontShowAgain });
    }, 350);
  }, [isGlitching, prefersReducedMotion, onEnterCamera, dontShowAgain, setStoreHasBooted]);

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleProceed();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (!isBootComplete) {
          handleSkipBoot();
        } else {
          handleProceed();
        }
      } else if (e.key.toLowerCase() === 't') {
        e.preventDefault();
        handleToggleTheme();
      }
    },
    [handleProceed, handleSkipBoot, isBootComplete, handleToggleTheme]
  );

  const activeConfig = TERMINAL_ACCENTS[accent] || TERMINAL_ACCENTS.cyan;
  const accentColor = activeConfig.hex;
  const accentGlow = activeConfig.glow;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="region"
      aria-label="ctOS Hacker Terminal Boot Sequence"
      onKeyDown={handleKeyDown}
      onClick={handleProceed}
      data-testid="terminal-landing"
      data-theme={accent}
      data-accent={accent}
      data-boot-complete={isBootComplete ? 'true' : 'false'}
      className={`relative w-screen h-dvh-screen min-h-dvh-screen overflow-hidden select-none outline-none font-terminal cursor-pointer bg-black text-[#E5E5E5] flex flex-col justify-between p-4 sm:p-8 crt-flicker ${
        isGlitching ? 'terminal-glitch-exit' : ''
      } ${className}`}
      style={{ backgroundColor: '#000000' }}
    >
      {/* Subtle CRT Scanlines & Screen Curvature Overlay */}
      <div
        className="absolute inset-0 crt-scanlines pointer-events-none z-20"
        aria-hidden="true"
      />

      {/* Cyber Grid Background Matrix */}
      <div
        className="absolute inset-0 pointer-events-none opacity-10 z-0"
        style={{
          backgroundImage: `radial-gradient(rgba(255, 255, 255, 0.15) 1px, transparent 1px)`,
          backgroundSize: '24px 24px',
        }}
        aria-hidden="true"
      />

      {/* Top Header Bar: ctOS Branding & Accent Customization */}
      <header
        className="relative z-30 flex flex-wrap items-center justify-between gap-3 border-b border-gray-800 pb-3 text-xs tracking-wider"
      >
        <div className="flex items-center space-x-3">
          {/* DedSec/ctOS Badge */}
          <div
            className="px-2.5 py-1 text-[11px] font-bold tracking-widest border uppercase transition-colors"
            style={{
              backgroundColor: `${accentColor}15`,
              borderColor: accentColor,
              color: accentColor,
              textShadow: accentGlow,
            }}
          >
            {accent === 'cyan' ? '⚡ CTOS_SYS_LINK' : accent === 'red' ? '☠ DEDSEC_SHELL' : '⚡ CTOS_TERMINAL'}
          </div>

          <div className="hidden sm:flex flex-col text-[10px] text-gray-400 font-mono">
            <span>GRID: CHICAGO_DOWNTOWN // NODE #419</span>
            <span>MEM: 0x7FFF8A4C2E // SECURE</span>
          </div>
        </div>

        {/* Real-time Clock, Accent Swatches & Action Controls */}
        <div className="flex items-center space-x-3 pointer-events-auto">
          <span className="hidden md:inline-block text-[11px] text-gray-400 font-mono">
            {liveTimestamp}
          </span>

          {/* Accent Color Swatches (Cyan, Amber, Red, Green) */}
          <div
            className="flex items-center space-x-1.5 px-2 py-1 bg-neutral-950 border border-gray-800 rounded-sm"
            data-testid="terminal-accent-swatches"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-[10px] uppercase font-mono text-gray-400 mr-1 hidden xs:inline">
              ACCENT:
            </span>
            {(Object.keys(TERMINAL_ACCENTS) as TerminalAccent[]).map((accKey) => {
              const acc = TERMINAL_ACCENTS[accKey];
              const isSelected = accent === accKey;
              return (
                <button
                  key={accKey}
                  type="button"
                  onClick={(e) => handleSelectAccent(accKey, e)}
                  data-testid={`terminal-accent-${accKey}`}
                  aria-label={`Select ${acc.label} terminal accent`}
                  aria-pressed={isSelected}
                  className={`w-4 h-4 sm:w-5 sm:h-5 rounded-none transition-all cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-white ${
                    isSelected
                      ? 'scale-110 ring-1 ring-white shadow-sm'
                      : 'opacity-50 hover:opacity-100 hover:scale-105'
                  }`}
                  style={{ backgroundColor: acc.hex }}
                />
              );
            })}
          </div>

          {/* Theme Toggle Button (Cycles accents for tests/accessibility) */}
          <button
            type="button"
            onClick={handleToggleTheme}
            data-testid="terminal-theme-toggle-btn"
            aria-label={`Switch terminal accent (currently ${accent.toUpperCase()})`}
            className="px-2.5 py-1 text-[11px] font-bold border border-gray-800 bg-neutral-950 text-gray-300 transition-colors hover:text-white hover:border-gray-600 focus:outline-none focus-visible:ring-1 focus-visible:ring-white"
          >
            THEME: {accent.toUpperCase()}
          </button>

          {/* Immediate Skip Button */}
          {!isBootComplete && (
            <button
              type="button"
              onClick={handleSkipBoot}
              data-testid="terminal-skip-btn"
              aria-label="Skip boot sequence"
              className="px-2.5 py-1 text-[11px] font-bold border border-gray-800 bg-neutral-950 text-gray-300 transition-colors hover:text-white hover:border-gray-600 focus:outline-none focus-visible:ring-1 focus-visible:ring-white"
            >
              [SKIP (ESC)]
            </button>
          )}
        </div>
      </header>

      {/* Main Terminal Window: Strict B&W with subtle accent highlight */}
      <main
        className="relative z-30 flex-1 my-4 sm:my-6 overflow-y-auto no-scrollbar flex flex-col justify-start"
        data-testid="terminal-log-container"
      >
        <div className="max-w-4xl space-y-1.5 text-sm sm:text-base leading-relaxed">
          {typedLines.map((line, idx) => {
            const isCurrentTypingLine = idx === currentLineIndex && !isBootComplete;
            const isAccessGrantedLine = idx === BOOT_LOGS.length - 1;

            return (
              <div
                key={idx}
                data-testid={`terminal-log-line-${idx}`}
                className="font-mono transition-opacity"
                style={{
                  color: isAccessGrantedLine ? accentColor : '#E5E5E5',
                  textShadow: isAccessGrantedLine ? accentGlow : undefined,
                  fontWeight: isAccessGrantedLine ? 'bold' : 'normal',
                }}
              >
                <span>{line}</span>
                {isCurrentTypingLine && (
                  <span
                    data-testid="terminal-cursor"
                    className="inline-block ml-0.5 terminal-cursor font-bold"
                    style={{ color: accentColor }}
                  >
                    █
                  </span>
                )}
              </div>
            );
          })}

          {/* Idle cursor if awaiting first character */}
          {typedLines.length === 0 && !isBootComplete && (
            <span
              data-testid="terminal-cursor"
              className="inline-block terminal-cursor font-bold"
              style={{ color: accentColor }}
            >
              █
            </span>
          )}
        </div>
      </main>

      {/* Footer: Interactive Access Prompt & Bypass Option */}
      <footer
        className="relative z-30 flex flex-col sm:flex-row items-center justify-between gap-4 pt-3 border-t border-gray-800"
      >
        {/* Main Action Callout */}
        <div className="flex items-center space-x-2">
          {isBootComplete ? (
            <div
              data-testid="terminal-access-prompt"
              className="text-sm sm:text-lg font-bold tracking-wider animate-pulse"
              style={{
                color: accentColor,
                textShadow: accentGlow,
              }}
            >
              &gt; PRESS [ENTER] OR TAP ANYWHERE TO ACCESS OPTICAL FEED_
            </div>
          ) : (
            <div className="text-xs sm:text-sm font-mono text-gray-400">
              &gt; INTRUDING SYSTEM PRIVILEGES... PLEASE STAND BY (TAP TO SKIP &amp; ENTER)_
            </div>
          )}
        </div>

        {/* 'Don't Show Again' Preference Checkbox */}
        <div
          className="flex items-center space-x-2 pointer-events-auto text-xs font-mono select-none"
          onClick={(e) => e.stopPropagation()}
        >
          <label className="flex items-center space-x-2 cursor-pointer text-gray-400 hover:text-gray-200">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              data-testid="terminal-dont-show-again-checkbox"
              className="w-4 h-4 rounded-none bg-black border border-gray-600 cursor-pointer accent-current"
              style={{ accentColor: accentColor }}
            />
            <span>
              DON&apos;T SHOW TERMINAL ON NEXT LAUNCH
            </span>
          </label>
        </div>
      </footer>
    </div>
  );
};
