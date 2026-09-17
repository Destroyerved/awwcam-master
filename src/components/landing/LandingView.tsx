import { useState, useEffect, useCallback, useRef, type FC } from 'react';
import { GlobalNav, type LandingSection } from './GlobalNav';
import { useFilterStore } from '../../stores/filterStore';
import { useUIStore } from '../../stores/uiStore';

export interface LandingViewProps {
  onEnterCamera: (options?: { modeId?: string; dontShowAgain?: boolean }) => void;
  className?: string;
}

type AwakeningStage = 'initial' | 'awakening' | 'ready';

interface PhotoModeCard {
  id: string;
  name: string;
  shortLabel: string;
  category: string;
  tagline: string;
  description: string;
  visualGradient: string;
  meta: string;
}

const LANDING_MODES: PhotoModeCard[] = [
  {
    id: 'crt',
    name: 'CRT',
    shortLabel: 'CRT ANALOG',
    category: 'RETRO',
    tagline: 'Cathode Ray Tube Phosphor',
    description: 'Curved glass geometry, progressive horizontal scanlines, and RGB chromatic bloom.',
    visualGradient: 'from-blue-950/60 via-cyan-950/40 to-black',
    meta: 'SCAN: 60HZ · RGB: DISPERSED',
  },
  {
    id: 'one-bit',
    name: '1-BIT',
    shortLabel: '1-BIT DITHER',
    category: 'RETRO',
    tagline: 'Ordered Bayer Dithering',
    description: 'High-contrast monochrome quantization with 4x4 / 8x8 spatial threshold matrices.',
    visualGradient: 'from-gray-900 via-neutral-900 to-black',
    meta: 'DEPTH: 1-BIT · MATRIX: 4X4',
  },
  {
    id: 'night-vision',
    name: 'NIGHT VISION',
    shortLabel: 'NVG P43',
    category: 'SENSOR',
    tagline: 'Phosphor Image Intensifier',
    description: 'High photon sensitivity gain, scintillation noise, and P43 green phosphor tube bloom.',
    visualGradient: 'from-emerald-950/70 via-green-950/40 to-black',
    meta: 'TUBE: MCP-1016 · GAIN: +18DB',
  },
  {
    id: 'receipt-paper',
    name: 'RECEIPT',
    shortLabel: 'THERMAL PRINT',
    category: 'PRINT',
    tagline: 'Micro-Thermal Stipple',
    description: 'High-speed thermal printhead simulation with fibrous paper grain and horizontal feed jitter.',
    visualGradient: 'from-amber-950/50 via-stone-900 to-black',
    meta: 'DPI: 203 · HEAT: 180°C',
  },
  {
    id: 'depth-map',
    name: 'DEPTH MAP',
    shortLabel: 'DEPTH SENSOR',
    category: 'SENSOR',
    tagline: 'Computational Near-Field Depth',
    description: 'Luminance-driven pseudo-depth map rendering false-color near/far field gradients.',
    visualGradient: 'from-indigo-950/70 via-purple-950/40 to-black',
    meta: 'Z-PLANE: 0.2M–12M · RANGE: INF',
  },
  {
    id: 'blob-tracker',
    name: 'BLOB TRACK',
    shortLabel: 'TARGET CV',
    category: 'CV',
    tagline: 'Real-Time Target Tracking',
    description: 'Luminance centroid calculation, bounding target reticles, and lock-on telemetry overlay.',
    visualGradient: 'from-cyan-950/60 via-slate-900 to-black',
    meta: 'LOCK: AUTO · CONFIDENCE: 98%',
  },
  {
    id: 'datamosh',
    name: 'DATA MOSH',
    shortLabel: 'CODEC GLITCH',
    category: 'GLITCH',
    tagline: 'Inter-Frame Vector Displacement',
    description: 'Motion vector feedback loops without I-frame refresh, creating painterly temporal smears.',
    visualGradient: 'from-fuchsia-950/60 via-red-950/40 to-black',
    meta: 'I-FRAME: DROPPED · BUFFER: 16',
  },
  {
    id: 'none',
    name: 'STANDARD',
    shortLabel: 'RAW SENSOR',
    category: 'STANDARD',
    tagline: 'Pure 1:1 Sensor Pass-Through',
    description: 'Direct high-fidelity sensor feed with custom tonality, film grain, and lens vignette.',
    visualGradient: 'from-neutral-900 via-gray-950 to-black',
    meta: 'COLOR: MONO/PASS · LATENCY: 0MS',
  },
];

