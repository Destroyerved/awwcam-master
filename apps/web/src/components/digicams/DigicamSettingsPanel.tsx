import { useState, type FC } from 'react';
import { useDigicamStore } from '../../stores/digicamStore';
import { DigicamProfile } from '../../digicams/types';
import { formatDateStamp } from '../../utils/dateStamp';

export interface DigicamSettingsPanelProps {
  profile: DigicamProfile;
  className?: string;
  /** Leave out the strength when it is already shown next to the panel */
  withStrength?: boolean;
  /** Leave out the date when a photo is edited that is already taken */
  withDate?: boolean;
}

export const DigicamSettingsPanel: FC<DigicamSettingsPanelProps> = ({
  profile,
  className = '',
  withStrength = true,
  withDate = true,
}) => {
  const { digicamSettings, setDigicamSetting, resetDigicamSettings } = useDigicamStore();
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);

  return (
    <div
      data-testid="digicam-settings-panel"
      className={`px-3 pb-3 pt-1 select-none animate-in fade-in duration-200 ${className}`}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold text-foreground">Make it yours</span>
        <button
          type="button"
          onClick={resetDigicamSettings}
          data-testid="reset-digicam-settings-btn"
          className="h-9 cursor-pointer rounded-full px-3 text-[13px] font-semibold text-gray-300 hover:text-white"
        >
          Reset
        </button>
      </div>

      <div className="space-y-2.5">
        {/* 0. FILM STRENGTH */}
        {withStrength && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-gray-400">Film Strength</span>
              <span className="text-accent font-tabular">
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
              className="w-full cursor-pointer h-7"
            />
          </div>
        )}

        {/* 1. COLOR RESPONSE */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-gray-400">Color Response</span>
            <span className="text-accent font-tabular">{Math.round(digicamSettings.color * 100)}%</span>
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
            className="w-full cursor-pointer h-7"
          />
        </div>

        {/* 2. SHARPNESS */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-gray-400">Sharpness</span>
            <span className="text-accent font-tabular">{Math.round(digicamSettings.sharpness * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1.5}
            step={0.05}
            value={digicamSettings.sharpness}
            onChange={(e) => setDigicamSetting('sharpness', parseFloat(e.target.value))}
            data-testid="digicam-setting-sharpness"
            aria-label="Sharpness"
            className="w-full cursor-pointer h-7"
          />
        </div>

        {/* 3. SENSOR NOISE */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-gray-400">Noise (CCD Grain)</span>
            <span className="text-accent font-tabular">{Math.round(digicamSettings.noise * 200)}%</span>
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
            className="w-full cursor-pointer h-7"
          />
        </div>

        {/* 4. EXPOSURE RESPONSE */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-gray-400">Exposure Response</span>
            <span className="text-accent font-tabular">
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
            className="w-full cursor-pointer h-7"
          />
        </div>

        {/* 5. FLASH SIMULATION */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-gray-400">Flash Simulation</span>
            <span className="text-accent font-tabular">{Math.round(digicamSettings.flashSimulation * 100)}%</span>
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
            className="w-full cursor-pointer h-7"
          />
        </div>

        {/* 6. DATE STAMP TOGGLE */}
        {withDate && (
          <div className="pt-1.5 flex items-center justify-between border-t border-white/5">
            <div className="flex flex-col">
              <span className="text-[13px] text-gray-400">
                Date Stamp
              </span>
              <span className="text-xs text-blush font-bold">
                {formatDateStamp()}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setDigicamSetting('dateStamp', !digicamSettings.dateStamp)}
              data-testid="digicam-setting-datestamp-toggle"
              role="switch"
              aria-checked={digicamSettings.dateStamp}
              aria-label="Toggle Date Stamp"
              className={`px-2.5 py-1 rounded text-[13px] font-bold transition-all border cursor-pointer ${
   digicamSettings.dateStamp
   ? 'bg-accent/20 text-accent border-accent/50 shadow-sm'
   : 'bg-neutral-900 text-gray-500 border-neutral-800 hover:text-gray-300'
   }`}
            >
              {digicamSettings.dateStamp ? 'On' : 'Off'}
            </button>
          </div>
        )}

        {/* 7. ADVANCED ACCORDION DISCLOSURE */}
        <div className="pt-2 border-t border-white/5">
          <button
            type="button"
            onClick={() => setIsAdvancedOpen(!isAdvancedOpen)}
            data-testid="digicam-advanced-toggle-btn"
            aria-expanded={isAdvancedOpen}
            className="w-full flex items-center justify-between py-1 text-left text-[13px] text-gray-400 hover:text-white transition-colors cursor-pointer"
          >
            <span>{isAdvancedOpen ? 'Fewer settings' : 'More settings'}</span>
            <span className="text-xs text-gray-600">Optical sensor</span>
          </button>

          {isAdvancedOpen && (
            <div data-testid="digicam-advanced-panel" className="mt-2 space-y-2.5 pl-1 border-l-2 border-neutral-800">
              {/* Lens Distortion */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-400">Barrel Distortion</span>
                  <span className="text-accent">{Math.round((digicamSettings.lensDistortion || 0) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.15}
                  step={0.01}
                  value={digicamSettings.lensDistortion || 0}
                  onChange={(e) => setDigicamSetting('lensDistortion', parseFloat(e.target.value))}
                  data-testid="digicam-setting-distortion"
                  className="w-full cursor-pointer h-7"
                />
              </div>

              {/* Chromatic Aberration */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-400">Chromatic Fringe</span>
                  <span className="text-accent">{Math.round((digicamSettings.chromaticAberration || 0) * 1000)}‰</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.01}
                  step={0.001}
                  value={digicamSettings.chromaticAberration || 0}
                  onChange={(e) => setDigicamSetting('chromaticAberration', parseFloat(e.target.value))}
                  data-testid="digicam-setting-aberration"
                  className="w-full cursor-pointer h-7"
                />
              </div>

              {/* JPEG Artifacts */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-400">JPEG Compression</span>
                  <span className="text-accent">{Math.round((digicamSettings.jpegStrength || 0) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={digicamSettings.jpegStrength || 0}
                  onChange={(e) => setDigicamSetting('jpegStrength', parseFloat(e.target.value))}
                  data-testid="digicam-setting-jpeg"
                  className="w-full cursor-pointer h-7"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
