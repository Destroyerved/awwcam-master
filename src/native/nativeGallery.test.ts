import { describe, it, expect, vi } from 'vitest';

const calls: string[] = [];
const plugin = {
  beginVideo: vi.fn(async () => {
    calls.push('begin');
    return { id: 'v1' };
  }),
  appendVideo: vi.fn(async ({ data }: { data: string }) => {
    calls.push(`append:${atob(data).length}`);
  }),
  finishVideo: vi.fn(async () => {
    calls.push('finish');
    return { uri: 'content://media/video/1' };
  }),
  abortVideo: vi.fn(async () => {
    calls.push('abort');
  }),
};

vi.mock('@capacitor/core', () => ({ registerPlugin: () => plugin }));

import { saveVideoToNativeGallery, VIDEO_CHUNK_BYTES } from './nativeGallery';

describe('saveVideoToNativeGallery', () => {
  it('sends the clip in 1 MB pieces, in order, then publishes it', async () => {
    const size = VIDEO_CHUNK_BYTES * 2 + 10;
    const blob = new Blob([new Uint8Array(size)], { type: 'video/mp4;codecs=avc1' });
    const progress: number[] = [];

    const uri = await saveVideoToNativeGallery(blob, 'awwcam-1.mp4', (p) => progress.push(p));

    expect(uri).toBe('content://media/video/1');
    expect(plugin.beginVideo).toHaveBeenCalledWith({ fileName: 'awwcam-1.mp4', mimeType: 'video/mp4' });
    expect(calls).toEqual(['begin', `append:${VIDEO_CHUNK_BYTES}`, `append:${VIDEO_CHUNK_BYTES}`, 'append:10', 'finish']);
    expect(progress.at(-1)).toBe(1);
  });

  it('throws the half-written file away when a piece fails', async () => {
    calls.length = 0;
    plugin.appendVideo.mockRejectedValueOnce(new Error('disk full'));

    await expect(saveVideoToNativeGallery(new Blob(['x'], { type: 'video/webm' }), 'a.webm')).rejects.toThrow('disk full');
    expect(calls).toEqual(['begin', 'abort']);
  });
});
