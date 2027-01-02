import type { DigicamProfile } from '../digicams/types';
import type { FrameDefinition, FrameId, FrameSettings } from '../types/frame';
import { DEFAULT_FRAME_SETTINGS, FRAME_REGISTRY } from './frameRegistry';

export interface CameraPaper {
  id: FrameId;
  name: string;
  /** Paper around the picture on each side, as part of the picture's short side */
  margins: { left: number; top: number; right: number; bottom: number };
  paperTop: string;
  paperBottom: string;
}

/** The paper some of the old cameras print on, the same as in the Android app. */
export const CAMERA_PAPERS: Record<'instant' | 'border', CameraPaper> = {
  instant: {
    id: 'camera_instant',
    name: 'Instant photo paper',
    margins: { left: 0.06, top: 0.065, right: 0.06, bottom: 0.24 },
    paperTop: '#FBF9F5',
    paperBottom: '#F0ECE4',
  },
  border: {
    id: 'camera_border',
    name: 'White paper border',
    margins: { left: 0.045, top: 0.045, right: 0.045, bottom: 0.045 },
    paperTop: '#F8F1E2',
    paperBottom: '#EEE4D0',
  },
};

const PAPERS = Object.values(CAMERA_PAPERS);

/** The paper that belongs to a frame id, if the frame is a camera's own. */
export function getCameraPaper(id: FrameId): CameraPaper | undefined {
  return PAPERS.find((paper) => paper.id === id);
}

/** The paper this camera prints on, or undefined if it only takes the picture. */
export function paperOfCamera(profile: DigicamProfile | undefined): CameraPaper | undefined {
  const frame = profile?.camera?.frame;
  return frame && frame !== 'none' ? CAMERA_PAPERS[frame] : undefined;
}

/** The frame a photo gets: the one you picked, or else the paper of the camera you are using. */
export function withCameraPaper(
  settings: FrameSettings,
  profile: DigicamProfile | undefined,
  paperOn: boolean
): FrameSettings {
  if (settings.frameId !== 'none' || !paperOn) return settings;
  const paper = paperOfCamera(profile);
  return paper ? { ...settings, frameId: paper.id } : settings;
}

/** Saved photos know their frame by its name (or its id in older versions). Returns the settings to draw it again. */
export function savedFrame(nameOrId: string | undefined): FrameSettings {
  const paper = PAPERS.find(({ id, name }) => id === nameOrId || name === nameOrId);
  if (paper) return { ...DEFAULT_FRAME_SETTINGS, frameId: paper.id };
  const frame: FrameDefinition | undefined = FRAME_REGISTRY.find(
    ({ id, name }) => id === nameOrId || name === nameOrId
  );
  return { ...DEFAULT_FRAME_SETTINGS, ...frame?.defaultSettings, frameId: frame?.id ?? 'none' };
}
