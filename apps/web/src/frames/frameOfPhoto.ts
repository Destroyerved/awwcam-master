import { useMemo } from 'react';
import type { FrameSettings } from '../types/frame';
import { getDigicamById } from '../digicams/registry';
import { useDigicamStore } from '../stores/digicamStore';
import { useFrameStore } from '../stores/frameStore';
import { withCameraPaper } from './cameraPaper';

/** The frame the next photo gets: your own, or the paper of the camera in use. */
export function useFrameOfPhoto(): FrameSettings {
  const settings = useFrameStore((state) => state.settings);
  const profile = useDigicamStore((state) => state.activeDigicam);
  const paperOn = useDigicamStore((state) => state.cameraPaper);
  return useMemo(() => withCameraPaper(settings, profile, paperOn), [settings, profile, paperOn]);
}

/** The same outside of a component. */
export function getFrameOfPhoto(): FrameSettings {
  const { activeDigicamId, customProfiles, cameraPaper } = useDigicamStore.getState();
  return withCameraPaper(
    useFrameStore.getState().settings,
    getDigicamById(activeDigicamId, customProfiles),
    cameraPaper
  );
}
