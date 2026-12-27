import { useState, type FC } from 'react';
import { useCameraControls } from '../../camera/CameraControlsContext';
import { isDemoCamera } from '../../capture/demoCamera';
import { useCameraStore } from '../../stores/cameraStore';

/** Says that the picture is a demo scene, and offers the real camera. */
export const DemoNotice: FC = () => {
  const showsDemo = useCameraStore((state) => isDemoCamera(state.activeDeviceId));
  const controls = useCameraControls();
  const [dismissed, setDismissed] = useState(false);

  if (!showsDemo || dismissed) return null;

  const openMyCamera = () => {
    // Without the demo in the address, a reload stays on the real camera
    const url = new URL(window.location.href);
    url.searchParams.delete('demo');
    url.searchParams.delete('sensor');
    window.history.replaceState(window.history.state, '', url);
    controls?.retry();
  };

  return (
    <aside
      aria-label="Demo"
      data-testid="demo-notice"
      className="pointer-events-auto fixed left-1/2 top-[calc(env(safe-area-inset-top)+3.5rem)] z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-black/70 py-1 pl-3.5 pr-1 text-xs text-white shadow-xl backdrop-blur-md"
    >
      <span>Demo scene</span>
      <button
        type="button"
        onClick={openMyCamera}
        data-testid="demo-use-camera-btn"
        className="cursor-pointer rounded-full bg-foreground px-3 py-1.5 font-semibold text-black outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        Use my camera
      </button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Hide this message"
        className="cursor-pointer rounded-full px-2 py-1.5 text-gray-300 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-accent"
      >
        ✕
      </button>
    </aside>
  );
};
