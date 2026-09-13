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
  drawImage() {}
  clearRect() {}
  getImageData(_x = 0, _y = 0, w = 1, h = 1) {
    const width = w || (this.canvas ? this.canvas.width : 1) || 1;
    const height = h || (this.canvas ? this.canvas.height : 1) || 1;
    return {
      data: new Uint8ClampedArray(4 * width * height),
      width,
      height,
    };
  }
  putImageData() {}
  fillRect() {}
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
  closePath() {}
  save() {}
  restore() {}
  translate() {}
  scale() {}
  transform() {}
  resetTransform() {}
  setLineDash() {}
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
      const mock = new ((globalThis as any).CanvasRenderingContext2D)();
      mock.canvas = this;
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

