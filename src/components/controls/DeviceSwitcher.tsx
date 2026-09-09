import { type FC } from 'react';
import { CameraDeviceInfo, CameraFacingMode } from '../../types/camera';

interface DeviceSwitcherProps {
  devices: CameraDeviceInfo[];
  activeDeviceId: string | null;
  facingMode: CameraFacingMode;
  onSwitchDevice: (deviceId: string) => void | Promise<void>;
  onToggleFacing: () => void | Promise<void>;
  className?: string;
}

export const DeviceSwitcher: FC<DeviceSwitcherProps> = ({
  devices,
  activeDeviceId,
  facingMode,
  onSwitchDevice,
  onToggleFacing,
  className = '',
}) => {
  // DeviceSwitcher is strictly hidden if there are 0 or 1 camera inputs available
  if (!devices || devices.length <= 1) {
    return null;
  }

  const isFront = facingMode === 'user';

  return (
    <div
      className={`flex items-center space-x-2 bg-gray-950/85 border border-gray-800 p-1.5 backdrop-blur-sm ${className}`}
      data-testid="device-switcher"
    >
      {/* Quick Flip Button */}
      <button
        type="button"
        onClick={onToggleFacing}
        data-testid="flip-lens-button"
        title="Flip camera lens"
        aria-label="Flip camera lens"
        className="flex items-center space-x-1.5 px-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-[36px] bg-gray-900 border border-gray-700 text-gray-200 hud-label text-xs tracking-hud uppercase hover:bg-gray-800 hover:text-white active:bg-gray-700 transition-fade-120 cursor-pointer"
      >
        <span className="text-sm font-hud">⟳</span>
        <span>{isFront ? 'REAR LENS' : 'FRONT LENS'}</span>
      </button>

      {/* Direct Device Selector for multi-lens configurations */}
      {devices.length > 2 && (
        <select
          value={activeDeviceId || ''}
          onChange={(e) => onSwitchDevice(e.target.value)}
          data-testid="device-select"
          aria-label="Select camera hardware"
          className="bg-gray-900 border border-gray-700 px-2 py-2 sm:py-1.5 min-h-[44px] sm:min-h-[36px] text-xs hud-label text-gray-200 outline-none hover:border-gray-600 focus:border-gray-500 transition-fade-120 cursor-pointer"
        >
          {devices.map((device, idx) => (
            <option key={device.deviceId || idx} value={device.deviceId}>
              {device.label || `Camera ${idx + 1}`}
            </option>
          ))}
        </select>
      )}
    </div>
  );
};
