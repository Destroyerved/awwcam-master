import { useEffect, useMemo, useState } from 'react';
import { computeViewfinderLayout, type ViewfinderLayout } from '../capture/frameGeometry';
import { useCameraStore } from '../stores/cameraStore';
import { useCaptureStore } from '../stores/captureStore';
import { useSettingsStore } from '../stores/settingsStore';
import { useViewfinderStore } from '../stores/viewfinderStore';
import { getCameraPaper } from '../frames/cameraPaper';
import { useFrameOfPhoto } from '../frames/frameOfPhoto';

function useWindowSize() {
  const read = () => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1920,
    height: typeof window !== 'undefined' ? window.innerHeight : 1080,
  });
  const [size, setSize] = useState(read);
  useEffect(() => {
    const update = () => setSize(read());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);
  return size;
}

/**
 * Size of the picture the video element shows. It is only known once the first frame arrives and
 * changes when the phone is turned, so it has to be followed instead of being read once.
 */
function useVideoSize(video: HTMLVideoElement | null | undefined) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    if (!video) {
      setSize(null);
      return;
    }
    const update = () => {
      const { videoWidth: width, videoHeight: height } = video;
      if (width > 0 && height > 0) {
        setSize((old) => (old?.width === width && old.height === height ? old : { width, height }));
      }
    };
    update();
    video.addEventListener('loadedmetadata', update);
    video.addEventListener('resize', update);
    return () => {
      video.removeEventListener('loadedmetadata', update);
      video.removeEventListener('resize', update);
    };
  }, [video]);
  return size;
}

/** Where the camera feed and the capture frame belong on screen for the current format. */
export function useViewfinderLayout(video?: HTMLVideoElement | null): ViewfinderLayout | null {
  const aspectRatio = useCaptureStore((state) => state.aspectRatio);
  const customDimensions = useCaptureStore((state) => state.customDimensions);
  // Phones may report the track sideways, so it only stands in until the first frame arrives.
  const trackResolution = useCameraStore((state) => state.trackResolution);
  const insets = useViewfinderStore((state) => state.insets);
  const viewport = useWindowSize();
  const videoSize = useVideoSize(video);
  const frameId = useFrameOfPhoto().frameId;
  const isPhoto = useSettingsStore((state) => state.captureMode === 'photo');
  const paper = isPhoto ? getCameraPaper(frameId)?.margins : undefined;

  return useMemo(() => {
    const known = videoSize ?? (trackResolution?.width && trackResolution.height ? trackResolution : null);
    return computeViewfinderLayout(
      viewport,
      known ?? { width: 1920, height: 1080 },
      aspectRatio,
      customDimensions,
      insets,
      paper
    );
  }, [viewport, videoSize, trackResolution, aspectRatio, customDimensions, insets, paper]);
}
