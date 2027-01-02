import type { DigicamSettings } from '../stores/digicamStore';
import type { DigicamProfile } from '../digicams/types';
import type { FrameId, FrameSettings } from '../types/frame';
import type { ToneParameters } from '../rendering/WebGL2Renderer';
import type { StoredPhotoRecord } from '../storage/db';
import { compositeFrameFromBlob } from '../frames/frameCompositor';
import { getCameraPaper, savedFrame, withCameraPaper } from '../frames/cameraPaper';
import { getFrameDefinition } from '../frames/frameRegistry';
import { reprocessFrame } from './capturePipeline';

export interface NewLook {
  toneParams: ToneParameters;
  photoModeId?: string;
  profile: DigicamProfile;
  settings: Partial<DigicamSettings>;
  /** Whether cameras that print on paper do so */
  cameraPaper: boolean;
}

export interface RedevelopedPhoto {
  blob: Blob;
  width: number;
  height: number;
  frameId: FrameId;
  /** Name of the frame as photos are saved with it */
  frameStyle: string;
}

type SavedPhoto = Pick<StoredPhotoRecord, 'frameStyle' | 'editRecipe' | 'filmProfileId' | 'timestamp'>;

/**
 * The frame of a photo after an edit. A frame you picked stays. The paper of a camera comes and goes
 * with the camera, and stays off if it was taken off this photo.
 */
export function frameAfterEdit(photo: SavedPhoto, profile: DigicamProfile, cameraPaper: boolean): FrameSettings {
  const before = savedFrame(photo.frameStyle ?? photo.editRecipe?.frameStyle);
  const isOwnFrame = before.frameId !== 'none' && !getCameraPaper(before.frameId);
  const isSameCamera = (photo.editRecipe?.filmProfileId ?? photo.filmProfileId) === profile.id;
  if (isOwnFrame || isSameCamera) return before;
  return withCameraPaper(savedFrame('none'), profile, cameraPaper);
}

/** The day to print on a photo again: the one it was taken on, if it had the date before. */
export function stampOfPhoto(photo: SavedPhoto): number | undefined {
  return photo.editRecipe?.dateStamp?.enabled ? photo.timestamp : undefined;
}

/** Develops a saved photo from its untouched original, then puts the date and the frame back on it. */
export async function redevelopPhoto(
  original: HTMLImageElement | ImageBitmap,
  photo: SavedPhoto,
  look: NewLook
): Promise<RedevelopedPhoto> {
  const width = ('naturalWidth' in original && original.naturalWidth) || original.width;
  const height = ('naturalHeight' in original && original.naturalHeight) || original.height;
  const picture = await reprocessFrame(
    original,
    width,
    height,
    look.toneParams,
    look.photoModeId,
    undefined,
    look.profile.id,
    look.settings,
    look.profile,
    'image/jpeg',
    0.92,
    stampOfPhoto(photo)
  );
  const frame = frameAfterEdit(photo, look.profile, look.cameraPaper);
  const framed = await compositeFrameFromBlob(picture, frame, look.profile.name);
  return { ...framed, frameId: frame.frameId, frameStyle: frameName(frame.frameId) };
}

/** What a frame is called on a saved photo. */
export function frameName(id: FrameId): string {
  return getCameraPaper(id)?.name ?? getFrameDefinition(id).name;
}
