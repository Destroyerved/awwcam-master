import { beforeEach, describe, expect, it, vi } from 'vitest';

/** What happens to the graphics chip: one entry per photo that gets developed, true if the chip is lost on the way. */
const losses = vi.hoisted(() => ({ next: [] as boolean[], developed: 0 }));

vi.mock('../rendering/WebGL2Renderer', async (original) => ({
  ...(await original<typeof import('../rendering/WebGL2Renderer')>()),
  WebGL2Renderer: class {
    isLost = false;
    setToneParameters() {}
    setDigicamProfile() {}
    setPhotoMode() {}
    setPhotoModeParameters() {}
    setDigitalZoom() {}
    setPicture() {}
    destroy() {}
    renderAtResolution() {
      losses.developed++;
      this.isLost = losses.next.shift() ?? false;
    }
  },
}));

import { captureFrame, reprocessFrame } from './capturePipeline';
import { CLASSIC_PRESET } from '../rendering/WebGL2Renderer';

const picture = () => Object.assign(document.createElement('canvas'), { width: 60, height: 80 });

describe('when the phone takes the graphics chip away', () => {
  beforeEach(() => {
    losses.next = [];
    losses.developed = 0;
  });

  it('develops an edit again until it worked', async () => {
    losses.next = [true, true, false];
    expect(await reprocessFrame(picture(), 60, 80, CLASSIC_PRESET)).toBeInstanceOf(Blob);
    expect(losses.developed).toBe(3);
  });

  it('says so instead of saving a black photo', async () => {
    losses.next = [true, true, true, true];
    await expect(reprocessFrame(picture(), 60, 80, CLASSIC_PRESET)).rejects.toMatchObject({ code: 'WEBGL_FAILED' });
  });

  it('develops a new photo again from what the camera saw', async () => {
    const video = Object.assign(document.createElement('video'), {});
    Object.defineProperties(video, {
      readyState: { value: 4 },
      videoWidth: { value: 60 },
      videoHeight: { value: 80 },
    });
    losses.next = [true, false];
    const photo = await captureFrame(video, '3:4', CLASSIC_PRESET);
    expect(losses.developed).toBe(2);
    expect(photo.blob).toBeInstanceOf(Blob);

    // And the one after that is fine at once
    await captureFrame(video, '3:4', CLASSIC_PRESET);
    expect(losses.developed).toBe(3);
  });
});
