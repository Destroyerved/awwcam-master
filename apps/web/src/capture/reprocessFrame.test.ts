import { describe, it, expect } from 'vitest';
import { reprocessFrame, canvasToBlob } from './capturePipeline';
import { CLASSIC_PRESET } from '../rendering/WebGL2Renderer';

describe('reprocessFrame and canvasToBlob', () => {
  it('canvasToBlob resolves with JPEG Blob from canvas', async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;

    const blob = await canvasToBlob(canvas, 0.92);
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('image/jpeg');
  });

  it('reprocessFrame processes canvas through fallback/pipeline to JPEG blob', async () => {
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = 800;
    srcCanvas.height = 600;

    const toneParams = {
      ...CLASSIC_PRESET,
      exposure: 0.5,
      contrast: 1.2,
    };

    const resultBlob = await reprocessFrame(srcCanvas, 800, 600, toneParams);
    expect(resultBlob).toBeInstanceOf(Blob);
    expect(resultBlob.type).toBe('image/jpeg');
  });

  it('reprocessFrame handles ImageBitmap / image sources gracefully', async () => {
    const mockImage = {
      width: 1200,
      height: 900,
      naturalWidth: 1200,
      naturalHeight: 900,
      complete: true,
    } as unknown as HTMLImageElement;

    const resultBlob = await reprocessFrame(mockImage, 1200, 900, CLASSIC_PRESET);
    expect(resultBlob).toBeInstanceOf(Blob);
  });
});
