import '@testing-library/jest-dom';
import 'fake-indexeddb/auto';

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

if (typeof globalThis.IntersectionObserver === 'undefined') {
  globalThis.IntersectionObserver = class IntersectionObserver {
    readonly root: Element | Document | null = null;
    readonly rootMargin: string = '';
    readonly thresholds: ReadonlyArray<number> = [];
    private callback: IntersectionObserverCallback;

    constructor(callback: IntersectionObserverCallback) {
      this.callback = callback;
    }
    observe(target: Element) {
      this.callback(
        [{ isIntersecting: true, target } as unknown as IntersectionObserverEntry],
        this
      );
    }
    unobserve() {}
    disconnect() {}
    takeRecords(): IntersectionObserverEntry[] {
      return [];
    }
  } as unknown as typeof IntersectionObserver;
}

class MockCanvasRenderingContext2D {
  canvas!: HTMLCanvasElement;
  fillStyle: string | any = '#000000';
  strokeStyle: string | any = '#000000';
  lineWidth = 1;
  font = '10px sans-serif';
  textAlign = 'start';
  textBaseline = 'alphabetic';

  private getPixelBuffer(w?: number, h?: number): Uint8ClampedArray {
    const width = w ?? (this.canvas ? this.canvas.width : 1) ?? 1;
    const height = h ?? (this.canvas ? this.canvas.height : 1) ?? 1;
    const size = width * height * 4;
    if (!this.canvas) {
      return new Uint8ClampedArray(size);
    }
    let buf = (this.canvas as any)._pixelBuffer as Uint8ClampedArray | undefined;
    if (!buf || buf.length !== size) {
      buf = new Uint8ClampedArray(size);
      (this.canvas as any)._pixelBuffer = buf;
    }
    return buf;
  }

  createImageData(w: number, h: number) {
    const width = Math.max(1, Math.round(w));
    const height = Math.max(1, Math.round(h));
    return {
      width,
      height,
      data: new Uint8ClampedArray(4 * width * height),
    };
  }

  getImageData(sx = 0, sy = 0, w?: number, h?: number) {
    const cw = this.canvas ? this.canvas.width : 1;
    const ch = this.canvas ? this.canvas.height : 1;
    const width = w || cw;
    const height = h || ch;
    const buf = this.getPixelBuffer();
    const resultData = new Uint8ClampedArray(width * height * 4);

    for (let y = 0; y < height; y++) {
      const srcY = y + sy;
      if (srcY < 0 || srcY >= ch) continue;
      for (let x = 0; x < width; x++) {
        const srcX = x + sx;
        if (srcX < 0 || srcX >= cw) continue;
        const srcIdx = (srcY * cw + srcX) * 4;
        const destIdx = (y * width + x) * 4;
        resultData[destIdx] = buf[srcIdx];
        resultData[destIdx + 1] = buf[srcIdx + 1];
        resultData[destIdx + 2] = buf[srcIdx + 2];
        resultData[destIdx + 3] = buf[srcIdx + 3];
      }
    }
    return {
      width,
      height,
      data: resultData,
    };
  }

  putImageData(imgData: any, dx = 0, dy = 0) {
    const buf = this.getPixelBuffer();
    const cw = this.canvas ? this.canvas.width : imgData.width;
    const ch = this.canvas ? this.canvas.height : imgData.height;
    const iw = imgData.width;
    const ih = imgData.height;
    const data = imgData.data;

    for (let y = 0; y < ih; y++) {
      const destY = y + dy;
      if (destY < 0 || destY >= ch) continue;
      for (let x = 0; x < iw; x++) {
        const destX = x + dx;
        if (destX < 0 || destX >= cw) continue;
        const srcIdx = (y * iw + x) * 4;
        const destIdx = (destY * cw + destX) * 4;
        buf[destIdx] = data[srcIdx];
        buf[destIdx + 1] = data[srcIdx + 1];
        buf[destIdx + 2] = data[srcIdx + 2];
        buf[destIdx + 3] = data[srcIdx + 3];
      }
    }
  }

  drawImage(image: any, ..._args: any[]) {
    if (!image) return;
    const destBuf = this.getPixelBuffer();
    const dw = this.canvas ? this.canvas.width : 1;
    const dh = this.canvas ? this.canvas.height : 1;

    const srcBuf = (image as any)._pixelBuffer as Uint8ClampedArray | undefined;
    if (srcBuf) {
      const sw = image.width || dw;
      const sh = image.height || dh;
      for (let y = 0; y < dh; y++) {
        const srcY = Math.min(sh - 1, Math.floor((y / dh) * sh));
        for (let x = 0; x < dw; x++) {
          const srcX = Math.min(sw - 1, Math.floor((x / dw) * sw));
          const srcIdx = (srcY * sw + srcX) * 4;
          const destIdx = (y * dw + x) * 4;
          destBuf[destIdx] = srcBuf[srcIdx];
          destBuf[destIdx + 1] = srcBuf[srcIdx + 1];
          destBuf[destIdx + 2] = srcBuf[srcIdx + 2];
          destBuf[destIdx + 3] = srcBuf[srcIdx + 3];
        }
      }
    }
  }

