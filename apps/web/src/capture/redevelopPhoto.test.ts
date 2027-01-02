import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDigicamById } from '../digicams/registry';
import { CLASSIC_PRESET } from '../rendering/WebGL2Renderer';

const reprocessFrame = vi.fn();
vi.mock('./capturePipeline', () => ({ reprocessFrame: (...args: unknown[]) => reprocessFrame(...args) }));
const compositeFrameFromBlob = vi.fn();
vi.mock('../frames/frameCompositor', () => ({
  compositeFrameFromBlob: (...args: unknown[]) => compositeFrameFromBlob(...args),
}));

import { frameAfterEdit, redevelopPhoto, stampOfPhoto } from './redevelopPhoto';

const sunset = getDigicamById('cam-sunset');
const digicam = getDigicamById('cam-steel-shot');
const taken = new Date(2026, 11, 24).getTime();
const photo = (frameStyle: string, filmProfileId = 'ccd-03') => ({ frameStyle, filmProfileId, timestamp: taken });

describe('editing a saved photo', () => {
  beforeEach(() => {
    reprocessFrame.mockReset().mockResolvedValue(new Blob(['picture']));
    compositeFrameFromBlob.mockReset().mockResolvedValue({ blob: new Blob(['print']), width: 896, height: 1044 });
  });

  it('keeps a frame you picked', () => {
    expect(frameAfterEdit(photo('Gallery Print'), sunset, true).frameId).toBe('gallery_print');
  });

  it('changes the paper together with the camera', () => {
    expect(frameAfterEdit(photo('No Frame'), sunset, true).frameId).toBe('camera_instant');
    expect(frameAfterEdit(photo('Instant photo paper', 'cam-sunset'), digicam, true).frameId).toBe('none');
  });

  it('leaves the paper off a photo it was taken off', () => {
    expect(frameAfterEdit(photo('No Frame', 'cam-sunset'), sunset, true).frameId).toBe('none');
    expect(frameAfterEdit(photo('Instant photo paper', 'cam-sunset'), sunset, false).frameId).toBe('camera_instant');
  });

  it('develops the original in its own size, so a frame does not stretch it', async () => {
    const original = { naturalWidth: 800, naturalHeight: 800, width: 800, height: 800 } as HTMLImageElement;
    const recipe = { dateStamp: { enabled: true, format: 'date_only', color: '#FF8A24' } };
    const stamped = { ...photo('Instant photo paper', 'cam-sunset'), width: 896, height: 1044, editRecipe: recipe as never };

    expect(stampOfPhoto(stamped)).toBe(taken);
    expect(stampOfPhoto(photo('No Frame'))).toBeUndefined();

    const result = await redevelopPhoto(original, stamped, {
      toneParams: CLASSIC_PRESET,
      profile: getDigicamById('cam-leather-fold'),
      settings: {},
      cameraPaper: true,
    });
    const [, width, height] = reprocessFrame.mock.calls[0];
    expect([width, height]).toEqual([800, 800]);
    expect(reprocessFrame.mock.calls[0].at(-1)).toBe(taken);
    expect(result).toMatchObject({ width: 896, height: 1044, frameId: 'camera_instant', frameStyle: 'Instant photo paper' });
  });
});
