import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { CaptureResult } from './capturePipeline';
import { useRecordingStore } from '../stores/recordingStore';
import { StorageQuotaExceededError } from '../storage';

const persistCapture = vi.fn();
vi.mock('./persistCapture', () => ({ persistCapture: (...args: unknown[]) => persistCapture(...args) }));

import { saveCaptureInBackground } from './instantSave';

const shot = (name: string) => ({ filename: name }) as unknown as CaptureResult;

describe('saveCaptureInBackground', () => {
  beforeEach(() => {
    persistCapture.mockReset();
    useRecordingStore.setState({ notice: null });
  });

  it('saves a burst of shots one after another, in the order taken', async () => {
    const order: string[] = [];
    persistCapture.mockImplementation(async (result: CaptureResult) => {
      await new Promise((resolve) => setTimeout(resolve, result.filename === 'a.jpg' ? 20 : 0));
      order.push(result.filename);
    });

    saveCaptureInBackground(shot('a.jpg'));
    await saveCaptureInBackground(shot('b.jpg'));

    expect(order).toEqual(['a.jpg', 'b.jpg']);
  });

  it('tells you when the phone is out of space and keeps saving later shots', async () => {
    persistCapture.mockRejectedValueOnce(new StorageQuotaExceededError()).mockResolvedValueOnce({ id: '2' });

    await saveCaptureInBackground(shot('full.jpg'));
    expect(useRecordingStore.getState().notice).toBe('Storage full: photo not saved');

    await saveCaptureInBackground(shot('next.jpg'));
    expect(persistCapture).toHaveBeenCalledTimes(2);
  });
});
