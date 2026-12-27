import { useEffect } from 'react';
import { formatForScreen } from '../capture/formatPresets';
import { useCaptureStore } from '../stores/captureStore';
import { useRecordingStore } from '../stores/recordingStore';

/** Turning the phone turns the format with it, unless you picked the format yourself. */
export function useFormatFollowsScreen(): void {
  const aspectRatio = useCaptureStore((state) => state.aspectRatio);

  useEffect(() => {
    const follow = () => {
      const { aspectRatio: current, isFormatLocked, setAspectRatio } = useCaptureStore.getState();
      if (isFormatLocked || useRecordingStore.getState().status !== 'idle') return;
      const turned = formatForScreen(current, { width: window.innerWidth, height: window.innerHeight });
      if (turned !== current) setAspectRatio(turned, false);
    };
    follow();
    window.addEventListener('resize', follow);
    return () => window.removeEventListener('resize', follow);
  }, [aspectRatio]);
}
