import type { CaptureResult } from './capturePipeline';
import { persistCapture } from './persistCapture';
import { isQuotaExceededError } from '../storage';
import { useRecordingStore } from '../stores/recordingStore';

let queue: Promise<unknown> = Promise.resolve();

/**
 * Saves a photo without holding up the shutter. Saves run one after another so a burst of shots
 * lands in the gallery in the order it was taken; a failure shows a short notice.
 */
export function saveCaptureInBackground(result: CaptureResult): Promise<void> {
  const next = queue.then(async () => {
    try {
      await persistCapture(result);
    } catch (err) {
      console.error('[Capture] Saving the photo failed:', err);
      useRecordingStore
        .getState()
        .showNotice(isQuotaExceededError(err) ? 'Storage full: photo not saved' : 'Could not save the photo');
    }
  });
  queue = next;
  return next;
}
