import { useState, type FC } from 'react';
import { useFrameStore } from '../../stores/frameStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { FRAME_REGISTRY, GUIDES_REGISTRY, getFrameDefinition } from '../../frames/frameRegistry';
import type { DateStampFormat } from '../../types/frame';

const COLOR_PRESETS = [
  { name: 'Pure White', hex: '#FFFFFF' },
  { name: 'Archival Cream', hex: '#F8F6F0' },
  { name: 'Warm Paper', hex: '#FAF9F6' },
  { name: 'Dark Slate', hex: '#2A2A2A' },
  { name: 'Obsidian Black', hex: '#0A0A0A' },
  { name: 'Awwcam Red', hex: '#E8492A' },
  { name: 'Kodak Gold', hex: '#D4A017' },
];

export const FrameSelectorPanel: FC = () => {
  const [activeTab, setActiveTab] = useState<'frames' | 'guides'>('frames');
  const { settings, setFrameId, updateSettings, setActiveGuideId, setBakeGuideIntoExport, resetSettings } = useFrameStore();
  const { activeDigicamId } = useDigicamStore();

  const currentDef = getFrameDefinition(settings.frameId);
  const supported = currentDef.supportedControls;

  return (
    <div
      data-testid="frame-selector-panel"
      className="flex flex-col h-full overflow-y-auto px-4 py-3 select-none text-[#F5F5F0] space-y-4 font-mono text-xs"
    >
      {/* ── TOP SECTION TABS: FRAMES vs GUIDES ── */}
      <div className="flex border-b border-white/10 pb-2.5 gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab('frames')}
          data-testid="tab-frames"
          className={`flex-1 py-1.5 px-3 rounded-md text-center transition-all duration-150 font-bold tracking-wider cursor-pointer ${
            activeTab === 'frames'
              ? 'bg-white/15 text-white border border-white/20 shadow-sm'
              : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
          }`}
        >
          FRAMES ({FRAME_REGISTRY.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('guides')}
          data-testid="tab-guides"
          className={`flex-1 py-1.5 px-3 rounded-md text-center transition-all duration-150 font-bold tracking-wider cursor-pointer ${
            activeTab === 'guides'
              ? 'bg-white/15 text-white border border-white/20 shadow-sm'
              : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
          }`}
        >
          GUIDES ({GUIDES_REGISTRY.length - 1})
        </button>
      </div>

      {/* ── TAB 1: FRAME STYLES COLLECTION ── */}
      {activeTab === 'frames' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider text-gray-400">
              Photographic Frame Styles
            </span>
            <button
              type="button"
              onClick={resetSettings}
              data-testid="frame-reset-btn"
              className="text-[9px] text-gray-400 hover:text-amber-300 underline tracking-wider cursor-pointer uppercase"
            >
              Reset to Defaults
            </button>
          </div>

          {/* ── COMPACT DISTINCTIVE FRAME GRID ── */}
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Select photographic frame">
            {FRAME_REGISTRY.map((frame) => {
              const isSelected = settings.frameId === frame.id;
              return (
                <button
                  key={frame.id}
                  type="button"
                  onClick={() => setFrameId(frame.id)}
                  data-testid={`frame-item-${frame.id}`}
                  aria-checked={isSelected}
                  role="radio"
                  className={`group relative flex flex-col items-center justify-between p-2 rounded-xl border transition-all duration-150 cursor-pointer text-left ${
                    isSelected
                      ? 'border-amber-400 bg-amber-500/10 shadow-[0_0_12px_rgba(251,191,36,0.15)] text-white'
                      : 'border-white/10 hover:border-white/25 bg-white/5 hover:bg-white/10 text-gray-300'
                  }`}
                >
                  {/* Miniature Visual Aspect Preview Representation */}
                  <div className="w-full h-11 mb-2 rounded bg-neutral-900 flex items-center justify-center p-1 overflow-hidden relative border border-white/5">
                    {/* Miniature representation based on frame type */}
                    {frame.id === 'clean_border' && (
                      <div className="w-10 h-7 border-2 border-neutral-200 bg-neutral-800" />
                    )}
                    {frame.id === 'instant_print' && (
                      <div className="w-8 h-9 bg-neutral-100 flex flex-col justify-between p-0.5 shadow">
                        <div className="w-full h-5.5 bg-neutral-800" />
                        <div className="w-3 h-0.5 bg-neutral-400 mx-auto mb-0.5" />
                      </div>
                    )}
                    {frame.id === 'digicam_date' && (
                      <div className="w-10 h-7 bg-neutral-800 relative flex items-end justify-end p-0.5">
                        <span className="text-[5px] text-[#FF8500] font-mono leading-none tracking-tighter">
                          '03 11 09
                        </span>
                      </div>
                    )}
                    {frame.id === 'negative_35mm' && (
                      <div className="w-10 h-7 bg-black flex flex-col justify-between p-0.5">
                        <div className="flex justify-between px-0.5">
                          <div className="w-1 h-0.5 bg-neutral-700" />
                          <div className="w-1 h-0.5 bg-neutral-700" />
                          <div className="w-1 h-0.5 bg-neutral-700" />
                        </div>
                        <div className="w-full h-3 bg-neutral-800" />
                        <div className="flex justify-between px-0.5">
                          <div className="w-1 h-0.5 bg-neutral-700" />
                          <div className="w-1 h-0.5 bg-neutral-700" />
                          <div className="w-1 h-0.5 bg-neutral-700" />
                        </div>
                      </div>
                    )}
                    {frame.id === 'medium_format_120' && (
                      <div className="w-7 h-7 bg-neutral-950 border border-neutral-700 flex items-center justify-center">
                        <div className="w-5 h-5 bg-neutral-800" />
                      </div>
                    )}
                    {frame.id === 'cinema_matte' && (
                      <div className="w-11 h-6 bg-black flex flex-col justify-between">
                        <div className="h-1 bg-black" />
                        <div className="h-4 bg-neutral-800 border-x border-neutral-700" />
                        <div className="h-1 bg-black" />
                      </div>
                    )}
                    {frame.id === 'gallery_print' && (
                      <div className="w-9 h-8 bg-[#FAF9F6] p-1 flex items-center justify-center shadow-sm">
                        <div className="w-5 h-4 bg-neutral-800" />
                      </div>
                    )}
                    {frame.id === 'contact_sheet' && (
                      <div className="w-10 h-7 bg-neutral-950 relative border border-neutral-800">
                        <div className="absolute top-0.5 left-0.5 w-1.5 h-1.5 border-t border-l border-red-500" />
                        <div className="absolute bottom-0.5 right-0.5 w-1.5 h-1.5 border-b border-r border-red-500" />
                      </div>
                    )}
                    {frame.id === 'viewfinder_corners' && (
                      <div className="w-10 h-7 bg-neutral-900 relative">
                        <div className="absolute top-0.5 left-0.5 w-1.5 h-1.5 border-t border-l border-amber-400" />
                        <div className="absolute top-0.5 right-0.5 w-1.5 h-1.5 border-t border-r border-amber-400" />
                        <div className="absolute bottom-0.5 left-0.5 w-1.5 h-1.5 border-b border-l border-amber-400" />
                        <div className="absolute bottom-0.5 right-0.5 w-1.5 h-1.5 border-b border-r border-amber-400" />
                      </div>
                    )}
                    {frame.id === 'minimal_white' && (
                      <div className="w-10 h-7 border border-white bg-neutral-800" />
                    )}
                    {frame.id === 'minimal_black' && (
                      <div className="w-10 h-7 border border-neutral-950 bg-neutral-800" />
                    )}
                    {frame.id === 'none' && (
                      <div className="w-10 h-7 bg-neutral-800 flex items-center justify-center text-neutral-500 text-[8px]">
                        CLEAN
                      </div>
                    )}

                    {/* Active Selected Check Badge */}
                    {isSelected && (
                      <div className="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 flex items-center justify-center shadow">
                        <svg className="w-2 h-2 text-black" viewBox="0 0 12 12" fill="currentColor">
                          <path d="M10 3L4.5 8.5 2 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                        </svg>
                      </div>
                    )}
                  </div>

                  <span className="text-[10px] font-bold tracking-tight truncate w-full">
                    {frame.name}
                  </span>
                  <span className="text-[8px] text-gray-500 uppercase tracking-widest mt-0.5">
                    {frame.category}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Description of active frame */}
          <div className="p-2.5 rounded-lg bg-white/5 border border-white/10 text-[10px] text-gray-300">
            <span className="font-bold text-amber-300 uppercase tracking-wide mr-1.5">
              [{currentDef.shortLabel}]
            </span>
            {currentDef.description}
          </div>

          {/* ── CONTEXTUAL ADJUSTMENTS (ONLY RELEVANT CONTROLS SHOWN) ── */}
          {settings.frameId !== 'none' && (
            <div className="space-y-3.5 pt-2 border-t border-white/10">
              <span className="text-[10px] uppercase tracking-wider text-amber-300 font-bold block">
                Custom Adjustments
              </span>

              {/* 1. BORDER WIDTH */}
              {supported.borderWidth && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-gray-300">Border Width</span>
                    <span className="text-amber-300">{settings.borderWidth}%</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="15"
                    step="1"
                    value={settings.borderWidth}
                    onChange={(e) => updateSettings({ borderWidth: Number(e.target.value) })}
                    data-testid="frame-border-width-slider"
                    aria-label="Border Width"
                    className="w-full accent-amber-400 cursor-pointer h-1.5 bg-neutral-700 rounded-lg"
                  />
                </div>
              )}

              {/* 2. BORDER COLOR */}
              {supported.borderColor && (
                <div className="space-y-2">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-gray-300">Border Color</span>
                    <span className="text-gray-400 font-mono uppercase">{settings.borderColor}</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {COLOR_PRESETS.map((color) => (
                      <button
                        key={color.hex}
                        type="button"
                        onClick={() => updateSettings({ borderColor: color.hex })}
                        title={color.name}
                        data-testid={`color-preset-${color.hex.replace('#', '')}`}
                        className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                          settings.borderColor.toUpperCase() === color.hex.toUpperCase()
                            ? 'scale-125 border-amber-400 shadow-md ring-2 ring-amber-400/30'
                            : 'border-white/30 hover:scale-110'
                        }`}
                        style={{ backgroundColor: color.hex }}
                      />
                    ))}
                    <label className="relative flex items-center justify-center w-5 h-5 rounded-full border border-white/30 bg-neutral-800 cursor-pointer hover:border-white">
                      <input
                        type="color"
                        value={settings.borderColor.startsWith('#') ? settings.borderColor : '#FFFFFF'}
                        onChange={(e) => updateSettings({ borderColor: e.target.value })}
                        data-testid="frame-color-picker"
                        aria-label="Custom Border Color"
                        className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                      />
                      <span className="text-[8px] text-gray-300">+</span>
                    </label>
                  </div>
                </div>
              )}

              {/* 3. INNER PADDING */}
              {supported.innerPadding && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-gray-300">Inner Matte Padding</span>
                    <span className="text-amber-300">{settings.innerPadding}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    step="1"
                    value={settings.innerPadding}
                    onChange={(e) => updateSettings({ innerPadding: Number(e.target.value) })}
                    data-testid="frame-inner-padding-slider"
                    aria-label="Inner Padding"
                    className="w-full accent-amber-400 cursor-pointer h-1.5 bg-neutral-700 rounded-lg"
                  />
                </div>
              )}

              {/* 4. CORNER RADIUS */}
              {supported.cornerRadius && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-gray-300">Rounded Corners</span>
                    <span className="text-amber-300">{settings.cornerRadius}px</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="24"
                    step="2"
                    value={settings.cornerRadius}
                    onChange={(e) => updateSettings({ cornerRadius: Number(e.target.value) })}
                    data-testid="frame-corner-radius-slider"
                    aria-label="Corner Radius"
                    className="w-full accent-amber-400 cursor-pointer h-1.5 bg-neutral-700 rounded-lg"
                  />
                </div>
              )}

              {/* 5. CAPTION TEXT */}
              {supported.caption && (
                <div className="space-y-1">
                  <span className="text-[10px] text-gray-300 block">Handwritten Caption</span>
                  <input
                    type="text"
                    maxLength={40}
                    placeholder="Enter custom photo note…"
                    value={settings.caption}
                    onChange={(e) => updateSettings({ caption: e.target.value })}
                    data-testid="frame-caption-input"
                    aria-label="Frame Caption"
                    className="w-full px-2.5 py-1.5 rounded bg-neutral-900 border border-white/20 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
              )}

              {/* 6. DIGICAM DATE & TIME STAMP */}
              {(supported.dateStamp || supported.timeStamp) && (
                <div className="space-y-2 p-2.5 rounded-lg bg-neutral-900/60 border border-white/10">
                  <span className="text-[10px] uppercase font-bold text-amber-300 tracking-wider block">
                    Digital LCD Stamp
                  </span>

                  {supported.dateStamp && (
                    <label className="flex items-center justify-between text-[10px] text-gray-300 cursor-pointer">
                      <span>Display Date Stamp</span>
                      <input
                        type="checkbox"
                        checked={settings.showDate}
                        onChange={(e) => updateSettings({ showDate: e.target.checked })}
                        data-testid="frame-show-date-toggle"
                        className="accent-amber-400 w-3.5 h-3.5 cursor-pointer"
                      />
                    </label>
                  )}

                  {supported.timeStamp && (
                    <label className="flex items-center justify-between text-[10px] text-gray-300 cursor-pointer">
                      <span>Display Time Stamp</span>
                      <input
                        type="checkbox"
                        checked={settings.showTime}
                        onChange={(e) => updateSettings({ showTime: e.target.checked })}
                        data-testid="frame-show-time-toggle"
                        className="accent-amber-400 w-3.5 h-3.5 cursor-pointer"
                      />
                    </label>
                  )}

                  {supported.dateStamp && settings.showDate && (
                    <div className="pt-1">
                      <span className="text-[9px] text-gray-400 block mb-1">Stamp Format</span>
                      <div className="flex gap-1.5">
                        {(['date_only', 'date_and_time', 'time_only'] as DateStampFormat[]).map((fmt) => (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => updateSettings({ dateStampFormat: fmt })}
                            data-testid={`date-format-${fmt}`}
                            className={`flex-1 py-1 rounded text-[8px] uppercase tracking-tighter cursor-pointer ${
                              settings.dateStampFormat === fmt
                                ? 'bg-amber-400 text-black font-bold'
                                : 'bg-neutral-800 text-gray-400 hover:text-white'
                            }`}
                          >
                            {fmt.replace(/_/g, ' ')}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 7. CAMERA PROFILE LABEL */}
              {supported.cameraLabel && (
                <div className="space-y-1.5 p-2.5 rounded-lg bg-neutral-900/60 border border-white/10">
                  <label className="flex items-center justify-between text-[10px] text-gray-300 cursor-pointer">
                    <span className="uppercase font-bold text-amber-300">Awwcam Profile Label</span>
                    <input
                      type="checkbox"
                      checked={settings.showCameraLabel}
                      onChange={(e) => updateSettings({ showCameraLabel: e.target.checked })}
                      data-testid="frame-show-label-toggle"
                      className="accent-amber-400 w-3.5 h-3.5 cursor-pointer"
                    />
                  </label>
                  {settings.showCameraLabel && (
                    <input
                      type="text"
                      maxLength={30}
                      placeholder={activeDigicamId ? `AWWCAM ${activeDigicamId.toUpperCase()}` : 'AWWCAM CCD-03'}
                      value={settings.cameraLabel}
                      onChange={(e) => updateSettings({ cameraLabel: e.target.value })}
                      data-testid="frame-camera-label-input"
                      aria-label="Awwcam Camera Label"
                      className="w-full px-2 py-1 rounded bg-neutral-900 border border-white/20 text-xs text-amber-300 font-mono tracking-wider focus:outline-none focus:border-amber-400 uppercase"
                    />
                  )}
                </div>
              )}

              {/* 8. FILM / REBATE MARKINGS */}
              {supported.markings && (
                <label className="flex items-center justify-between text-[10px] text-gray-300 cursor-pointer">
                  <span>Film Sprockets & DX Edge Codes</span>
                  <input
                    type="checkbox"
                    checked={settings.showMarkings}
                    onChange={(e) => updateSettings({ showMarkings: e.target.checked })}
                    data-testid="frame-show-markings-toggle"
                    className="accent-amber-400 w-3.5 h-3.5 cursor-pointer"
                  />
                </label>
              )}

              {/* 9. FRAME OPACITY */}
              {supported.opacity && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-gray-300">Frame Opacity</span>
                    <span className="text-amber-300">{Math.round(settings.frameOpacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.2"
                    max="1.0"
                    step="0.05"
                    value={settings.frameOpacity}
                    onChange={(e) => updateSettings({ frameOpacity: Number(e.target.value) })}
                    data-testid="frame-opacity-slider"
                    aria-label="Frame Opacity"
                    className="w-full accent-amber-400 cursor-pointer h-1.5 bg-neutral-700 rounded-lg"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: VIEWFINDER GUIDES ── */}
      {activeTab === 'guides' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider text-gray-400">
              Viewfinder Composition Guides
            </span>
            <button
              type="button"
              onClick={() => setActiveGuideId('none')}
              data-testid="guides-turn-off-btn"
              className="text-[9px] text-gray-400 hover:text-amber-300 underline tracking-wider cursor-pointer uppercase"
            >
              Clear Guides
            </button>
          </div>

          {/* Guide items */}
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Select viewfinder guide">
            {GUIDES_REGISTRY.map((guide) => {
              const isSelected = settings.activeGuideId === guide.id;
              return (
                <button
                  key={guide.id}
                  type="button"
                  onClick={() => setActiveGuideId(guide.id)}
                  data-testid={`guide-item-${guide.id}`}
                  aria-checked={isSelected}
                  role="radio"
                  className={`flex flex-col p-2.5 rounded-xl border text-left transition-all duration-150 cursor-pointer ${
                    isSelected
                      ? 'border-amber-400 bg-amber-500/10 shadow-[0_0_12px_rgba(251,191,36,0.15)] text-white'
                      : 'border-white/10 hover:border-white/25 bg-white/5 hover:bg-white/10 text-gray-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-[10px] tracking-tight">{guide.name}</span>
                    {isSelected && (
                      <span className="w-2 h-2 rounded-full bg-amber-400 shadow" />
                    )}
                  </div>
                  <span className="text-[8px] text-gray-400 leading-tight">
                    {guide.description}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Golden spiral orientation controls when active */}
          {settings.activeGuideId === 'golden_spiral' && (
            <div className="p-3 rounded-xl bg-neutral-900 border border-white/15 space-y-2">
              <span className="text-[10px] font-bold text-amber-300 uppercase tracking-wide block">
                Golden Spiral Origin Corner
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {(['tl', 'tr', 'bl', 'br'] as const).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => updateSettings({ spiralDirection: dir })}
                    data-testid={`spiral-dir-${dir}`}
                    className={`py-1.5 rounded text-[9px] font-bold uppercase transition-all cursor-pointer ${
                      settings.spiralDirection === dir
                        ? 'bg-amber-400 text-black shadow'
                        : 'bg-neutral-800 text-gray-400 hover:text-white'
                    }`}
                  >
                    {dir.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Viewfinder Guide Composition Notice */}
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[9px] text-amber-200 leading-relaxed">
            <span className="font-bold uppercase tracking-wider block mb-1">Composition Assistance:</span>
            Viewfinder guides assist your live framing and composition. They are NOT baked into captured photographs unless you explicitly enable the print overlay option below.
          </div>

          {/* Bake Guide into Print Overlay Toggle */}
          <div className="p-3 rounded-xl bg-neutral-900 border border-white/15">
            <label className="flex items-center justify-between text-[10px] text-gray-300 cursor-pointer">
              <div>
                <span className="font-bold text-white block">Bake Guide into Print</span>
                <span className="text-[8px] text-gray-400">Include composition grid overlay on export</span>
              </div>
              <input
                type="checkbox"
                checked={settings.bakeGuideIntoExport}
                onChange={(e) => setBakeGuideIntoExport(e.target.checked)}
                data-testid="bake-guide-toggle"
                className="accent-amber-400 w-4 h-4 cursor-pointer"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