export const LandingView: FC<LandingViewProps> = ({
  onEnterCamera,
  className = '',
}) => {
  const storeHasBooted = useUIStore((state) => state.hasBooted);
  const setStoreHasBooted = useUIStore((state) => state.setHasBooted);
  const setActivePhotoModeId = useFilterStore((state) => state.setActivePhotoModeId);

  // Awakening state progression
  const [stage, setStage] = useState<AwakeningStage>(storeHasBooted ? 'ready' : 'initial');
  const [awakeningStep, setAwakeningStep] = useState<number>(storeHasBooted ? 5 : 0);
  const [activeSection, setActiveSection] = useState<LandingSection>('world');
  const [selectedModeId, setSelectedModeId] = useState<string>('crt');
  const [isTransitioning, setIsTransitioning] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const timeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearAllTimeouts = useCallback(() => {
    timeoutsRef.current.forEach(clearTimeout);
    timeoutsRef.current = [];
  }, []);

  // Complete awakening instantly (skip)
  const completeAwakening = useCallback(() => {
    clearAllTimeouts();
    setStage('ready');
    setAwakeningStep(5);
    setStoreHasBooted(true);
  }, [clearAllTimeouts, setStoreHasBooted]);

  const hasStartedRef = useRef(false);

  // Initiate awakening sequence
  const startAwakening = useCallback(() => {
    setStage((prev) => {
      if (prev === 'ready') return prev;
      return 'awakening';
    });
    clearAllTimeouts();

    // Step 1: 0ms -> Logo breathing
    setAwakeningStep(1);

    // Step 2: 600ms -> Frame crosshairs emerge
    const t1 = setTimeout(() => setAwakeningStep(2), 600);
    // Step 3: 1100ms -> Photographic image appears
    const t2 = setTimeout(() => setAwakeningStep(3), 1100);
    // Step 4: 1700ms -> Telemetry readouts appear
    const t3 = setTimeout(() => setAwakeningStep(4), 1700);
    // Step 5: 2300ms -> Navigation, headline & CTA ready
    const t4 = setTimeout(() => {
      setAwakeningStep(5);
      setStage('ready');
      setStoreHasBooted(true);
    }, 2300);

    timeoutsRef.current = [t1, t2, t3, t4];
  }, [clearAllTimeouts, setStoreHasBooted]);

  // Start awakening automatically on mount if not already booted
  useEffect(() => {
    if (!storeHasBooted && !hasStartedRef.current) {
      hasStartedRef.current = true;
      const autoStart = setTimeout(() => {
        startAwakening();
      }, 350);
      return () => clearTimeout(autoStart);
    }
  }, [storeHasBooted, startAwakening]);

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (stage !== 'ready') {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
          e.preventDefault();
          completeAwakening();
        }
      } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        handleEnterCamera();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [stage, completeAwakening]);

  // Intersection observer to track active section during natural scrolling
  useEffect(() => {
    if (stage !== 'ready') return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.id as LandingSection;
            if (id === 'world' || id === 'modes' || id === 'gallery') {
              setActiveSection(id);
            }
          }
        });
      },
      { threshold: 0.35 }
    );

    const sections = document.querySelectorAll('section[id]');
    sections.forEach((s) => observer.observe(s));

    return () => observer.disconnect();
  }, [stage]);

  const handleNavigateSection = (section: LandingSection) => {
    setActiveSection(section);
    const element = document.getElementById(section);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleEnterCamera = (modeId?: string) => {
    setIsTransitioning(true);
    if (modeId) {
      setActivePhotoModeId(modeId as any);
    }
    // Morph transition duration 200ms
    setTimeout(() => {
      onEnterCamera({ modeId });
    }, 200);
  };

  const selectedMode = LANDING_MODES.find((m) => m.id === selectedModeId) || LANDING_MODES[0];

  return (
    <div
      ref={containerRef}
      data-testid="landing-view"
      data-stage={stage}
      data-awakening-step={awakeningStep}
      onClick={stage !== 'ready' ? completeAwakening : undefined}
      className={`relative w-full min-h-screen bg-[#0A0A0A] text-[#F5F5F0] overflow-x-hidden select-none transition-all duration-300 ${
        isTransitioning ? 'scale-[1.03] opacity-0 blur-[1px]' : 'scale-100 opacity-100'
      } ${className}`}
    >
      {/* ── 1. INITIAL & AWAKENING OVERLAY ────────────────────────── */}
      {stage !== 'ready' && (
        <div
          data-testid="awakening-overlay"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0A0A0A] cursor-pointer"
        >
          {/* Central Awakening Typography */}
          <div className="flex flex-col items-center space-y-4">
            <h1
              data-testid="awakening-logo"
              className="font-mono text-3xl sm:text-5xl md:text-6xl font-black tracking-[0.3em] uppercase text-[#F5F5F0] animate-pulse"
            >
              AWWCAM
            </h1>

            {/* Interaction Cue */}
            <div
              data-testid="awakening-cue"
              className="flex items-center space-x-2 font-mono text-[10px] sm:text-xs tracking-hud uppercase text-gray-500 hover:text-gray-300 transition-colors"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#E8492A] animate-ping" />
              <span>CLICK OR PRESS ENTER TO AWAKEN</span>
            </div>
          </div>

          {/* Quick Skip button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              completeAwakening();
            }}
            data-testid="awakening-skip-btn"
            aria-label="Skip awakening animation"
            className="absolute bottom-8 px-3 py-1.5 font-mono text-[10px] tracking-hud uppercase text-gray-600 hover:text-gray-300 border border-gray-900 hover:border-gray-700 bg-gray-950/60"
          >
            SKIP INTRO [ESC]
          </button>
        </div>
      )}

      {/* ── 2. GLOBAL FLOATING NAVIGATION ─────────────────────────── */}
      <GlobalNav
        activeSection={activeSection}
        onNavigateSection={handleNavigateSection}
        onEnterCamera={() => handleEnterCamera()}
        className={`transition-opacity duration-500 ${
          awakeningStep >= 5 ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* ── 3. SECTION 1: HERO VIEWFINDER WORLD ────────────────────── */}
      <section
        id="world"
        data-testid="hero-section"
        className="relative min-h-screen w-full flex flex-col items-center justify-between pt-20 sm:pt-24 pb-8 sm:pb-12 px-4 sm:px-8"
      >
        {/* Main Camera Frame Viewfinder Container */}
        <div
          data-testid="hero-viewfinder-frame"
          className={`relative w-full max-w-5xl aspect-[4/3] sm:aspect-[16/9] mx-auto border border-gray-800/80 bg-black/95 shadow-2xl overflow-hidden flex flex-col justify-between p-3 sm:p-6 transition-all duration-700 ease-out ${
            awakeningStep >= 2 ? 'opacity-100 scale-100' : 'opacity-0 scale-[0.98]'
          }`}
        >
          {/* Viewfinder Background Photographic Visual Simulation */}
          <div
            data-testid="hero-photographic-canvas"
            className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
              awakeningStep >= 3 ? 'opacity-85' : 'opacity-0'
            }`}
            style={{
              background: 'radial-gradient(ellipse at center, rgba(30,30,30,0.85) 0%, rgba(10,10,10,0.98) 100%)',
            }}
          >
            {/* Fine Film Grain & Viewfinder Grid Overlay */}
            <div className="absolute inset-0 opacity-20 pointer-events-none bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px]" />
            <div className="absolute inset-0 border border-white/5 pointer-events-none m-4 sm:m-8" />
          </div>

          {/* Viewfinder Top Instrumentation Bar */}
          <div
            data-testid="hero-top-telemetry"
            className={`relative z-10 flex items-center justify-between font-mono text-[10px] sm:text-xs tracking-hud uppercase text-gray-400 transition-opacity duration-500 ${
              awakeningStep >= 4 ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {/* Left: REC Status Indicator */}
            <div className="flex items-center space-x-2 bg-black/60 px-2 py-1 border border-gray-800">
              <span className="w-2 h-2 rounded-full bg-[#E8492A] animate-pulse" />
              <span className="font-bold text-gray-200">REC</span>
              <span className="text-gray-600">//</span>
              <span>AWWCAM</span>
            </div>

            {/* Right: Sensor Aspect & Format */}
            <div className="flex items-center space-x-2 bg-black/60 px-2 py-1 border border-gray-800">
              <span className="text-emerald-400 font-bold">LIVE</span>
              <span className="text-gray-600">·</span>
              <span>16:9 RAW</span>
            </div>
          </div>

          {/* Center Viewfinder Reticle Crosshairs */}
          <div
            data-testid="hero-reticle"
            className={`relative z-10 my-auto flex flex-col items-center justify-center text-center px-4 transition-all duration-700 ${
              awakeningStep >= 5 ? 'opacity-100 transform-none' : 'opacity-0 translate-y-3'
            }`}
          >
            {/* Reticle Icon Marks */}
            <div className="relative w-12 h-12 mb-3 flex items-center justify-center text-gray-600 opacity-60">
              <div className="absolute w-full h-[1px] bg-gray-600" />
              <div className="absolute h-full w-[1px] bg-gray-600" />
              <div className="w-3 h-3 border border-gray-500 rounded-full" />
            </div>

            {/* Headline Statement */}
            <h2
              data-testid="hero-headline"
              className="font-mono text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-[0.2em] text-[#F5F5F0] uppercase mb-2 drop-shadow-md"
            >
              SEE DIFFERENT.
            </h2>

            {/* Secondary Copy (1-2 lines maximum) */}
            <p
              data-testid="hero-subheadline"
              className="font-mono text-xs sm:text-sm tracking-hud uppercase text-gray-400 max-w-lg mb-6 leading-relaxed"
            >
              A camera for more than photos. Real-time computational monochrome & analog photo instrument.
            </p>

            {/* Primary CTA Cluster */}
            <div className="flex flex-col sm:flex-row items-center gap-3">
              {/* Dominant Action: ENTER CAMERA */}
              <button
                type="button"
                onClick={() => handleEnterCamera()}
                data-testid="hero-enter-camera-btn"
                aria-label="Enter Camera"
                className="group px-6 sm:px-8 py-3 min-h-[48px] flex items-center space-x-3 font-mono text-xs sm:text-sm tracking-widest uppercase bg-[#F5F5F0] text-[#0A0A0A] font-black border border-[#F5F5F0] hover:bg-white hover:border-white transition-all duration-150 cursor-pointer shadow-scrim outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#E8492A] group-hover:scale-125 transition-transform" />
                <span>ENTER CAMERA</span>
              </button>

              {/* Secondary Action: EXPLORE MODES */}
              <button
                type="button"
                onClick={() => handleNavigateSection('modes')}
                data-testid="hero-explore-modes-btn"
                aria-label="Explore Photo Modes"
                className="px-5 py-3 min-h-[48px] flex items-center space-x-2 font-mono text-xs tracking-hud uppercase border border-gray-800 bg-gray-950/80 text-gray-300 hover:text-white hover:border-gray-600 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-gray-300"
              >
                <span>EXPLORE MODES</span>
                <span>↓</span>
              </button>
            </div>
          </div>

          {/* Viewfinder Bottom Instrumentation Readout */}
          <div
            data-testid="hero-bottom-telemetry"
            className={`relative z-10 flex items-center justify-between font-mono text-[9px] sm:text-[11px] tracking-hud uppercase text-gray-500 transition-opacity duration-500 ${
              awakeningStep >= 4 ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <div className="flex items-center space-x-3 bg-black/60 px-2 py-1 border border-gray-800/80">
              <span>ISO 400</span>
              <span className="text-gray-700">|</span>
              <span>1/250S</span>
              <span className="text-gray-700">|</span>
              <span>F/1.8</span>
            </div>

            <div className="flex items-center space-x-3 bg-black/60 px-2 py-1 border border-gray-800/80">
              <span>35MM PRIME</span>
              <span className="text-gray-700">|</span>
              <span className="text-gray-400 font-bold">RAW+GL</span>
            </div>
          </div>
        </div>

        {/* Subtle Scroll Down Prompt */}
        <div
          data-testid="hero-scroll-prompt"
          className="mt-6 flex flex-col items-center text-gray-600 font-mono text-[9px] tracking-hud uppercase transition-opacity duration-700"
        >
          <span>SCROLL TO EXPLORE INSTRUMENT</span>
          <span className="animate-bounce mt-1">↓</span>
        </div>
      </section>

      {/* ── 4. SECTION 2: PHOTO MODE DISCOVERY INSTRUMENT ───────────── */}
      <section
        id="modes"
        data-testid="modes-section"
        className="relative min-h-screen w-full max-w-7xl mx-auto py-20 px-4 sm:px-8 flex flex-col justify-center border-t border-gray-900"
      >
        {/* Section Header */}
        <div className="mb-10 flex flex-col sm:flex-row sm:items-end justify-between border-b border-gray-800 pb-4">
          <div>
            <div className="flex items-center space-x-2 font-mono text-xs tracking-hud uppercase text-[#E8492A] mb-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#E8492A]" />
              <span>PHOTO MODES // 08 PRESETS</span>
            </div>
            <h3 className="font-mono text-xl sm:text-3xl font-extrabold tracking-wider uppercase text-[#F5F5F0]">
              ANALOG & COMPUTATIONAL SENSORS
            </h3>
          </div>
          <p className="font-mono text-[11px] tracking-hud uppercase text-gray-500 mt-2 sm:mt-0">
            CLICK ANY MODE TO LAUNCH CAMERA DIRECTLY
          </p>
        </div>

        {/* Mode Selector Strip / Grid */}
        <div
          data-testid="modes-grid"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-8"
        >
          {LANDING_MODES.map((mode) => {
            const isSelected = selectedModeId === mode.id;
            return (
              <div
                key={mode.id}
                onClick={() => setSelectedModeId(mode.id)}
                data-testid={`mode-card-${mode.id}`}
                className={`group relative p-4 border transition-all duration-150 cursor-pointer flex flex-col justify-between min-h-[160px] ${
                  isSelected
                    ? 'bg-gray-900/90 border-gray-300 shadow-scrim'
                    : 'bg-black/60 border-gray-800/80 hover:border-gray-600 hover:bg-gray-950'
                }`}
              >
                {/* Mode Top Info */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-[10px] tracking-hud uppercase text-gray-400">
                      {mode.category}
                    </span>
                    <span
                      className={`font-mono text-[9px] px-1.5 py-0.5 border ${
                        isSelected
                          ? 'bg-white text-black border-white font-bold'
                          : 'text-gray-500 border-gray-800'
                      }`}
                    >
                      {mode.id.toUpperCase()}
                    </span>
                  </div>

                  <h4 className="font-mono text-lg font-bold tracking-wider text-[#F5F5F0] group-hover:text-white mb-1">
                    {mode.name}
                  </h4>
                  <p className="font-mono text-[11px] tracking-wide text-gray-400 leading-snug">
                    {mode.tagline}
                  </p>
                </div>

                {/* Mode Bottom Action / Telemetry */}
                <div className="mt-4 pt-2 border-t border-gray-800/60 flex items-center justify-between font-mono text-[9px] tracking-hud uppercase text-gray-500">
                  <span>{mode.meta}</span>
                  <span className="text-[#E8492A] opacity-0 group-hover:opacity-100 transition-opacity font-bold">
                    SELECT →
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Selected Mode Detailed Stage & Direct Launch CTA */}
        <div
          data-testid="mode-detail-stage"
          className="p-6 sm:p-8 bg-gray-950/90 border border-gray-800 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
        >
          <div className="max-w-2xl">
            <div className="flex items-center space-x-2 font-mono text-[10px] tracking-hud uppercase text-gray-500 mb-1">
              <span>SELECTED PRESET</span>
              <span>//</span>
              <span className="text-white font-bold">{selectedMode.shortLabel}</span>
            </div>
            <h4 className="font-mono text-2xl font-bold tracking-wide text-[#F5F5F0] uppercase mb-2">
              {selectedMode.name} — {selectedMode.tagline}
            </h4>
            <p className="font-mono text-xs sm:text-sm tracking-wide text-gray-300 leading-relaxed mb-2">
              {selectedMode.description}
            </p>
            <div className="font-mono text-[10px] tracking-hud uppercase text-gray-500">
              METADATA: {selectedMode.meta}
            </div>
          </div>

          {/* Direct Camera Launch with Pre-selected Mode */}
          <button
            type="button"
            onClick={() => handleEnterCamera(selectedMode.id)}
            data-testid="enter-with-selected-mode-btn"
            aria-label={`Enter Camera with ${selectedMode.name}`}
            className="w-full md:w-auto px-6 py-3 min-h-[48px] flex items-center justify-center space-x-3 font-mono text-xs sm:text-sm tracking-widest uppercase bg-[#F5F5F0] text-[#0A0A0A] font-black border border-[#F5F5F0] hover:bg-white hover:border-white transition-all cursor-pointer shadow-scrim outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap"
          >
            <span className="w-2 h-2 rounded-full bg-[#E8492A]" />
            <span>ENTER WITH {selectedMode.name}</span>
          </button>
        </div>
      </section>

      {/* ── 5. SECTION 3: DARKROOM ARCHIVE / GALLERY ───────────────── */}
      <section
        id="gallery"
        data-testid="gallery-section"
        className="relative min-h-[80vh] w-full max-w-7xl mx-auto py-20 px-4 sm:px-8 flex flex-col justify-center border-t border-gray-900"
      >
        <div className="mb-8 border-b border-gray-800 pb-4 flex flex-col sm:flex-row sm:items-end justify-between">
          <div>
            <div className="flex items-center space-x-2 font-mono text-xs tracking-hud uppercase text-[#E8492A] mb-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#E8492A]" />
              <span>DARKROOM ARCHIVE</span>
            </div>
            <h3 className="font-mono text-xl sm:text-3xl font-extrabold tracking-wider uppercase text-[#F5F5F0]">
              MONOCHROME & ANALOG FRAMES
            </h3>
          </div>
          <p className="font-mono text-[11px] tracking-hud uppercase text-gray-500 mt-2 sm:mt-0">
            LOCAL STORAGE · NON-DESTRUCTIVE RECTIFY
          </p>
        </div>

        {/* Gallery Preview Grid */}
        <div
          data-testid="landing-gallery-grid"
          className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-8"
        >
          {[
            { tag: 'HC NOIR', ratio: '4:3', iso: 'ISO 800', date: 'FRAME #0412' },
            { tag: '1-BIT RAW', ratio: '1:1', iso: 'BAYER 4X4', date: 'FRAME #0413' },
            { tag: 'CRT RETRO', ratio: '16:9', iso: 'P43 PHOSPHOR', date: 'FRAME #0414' },
            { tag: 'CYANOTYPE', ratio: '4:3', iso: 'SOLAR DYE', date: 'FRAME #0415' },
          ].map((item, idx) => (
            <div
              key={idx}
              data-testid={`gallery-frame-${idx}`}
              className="relative aspect-square bg-neutral-900/90 border border-gray-800 p-3 flex flex-col justify-between group hover:border-gray-600 transition-colors"
            >
              <div className="flex items-center justify-between font-mono text-[9px] text-gray-400">
                <span>{item.tag}</span>
                <span>{item.ratio}</span>
              </div>

              {/* Synthetic Visual Grain Canvas */}
              <div className="absolute inset-4 border border-gray-800/60 bg-black/40 flex items-center justify-center pointer-events-none">
                <span className="font-mono text-[10px] text-gray-600 tracking-hud">{item.date}</span>
              </div>

              <div className="relative z-10 flex items-center justify-between font-mono text-[9px] text-gray-500">
                <span>{item.iso}</span>
                <span className="text-[#E8492A] opacity-0 group-hover:opacity-100 transition-opacity">●</span>
              </div>
            </div>
          ))}
        </div>

        {/* Footer Entry Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-6 bg-black/80 border border-gray-800">
          <div className="font-mono text-xs tracking-hud uppercase text-gray-400 text-center sm:text-left">
            <span>AWWCAM // READY TO SHOOT. ZERO LATENCY WEBGL2 PIPELINE.</span>
          </div>
          <button
            type="button"
            onClick={() => handleEnterCamera()}
            data-testid="gallery-launch-camera-btn"
            aria-label="Launch Camera from Archive"
            className="px-6 py-2.5 min-h-[44px] font-mono text-xs tracking-widest uppercase bg-[#F5F5F0] text-[#0A0A0A] font-bold border border-[#F5F5F0] hover:bg-white transition-all cursor-pointer shadow-scrim"
          >
            LAUNCH CAMERA →
          </button>
        </div>
      </section>

      {/* ── 6. FOOTER ─────────────────────────────────────────────── */}
      <footer className="w-full border-t border-gray-900 py-8 px-4 sm:px-8 font-mono text-[10px] tracking-hud uppercase text-gray-600 flex flex-col sm:flex-row items-center justify-between gap-2">
        <div>AWWCAM // REAL-TIME DIGITAL CAMERA INSTRUMENT</div>
        <div>PRECISION SHADERS · 60FPS · NO TRACKING</div>
      </footer>
    </div>
  );
};
