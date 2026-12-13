import { useState, type FC } from 'react';
import { useDigicamStore } from '../../stores/digicamStore';
import { DigicamProfile } from '../../digicams/types';

export interface DigicamSettingsPanelProps {
  profile: DigicamProfile;
  className?: string;
}

export const DigicamSettingsPanel: FC<DigicamSettingsPanelProps> = ({ profile, className = '' }) => {
  const { digicamSettings, setDigicamSetting, resetDigicamSettings } = useDigicamStore();
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);

  // Format today's date in vintage orange LCD style (e.g. '03 11 '26)
  const today = new Date();
  const yy = String(today.getFullYear()).slice(-2);
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  const dateFormatted = `'${yy} ${mm} ${dd}`;

  return (
    <div
      data-testid="digicam-settings-panel"
      className={`mt-2 p-3 bg-[#0D0D0D] border-t border-b border-white/10 select-none animate-in fade-in duration-200 ${className}`}
    >
      <div className="flex items-center justify-between mb-3 pb-1 border-b border-white/5">
        <span className="font-mono text-[9px] font-bold text-gray-300 tracking-wider uppercase">
          {profile.name} // CALIBRATION
        </span>
        <button
          type="button"
          onClick={resetDigicamSettings}
          data-testid="reset-digicam-settings-btn"
          className="font-mono text-[8px] text-gray-500 hover:text-white uppercase tracking-widest px-1.5 py-0.5 rounded border border-transparent hover:border-white/10 transition-colors"
        >
          RESET
        </button>
      </div>

      <div className="space-y-2.5">
        {/* 0. FILM STRENGTH */}
        <div className="space-y-1">
          <div className="flex items-center justify-between font-mono text-[9px]">
            <span className="text-gray-400 uppercase tracking-wider">Film Strength</span>
            <span className="text-[#E8492A] font-tabular">
              {Math.round((digicamSettings.filmStrength ?? profile.defaultStrength ?? 1.0) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={digicamSettings.filmStrength ?? profile.defaultStrength ?? 1.0}
            onChange={(e) => setDigicamSetting('filmStrength', parseFloat(e.target.value))}
            data-testid="digicam-setting-strength"
            aria-label="Film Strength"
            className="w-full h-1 bg-neutral-800 rounded appearance-none cursor-pointer accent-[#E8492A]"
          />
        </div>

        {/* 1. COLOR RESPONSE */}
        <div className="space-y-1">
          <div className="flex items-center justify-between font-mono text-[9px]">
            <span className="text-gray-400 uppercase tracking-wider">Color Response</span>
            <span className="text-[#E8492A] font-tabular">{Math.round(digicamSettings.color * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={2}
            step={0.05}
            value={digicamSettings.color}
            onChange={(e) => setDigicamSetting('color', parseFloat(e.target.value))}
            data-testid="digicam-setting-color"
            aria-label="Color Response"
            className="w-full h-1 bg-neutral-800 rounded appearance-none cursor-pointer accent-[#E8492A]"
          />
        </div>

        {/* 2. SHARPNESS */}
        <div className="space-y-1">
          <div className="flex items-center justify-between font-mono text-[9px]">
            <span className="text-gray-400 uppercase tracking-wider">Sharpness</span>
            <span className="text-[#E8492A] font-tabular">{Math.round(digicamSettings.sharpness * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={digicamSettings.sharpness}
            onChange={(e) => setDigicamSetting('sharpness', parseFloat(e.target.value))}
            data-testid="digicam-setting-sharpness"
            aria-label="Sharpness"
            className="w-full h-1 bg-neutral-800 rounded appearance-none cursor-pointer accent-[#E8492A]"
          />
        </div>

        {/* 3. SENSOR NOISE */}
        <div className="space-y-1">
          <div className="flex items-center justify-between font-mono text-[9px]">
            <span className="text-gray-400 uppercase tracking-wider">Noise (CCD Grain)</span>
            <span className="text-[#E8492A] font-tabular">{Math.round(digicamSettings.noise * 200)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={0.5}
            step={0.01}
            value={digicamSettings.noise}
            onChange={(e) => setDigicamSetting('noise', parseFloat(e.target.value))}
            data-testid="digicam-setting-noise"
            aria-label="Noise"
            className="w-full h-1 bg-neutral-800 rounded appearance-none cursor-pointer accent-[#E8492A]"
          />
        </div>

        {/* 4. EXPOSURE RESPONSE */}
        <div className="space-y-1">
          <div className="flex items-center justify-between font-mono text-[9px]">
            <span className="text-gray-400 uppercase tracking-wider">Exposure Response</span>
            <span className="text-[#E8492A] font-tabular">
              {digicamSettings.exposureResponse >= 1.0 ? `+${digicamSettings.exposureResponse.toFixed(2)}` : digicamSettings.exposureResponse.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={1.5}
            step={0.05}
            value={digicamSettings.exposureResponse}
            onChange={(e) => setDigicamSetting('exposureResponse', parseFloat(e.target.value))}
            data-testid="digicam-setting-exposure"
            aria-label="Exposure Response"
            className="w-full h-1 bg-neutral-800 rounded appearance-none cursor-pointer accent-[#E8492A]"
          />
        </div>

        {/* 5. FLASH SIMULATION */}
        <div className="space-y-1">
          <div className="flex items-center justify-between font-mono text-[9px]">
            <span className="text-gray-400 uppercase tracking-wider">Flash Simulation</span>
            <span className="text-[#E8492A] font-tabular">{Math.round(digicamSettings.flashSimulation * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={digicamSettings.flashSimulation}
            onChange={(e) => setDigicamSetting('flashSimulation', parseFloat(e.target.value))}
            data-testid="digicam-setting-flash"
            aria-label="Flash Simulation"
            className="w-full h-1 bg-neutral-800 rounded appearance-none cursor-pointer accent-[#E8492A]"
          />
        </div>

        {/* 6. DATE STAMP TOGGLE */}
        <div className="pt-1.5 flex items-center justify-between border-t border-white/5">
          <div className="flex flex-col">
            <span className="font-mono text-[9px] text-gray-400 uppercase tracking-wider">
              Date Stamp
            </span>
            <span className="font-mono text-[8px] text-amber-500/90 font-bold tracking-widest">
              {dateFormatted}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setDigicamSetting('dateStamp', !digicamSettings.dateStamp)}
            data-testid="digicam-setting-datestamp-toggle"
            role="switch"
            aria-checked={digicamSettings.dateStamp}
            aria-label="Toggle Date Stamp"
            className={`px-2.5 py-1 rounded font-mono text-[9px] tracking-wider font-bold transition-all border cursor-pointer ${
              digicamSettings.dateStamp
                ? 'bg-[#E8492A]/20 text-[#E8492A] border-[#E8492A]/50 shadow-sm'
                : 'bg-neutral-900 text-gray-500 border-neutral-800 hover:text-gray-300'
            }`}
          >
            {digicamSettings.dateStamp ? 'ON' : 'OFF'}
          </button>
        </div>

        {/* 7. ADVANCED ACCORDION DISCLOSURE */}
        <div className="pt-2 border-t border-white/5">
          <button
            type="button"
            onClick={() => setIsAdvancedOpen(!isAdvancedOpen)}
            data-testid="digicam-advanced-toggle-btn"
            aria-expanded={isAdvancedOpen}
            className="w-full flex items-center justify-between py-1 text-left font-mono text-[9px] text-gray-400 hover:text-white uppercase tracking-wider transition-colors cursor-pointer"
          >
            <span>{isAdvancedOpen ? '[-] ADVANCED' : '[+] ADVANCED'}</span>
            <span className="text-[8px] text-gray-600">OPTICAL SENSOR</span>
          </button>

          {isAdvancedOpen && (
            <div data-testid="digicam-advanced-panel" className="mt-2 space-y-2.5 pl-1 border-l-2 border-neutral-800">
              {/* Lens Distortion */}
              <div className="space-y-1">
                <div className="flex items-center justify-between font-mono text-[8px]">
                  <span className="text-gray-400 uppercase">Barrel Distortion</span>
                  <span className="text-[#E8492A]">{Math.round((digicamSettings.lensDistortion || 0) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.1}
                  step={0.01}
                  value={digicamSettings.lensDistortion || 0}
                  onChange={(e) => setDigicamSetting('lensDistortion', parseFloat(e.target.value))}
                  data-testid="digicam-setting-distortion"
                  className="w-full h-1 bg-neutral-800 rounded appearance-none cursor-pointer accent-[#E8492A]"
                />
              </div>

              {/* Chromatic Aberration */}
              <div className="space-y-1">
                <div className="flex items-center justify-between font-mono text-[8px]">
                  <span className="text-gray-400 uppercase">Chromatic Fringe</span>
                  <span className="text-[#E8492A]">{Math.round((digicamSettings.chromaticAberration || 0) * 1000)}‰</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.01}
                  step={0.001}
                  value={digicamSettings.chromaticAberration || 0}
                  onChange={(e) => setDigicamSetting('chromaticAberration', parseFloat(e.target.value))}
                  data-testid="digicam-setting-aberration"
                  className="w-full h-1 bg-neutral-800 rounded appearance-none cursor-pointer accent-[#E8492A]"
                />
              </div>

              {/* JPEG Artifacts */}
              <div className="space-y-1">
                <div className="flex items-center justify-between font-mono text-[8px]">
                  <span className="text-gray-400 uppercase">JPEG Compression</span>
                  <span className="text-[#E8492A]">{Math.round((digicamSettings.jpegStrength || 0) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={digicamSettings.jpegStrength || 0}
                  onChange={(e) => setDigicamSetting('jpegStrength', parseFloat(e.target.value))}
                  data-testid="digicam-setting-jpeg"
                  className="w-full h-1 bg-neutral-800 rounded appearance-none cursor-pointer accent-[#E8492A]"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
