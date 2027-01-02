import { describe, expect, it } from 'vitest';
import { CAMERA_PAPERS, paperOfCamera, savedFrame, withCameraPaper } from './cameraPaper';
import { compositeFrame } from './frameCompositor';
import { DEFAULT_FRAME_SETTINGS } from './frameRegistry';
import { getDigicamById } from '../digicams/registry';

const sunset = getDigicamById('cam-sunset');
const digicam = getDigicamById('cam-steel-shot');

describe('paper of old cameras', () => {
  it('belongs to the instant cameras and some old film cameras', () => {
    expect(paperOfCamera(sunset)).toBe(CAMERA_PAPERS.instant);
    expect(paperOfCamera(getDigicamById('cam-box'))).toBe(CAMERA_PAPERS.border);
    expect(paperOfCamera(digicam)).toBeUndefined();
    expect(paperOfCamera(getDigicamById('ccd-03'))).toBeUndefined();
  });

  it('gives way to a frame of your own and to the switch', () => {
    expect(withCameraPaper(DEFAULT_FRAME_SETTINGS, sunset, true).frameId).toBe('camera_instant');
    expect(withCameraPaper(DEFAULT_FRAME_SETTINGS, sunset, false).frameId).toBe('none');
    expect(withCameraPaper({ ...DEFAULT_FRAME_SETTINGS, frameId: 'gallery_print' }, sunset, true).frameId).toBe('gallery_print');
    expect(withCameraPaper(DEFAULT_FRAME_SETTINGS, digicam, true).frameId).toBe('none');
  });

  it('is as wide around the picture as in the Android app', () => {
    const picture = document.createElement('canvas');
    picture.width = 1000;
    picture.height = 1500;
    const print = (frameId: 'camera_instant' | 'camera_border') =>
      compositeFrame({ sourceCanvas: picture, settings: { ...DEFAULT_FRAME_SETTINGS, frameId } });

    expect([print('camera_instant').width, print('camera_instant').height]).toEqual([1120, 1805]);
    expect([print('camera_border').width, print('camera_border').height]).toEqual([1090, 1590]);
  });

  it('is found again on a saved photo, by name or by id', () => {
    expect(savedFrame('Instant photo paper').frameId).toBe('camera_instant');
    expect(savedFrame('camera_border').frameId).toBe('camera_border');
    expect(savedFrame('Instant Print')).toMatchObject({ frameId: 'instant_print', borderColor: '#F8F6F0' });
    expect(savedFrame('No Frame').frameId).toBe('none');
    expect(savedFrame(undefined).frameId).toBe('none');
  });
});
