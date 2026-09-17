import { useState, useEffect, useCallback, useRef, type FC } from 'react';

export type LandingSection = 'world' | 'modes' | 'gallery';

export interface GlobalNavProps {
  activeSection: LandingSection;
  onNavigateSection: (section: LandingSection) => void;
  onEnterCamera: (modeId?: string) => void;
  className?: string;
}

const IDLE_TIMEOUT_MS = 3000;

export const GlobalNav: FC<GlobalNavProps> = ({
  activeSection,
  onNavigateSection,
  onEnterCamera,
  className = '',
}) => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isIdle, setIsIdle] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resetIdleTimer = useCallback(() => {
    setIsIdle(false);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      setIsIdle(true);
    }, IDLE_TIMEOUT_MS);
  }, []);

  // Scroll listener & Idle timer setup
  useEffect(() => {
    const handleScroll = () => {
      const scrollPos = window.scrollY || document.documentElement.scrollTop || 0;
      setIsScrolled(scrollPos > 40);
      resetIdleTimer();
    };

    resetIdleTimer();

    const events = ['pointermove', 'pointerdown', 'keydown', 'touchstart', 'scroll'] as const;
    events.forEach((evt) => window.addEventListener(evt, resetIdleTimer, { passive: true }));
    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, resetIdleTimer));
      window.removeEventListener('scroll', handleScroll);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [resetIdleTimer]);

  const sections: { id: LandingSection; label: string }[] = [
    { id: 'world', label: 'WORLD' },
    { id: 'modes', label: 'MODES' },
    { id: 'gallery', label: 'GALLERY' },
  ];

  return (
    <header
      data-testid="global-nav"
      aria-label="Global Navigation"
      className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 ease-out select-none ${
        isScrolled
          ? 'py-2 px-3 sm:px-6 bg-[#0A0A0A]/90 backdrop-blur-md border-b border-gray-800/80 shadow-scrim'
          : 'py-4 sm:py-6 px-4 sm:px-8 bg-transparent'
      } ${className}`}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        {/* Brand Mark */}
        <div className="flex items-center space-x-3">
          <button
            type="button"
            onClick={() => {
              onNavigateSection('world');
              setIsMobileMenuOpen(false);
            }}
            data-testid="nav-brand-btn"
            aria-label="Awwcam Home"
            className="group flex items-center space-x-2 text-left cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-gray-300 py-1"
          >
            <span className="font-mono text-base sm:text-lg font-black tracking-widest text-[#F5F5F0] group-hover:text-white transition-colors duration-150">
              AWWCAM
            </span>
            <span
              className="inline-block w-1.5 h-1.5 rounded-full bg-[#E8492A] shadow-sm group-hover:scale-125 transition-transform duration-150"
              aria-hidden="true"
            />
          </button>

          {/* Instrumentation Status Tag */}
          <span
            data-testid="nav-telemetry-tag"
            className={`hidden md:inline-block font-mono text-[9px] tracking-hud uppercase text-gray-500 border border-gray-800 px-1.5 py-0.5 transition-opacity duration-300 ${
              isIdle ? 'opacity-20' : 'opacity-80'
            }`}
          >
            SYS // ONLINE · V4.2
          </span>
        </div>

        {/* Desktop Central Navigation Links */}
        <nav
          aria-label="Section Links"
          className={`hidden sm:flex items-center space-x-1 sm:space-x-2 transition-all duration-300 ${
            isIdle ? 'opacity-15 hover:opacity-100' : 'opacity-100'
          }`}
          data-testid="desktop-nav-links"
        >
          {sections.map((sec) => {
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  onNavigateSection(sec.id);
                  setIsMobileMenuOpen(false);
                }}
                data-testid={`nav-section-${sec.id}`}
                aria-current={isActive ? 'page' : undefined}
                className={`relative px-3 py-1.5 font-mono text-[11px] sm:text-xs tracking-hud uppercase transition-all duration-150 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-gray-300 ${
                  isActive
                    ? 'text-white font-bold'
                    : 'text-gray-400 hover:text-gray-200 hover:bg-gray-900/50'
                }`}
              >
                <span className="flex items-center space-x-1.5">
                  {isActive && (
                    <span
                      data-testid={`nav-active-dot-${sec.id}`}
                      className="w-1.5 h-1.5 rounded-full bg-[#E8492A] animate-pulse"
                      aria-hidden="true"
                    />
                  )}
                  <span>{sec.label}</span>
                </span>
              </button>
            );
          })}
        </nav>

        {/* Right CTA Cluster */}
        <div className="flex items-center space-x-2">
          {/* Mobile Menu Toggle Button */}
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen((prev) => !prev)}
            data-testid="mobile-menu-toggle-btn"
            aria-label={isMobileMenuOpen ? 'Close Navigation Menu' : 'Open Navigation Menu'}
            aria-expanded={isMobileMenuOpen}
            className="sm:hidden px-2.5 py-1.5 min-h-[44px] min-w-[44px] flex items-center justify-center font-mono text-xs border border-gray-800 bg-gray-950/80 text-gray-300 hover:text-white cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-gray-300"
          >
            {isMobileMenuOpen ? '✕' : '☰'}
          </button>

          {/* Primary Action Button: ENTER CAMERA */}
          <button
            type="button"
            onClick={() => onEnterCamera()}
            data-testid="nav-enter-camera-btn"
            aria-label="Enter Live Camera"
            className={`group px-3 sm:px-4 py-1.5 sm:py-2 min-h-[44px] sm:min-h-[38px] flex items-center space-x-2 font-mono text-xs tracking-hud uppercase border transition-all duration-150 cursor-pointer shadow-scrim outline-none focus-visible:ring-1 focus-visible:ring-gray-300 ${
              isScrolled
                ? 'bg-[#F5F5F0] text-[#0A0A0A] border-[#F5F5F0] font-bold hover:bg-white'
                : 'bg-[#0A0A0A]/85 border-gray-700 text-[#F5F5F0] hover:bg-[#F5F5F0] hover:text-[#0A0A0A] hover:border-[#F5F5F0]'
            }`}
          >
            <span
              className="w-2 h-2 rounded-full bg-[#E8492A] group-hover:scale-125 transition-transform duration-150"
              aria-hidden="true"
            />
            <span className="font-semibold">ENTER CAMERA</span>
          </button>
        </div>
      </div>

      {/* Mobile Drawer Dropdown */}
      {isMobileMenuOpen && (
        <div
          data-testid="mobile-nav-drawer"
          className="sm:hidden mt-2 pt-2 pb-3 px-3 border-t border-gray-800 bg-[#0A0A0A]/95 backdrop-blur-lg flex flex-col space-y-1.5 animate-fadeIn"
        >
          {sections.map((sec) => {
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  onNavigateSection(sec.id);
                  setIsMobileMenuOpen(false);
                }}
                data-testid={`mobile-nav-section-${sec.id}`}
                className={`w-full text-left px-3 py-2.5 min-h-[44px] font-mono text-xs tracking-hud uppercase border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-gray-900 border-gray-700 text-white font-bold'
                    : 'bg-transparent border-transparent text-gray-400 hover:text-gray-200'
                }`}
              >
                <span className="flex items-center space-x-2">
                  {isActive && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#E8492A]" aria-hidden="true" />
                  )}
                  <span>{sec.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
};
