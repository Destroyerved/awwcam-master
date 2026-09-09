import { useState, useEffect, useCallback, useRef, type FC, type KeyboardEvent } from 'react';
import { TerminalTheme } from '../../types/ui';

export interface TerminalLandingProps {
  onEnterCamera: (options?: { dontShowAgain?: boolean }) => void;
  initialTheme?: TerminalTheme;
  onThemeChange?: (theme: TerminalTheme) => void;
  className?: string;
}

interface LogEntry {
  text: string;
  delay?: number;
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

export const TerminalLanding: FC<TerminalLandingProps> = ({
  onEnterCamera,
  initialTheme = 'orange',
  onThemeChange,
  className = '',
}) => {
  const [theme, setTheme] = useState<TerminalTheme>(initialTheme);
  const [typedLines, setTypedLines] = useState<string[]>([]);
  const [currentLineIndex, setCurrentLineIndex] = useState(0);
  const [currentCharIndex, setCurrentCharIndex] = useState(0);
  const [isBootComplete, setIsBootComplete] = useState(false);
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
    if (prefersReducedMotion) {
      setTypedLines(BOOT_LOGS.map((l) => l.text));
      setIsBootComplete(true);
    }
  }, [prefersReducedMotion]);

  // Fast typewriter animation engine
  useEffect(() => {
    if (prefersReducedMotion || isBootComplete) return;

    if (currentLineIndex >= BOOT_LOGS.length) {
      setIsBootComplete(true);
      return;
    }

    const targetLine = BOOT_LOGS[currentLineIndex].text;

    if (currentCharIndex < targetLine.length) {
      // Type next character
      animationTimerRef.current = setTimeout(() => {
        const nextChar = targetLine.slice(0, currentCharIndex + 1);
        setTypedLines((prev) => {
          const updated = [...prev];
          updated[currentLineIndex] = nextChar;
          return updated;
        });
        setCurrentCharIndex((prev) => prev + 1);
      }, 16); // ~60 WPM crisp typing speed
    } else {
      // Finished current line, pause slightly and move to next line
      animationTimerRef.current = setTimeout(() => {
        setCurrentLineIndex((prev) => prev + 1);
        setCurrentCharIndex(0);
      }, 90);
    }

    return () => {
      if (animationTimerRef.current) clearTimeout(animationTimerRef.current);
    };
  }, [currentLineIndex, currentCharIndex, isBootComplete, prefersReducedMotion]);

  // Auto-focus container for keyboard accessibility on mount
  useEffect(() => {
    containerRef.current?.focus();
  }, []);

  // Theme toggle helper
  const handleToggleTheme = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      const nextTheme: TerminalTheme = theme === 'orange' ? 'cyan' : 'orange';
      setTheme(nextTheme);
      if (onThemeChange) {
        onThemeChange(nextTheme);
      }
    },
    [theme, onThemeChange]
  );

  // Skip boot sequence immediately
  const handleSkipBoot = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      if (animationTimerRef.current) clearTimeout(animationTimerRef.current);
      setTypedLines(BOOT_LOGS.map((l) => l.text));
      setIsBootComplete(true);
    },
    []
  );

  // Trigger camera access with Watch_Dogs glitch transition
  const handleProceed = useCallback(() => {
    if (isGlitching) return;

    if (!isBootComplete) {
      // If clicked while still typing, first instant-complete the boot text
      handleSkipBoot();
      return;
    }

    if (prefersReducedMotion) {
      onEnterCamera({ dontShowAgain });
      return;
    }

    setIsGlitching(true);
    setTimeout(() => {
      onEnterCamera({ dontShowAgain });
    }, 350);
  }, [isGlitching, isBootComplete, handleSkipBoot, prefersReducedMotion, onEnterCamera, dontShowAgain]);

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

  const isCyan = theme === 'cyan';
  const themeAccentColor = isCyan ? '#00F0FF' : '#FF5500';
  const glowClass = isCyan ? 'glow-cyan' : 'glow-orange';
  const boxGlowClass = isCyan ? 'box-glow-cyan' : 'box-glow-orange';

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="region"
      aria-label="ctOS Hacker Terminal Boot Sequence"
      onKeyDown={handleKeyDown}
      onClick={handleProceed}
      data-testid="terminal-landing"
      data-theme={theme}
      data-boot-complete={isBootComplete ? 'true' : 'false'}
      className={`relative w-screen h-dvh-screen min-h-dvh-screen overflow-hidden select-none outline-none font-terminal cursor-pointer bg-black text-[#F5F5F0] flex flex-col justify-between p-4 sm:p-8 crt-flicker ${
        isGlitching ? 'terminal-glitch-exit' : ''
      } ${className}`}
      style={{
        backgroundColor: isCyan ? '#040B11' : '#0B0502',
        color: themeAccentColor,
      }}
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
          backgroundImage: `radial-gradient(${themeAccentColor} 1px, transparent 1px)`,
          backgroundSize: '24px 24px',
        }}
        aria-hidden="true"
      />

      {/* Top Header Bar: ctOS Branding & Controls */}
      <header
        className="relative z-30 flex flex-wrap items-center justify-between gap-3 border-b pb-3 text-xs tracking-wider"
        style={{ borderColor: `${themeAccentColor}40` }}
      >
        <div className="flex items-center space-x-3">
          {/* DedSec/ctOS Badge */}
          <div
            className={`px-2.5 py-1 text-[11px] font-bold tracking-widest border uppercase ${boxGlowClass}`}
            style={{
              backgroundColor: `${themeAccentColor}15`,
              borderColor: themeAccentColor,
              color: themeAccentColor,
            }}
          >
            {isCyan ? '⚡ CTOS_SYS_LINK' : '☠ DEDSEC_SHELL'}
          </div>

          <div className="hidden sm:flex flex-col text-[10px] opacity-80 font-mono">
            <span>GRID: CHICAGO_DOWNTOWN // NODE #419</span>
            <span>MEM: 0x7FFF8A4C2E // SECURE</span>
          </div>
        </div>

        {/* Real-time Clock & Action Controls */}
        <div className="flex items-center space-x-3 pointer-events-auto">
          <span className="hidden md:inline-block text-[11px] opacity-75 font-mono">
            {liveTimestamp}
          </span>

          {/* Theme Toggle Button */}
          <button
            type="button"
            onClick={handleToggleTheme}
            data-testid="terminal-theme-toggle-btn"
            aria-label={`Switch terminal theme (currently ${theme})`}
            className="px-2.5 py-1 text-[11px] font-bold border transition-colors hover:brightness-125 focus:outline-none focus-visible:ring-1 focus-visible:ring-white"
            style={{
              borderColor: `${themeAccentColor}80`,
              backgroundColor: `${themeAccentColor}15`,
              color: themeAccentColor,
            }}
          >
            THEME: {theme.toUpperCase()}
          </button>

          {/* Immediate Skip Button */}
          {!isBootComplete && (
            <button
              type="button"
              onClick={handleSkipBoot}
              data-testid="terminal-skip-btn"
              aria-label="Skip boot sequence"
              className="px-2.5 py-1 text-[11px] font-bold border transition-colors hover:brightness-125 focus:outline-none focus-visible:ring-1 focus-visible:ring-white"
              style={{
                borderColor: `${themeAccentColor}80`,
                backgroundColor: `${themeAccentColor}15`,
                color: themeAccentColor,
              }}
            >
              [SKIP (ESC)]
            </button>
          )}
        </div>
      </header>

      {/* Main Terminal Window */}
      <main
        className="relative z-30 flex-1 my-4 sm:my-6 overflow-y-auto no-scrollbar flex flex-col justify-start"
        data-testid="terminal-log-container"
      >
        <div className="max-w-4xl space-y-1.5 text-sm sm:text-base leading-relaxed">
          {typedLines.map((line, idx) => {
            const isCurrentTypingLine = idx === currentLineIndex && !isBootComplete;

            return (
              <div
                key={idx}
                data-testid={`terminal-log-line-${idx}`}
                className={`font-mono transition-opacity ${glowClass}`}
                style={{
                  color: idx === BOOT_LOGS.length - 1 ? '#00FF66' : themeAccentColor,
                }}
              >
                <span>{line}</span>
                {isCurrentTypingLine && (
                  <span
                    data-testid="terminal-cursor"
                    className="inline-block ml-0.5 terminal-cursor font-bold"
                    style={{ color: themeAccentColor }}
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
              style={{ color: themeAccentColor }}
            >
              █
            </span>
          )}
        </div>
      </main>

      {/* Footer: Interactive Access Prompt & Bypass Option */}
      <footer
        className="relative z-30 flex flex-col sm:flex-row items-center justify-between gap-4 pt-3 border-t"
        style={{ borderColor: `${themeAccentColor}40` }}
      >
        {/* Main Action Callout */}
        <div className="flex items-center space-x-2">
          {isBootComplete ? (
            <div
              data-testid="terminal-access-prompt"
              className={`text-sm sm:text-lg font-bold tracking-wider animate-pulse ${glowClass}`}
              style={{ color: themeAccentColor }}
            >
              &gt; PRESS [ENTER] OR TAP ANYWHERE TO ACCESS OPTICAL FEED_
            </div>
          ) : (
            <div className="text-xs sm:text-sm font-mono opacity-80">
              &gt; INTRUDING SYSTEM PRIVILEGES... PLEASE STAND BY_
            </div>
          )}
        </div>

        {/* 'Don't Show Again' Preference Checkbox */}
        <div
          className="flex items-center space-x-2 pointer-events-auto text-xs font-mono select-none"
          onClick={(e) => e.stopPropagation()}
        >
          <label className="flex items-center space-x-2 cursor-pointer hover:opacity-100 opacity-80">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              data-testid="terminal-dont-show-again-checkbox"
              className="w-4 h-4 rounded-none bg-black border cursor-pointer accent-current"
              style={{ borderColor: themeAccentColor }}
            />
            <span style={{ color: themeAccentColor }}>
              DON&apos;T SHOW TERMINAL ON NEXT LAUNCH
            </span>
          </label>
        </div>
      </footer>
    </div>
  );
};