  fillRect(x: number, y: number, w: number, h: number) {
    const buf = this.getPixelBuffer();
    const cw = this.canvas ? this.canvas.width : 1;
    const ch = this.canvas ? this.canvas.height : 1;

    let r = 0;
    let g = 0;
    let b = 0;
    const a = 255;

    if (typeof this.fillStyle === 'string') {
      const s = this.fillStyle.trim();
      if (s.startsWith('#')) {
        const hex = s.slice(1);
        if (hex.length === 3) {
          r = parseInt(hex[0] + hex[0], 16) || 0;
          g = parseInt(hex[1] + hex[1], 16) || 0;
          b = parseInt(hex[2] + hex[2], 16) || 0;
        } else if (hex.length >= 6) {
          r = parseInt(hex.substring(0, 2), 16) || 0;
          g = parseInt(hex.substring(2, 4), 16) || 0;
          b = parseInt(hex.substring(4, 6), 16) || 0;
        }
      } else if (s.startsWith('rgb')) {
        const m = s.match(/\d+/g);
        if (m && m.length >= 3) {
          r = parseInt(m[0], 10);
          g = parseInt(m[1], 10);
          b = parseInt(m[2], 10);
        }
      }
    }

    const startX = Math.max(0, Math.floor(x));
    const endX = Math.min(cw, Math.floor(x + w));
    const startY = Math.max(0, Math.floor(y));
    const endY = Math.min(ch, Math.floor(y + h));

    for (let cy = startY; cy < endY; cy++) {
      for (let cx = startX; cx < endX; cx++) {
        const idx = (cy * cw + cx) * 4;
        buf[idx] = r;
        buf[idx + 1] = g;
        buf[idx + 2] = b;
        buf[idx + 3] = a;
      }
    }
  }

  clearRect(x: number, y: number, w: number, h: number) {
    const buf = this.getPixelBuffer();
    const cw = this.canvas ? this.canvas.width : 1;
    const ch = this.canvas ? this.canvas.height : 1;
    const startX = Math.max(0, Math.floor(x));
    const endX = Math.min(cw, Math.floor(x + w));
    const startY = Math.max(0, Math.floor(y));
    const endY = Math.min(ch, Math.floor(y + h));

    for (let cy = startY; cy < endY; cy++) {
      for (let cx = startX; cx < endX; cx++) {
        const idx = (cy * cw + cx) * 4;
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 0;
      }
    }
  }

  fillText() {}
  strokeText() {}
  measureText(text: string) {
    return { width: text.length * 8 };
  }
  beginPath() {}
  moveTo() {}
  lineTo() {}
  stroke() {}
  fill() {}
  arc() {}
  arcTo() {}
  strokeRect() {}
  closePath() {}
  save() {}
  restore() {}
  translate() {}
  scale() {}
  transform() {}
  resetTransform() {}
  setLineDash() {}
  createLinearGradient() {
    return { addColorStop() {} };
  }
}

if (typeof (globalThis as any).CanvasRenderingContext2D === 'undefined') {
  (globalThis as any).CanvasRenderingContext2D = MockCanvasRenderingContext2D;
}

if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.toBlob = function (callback, type = 'image/jpeg') {
    Promise.resolve().then(() => {
      callback(new Blob(['mock-canvas-bytes'], { type }));
    });
  };

  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, contextId: string, options?: any) {
    const ctx = originalGetContext.call(this, contextId as any, options);
    if (ctx) return ctx;
    if (contextId === '2d') {
      if ((this as any).__mock2dContext) {
        return (this as any).__mock2dContext;
      }
      const mock = new ((globalThis as any).CanvasRenderingContext2D)();
      mock.canvas = this;
      (this as any).__mock2dContext = mock;
      return mock as unknown as CanvasRenderingContext2D;
    }
    return null;
  } as any;
}

if (typeof globalThis.createImageBitmap === 'undefined') {
  globalThis.createImageBitmap = async function (source: any) {
    return {
      width: source?.width || 1920,
      height: source?.height || 1440,
      close() {},
    } as unknown as ImageBitmap;
  };
}

if (typeof HTMLMediaElement !== 'undefined') {
  HTMLMediaElement.prototype.play = async function () {
    return Promise.resolve();
  };
  HTMLMediaElement.prototype.pause = function () {};
}

