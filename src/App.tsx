import { CameraView, PermissionGate } from './components/camera';
import { DeviceSwitcher } from './components/controls';
import { useCameraStream } from './hooks/useCameraStream';

export default function App() {
  const {
    stream,
    status,
    errorMessage,
    devices,
    activeDeviceId,
    facingMode,
    retry,
    switchDevice,
    toggleFacing,
  } = useCameraStream();

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-background text-foreground select-none">
      <PermissionGate status={status} errorMessage={errorMessage} onRetry={retry}>
        {/* Active Viewport */}
        <div className="relative w-full h-full flex items-center justify-center">
          <CameraView
            stream={stream}
            facingMode={facingMode}
            className="w-full h-full"
          />

          {/* Top HUD Controls Overlay */}
          <div className="absolute top-0 left-0 right-0 p-safe pt-4 px-4 flex items-center justify-between pointer-events-none z-10">
            {/* Status indicator */}
            <div className="bg-gray-950/85 border border-gray-800 px-3 py-1.5 pointer-events-auto backdrop-blur-sm">
              <span className="hud-label text-xs tracking-hud text-gray-300">
                ACTIVE SENSOR: <span className="text-gray-100 uppercase">{facingMode}</span>
              </span>
            </div>

            {/* Device Switcher (only shown if >1 input) */}
            <div className="pointer-events-auto">
              <DeviceSwitcher
                devices={devices}
                activeDeviceId={activeDeviceId}
                facingMode={facingMode}
                onSwitchDevice={switchDevice}
                onToggleFacing={toggleFacing}
              />
            </div>
          </div>
        </div>
      </PermissionGate>
    </main>
  );
}
