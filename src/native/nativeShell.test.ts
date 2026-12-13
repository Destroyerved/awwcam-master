import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const gallery = vi.hoisted(() => ({
  savePhoto: vi.fn(),
  registeredName: null as string | null,
}));

const app = vi.hoisted(() => ({
  backHandler: null as null | (() => void),
  resumeHandler: null as null | (() => void),
  minimizeApp: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@capacitor/core', () => ({
  registerPlugin: (name: string) => {
    gallery.registeredName = name;
    // Like Capacitor's native proxy, every property is a native call, including `then`
    return {
      savePhoto: gallery.savePhoto,
      then: () => {
        throw new Error(`"${name}.then()" is not implemented on android`);
      },
    };
  },
}));

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn(async (event: string, handler: () => void) => {
      if (event === 'backButton') app.backHandler = handler;
      if (event === 'resume') app.resumeHandler = handler;
      return { remove: vi.fn() };
    }),
    minimizeApp: app.minimizeApp,
  },
}));

const setNative = (native: boolean) => {
  (window as Window & { Capacitor?: unknown }).Capacitor = native ? { isNativePlatform: () => true } : undefined;
};

describe('Android app shell', () => {
  beforeEach(() => {
    vi.resetModules();
    gallery.savePhoto.mockReset();
    gallery.savePhoto.mockResolvedValue({ uri: 'content://media/external/images/media/42' });
    app.backHandler = null;
    app.resumeHandler = null;
    app.minimizeApp.mockClear();
  });

  afterEach(() => {
    setNative(false);
  });

  it('saves photos through the AwwcamGallery plugin as base64 JPEG', async () => {
    setNative(true);
    const { savePhotoToDevice } = await import('../utils/fileSaver');
    const blob = new Blob(['jpeg-bytes'], { type: 'image/jpeg' });

    const result = await savePhotoToDevice({ blob, filename: 'awwcam-1.jpg' });

    expect(result).toEqual({ success: true, method: 'saved_to_gallery', cancelled: false });
    expect(gallery.registeredName).toBe('AwwcamGallery');
    expect(gallery.savePhoto).toHaveBeenCalledWith({
      data: btoa('jpeg-bytes'),
      fileName: 'awwcam-1.jpg',
      mimeType: 'image/jpeg',
    });
  });

  it('reports a failed gallery save instead of pretending it downloaded', async () => {
    setNative(true);
    gallery.savePhoto.mockRejectedValue(new Error('disk full'));
    const { savePhotoToDevice } = await import('../utils/fileSaver');

    const result = await savePhotoToDevice({ blob: new Blob(['x'], { type: 'image/jpeg' }) });

    expect(result.success).toBe(false);
    expect(result.method).toBe('saved_to_gallery');
  });

  it('closes what is open on back, and backgrounds the app from a clear camera or the landing screen', async () => {
    setNative(true);
    // Import after resetModules so the test and the shell share one store instance
    const { useUIStore } = await import('../stores/uiStore');
    const { initNativeShell } = await import('./nativeShell');
    await initNativeShell();
    expect(app.backHandler).toBeTypeOf('function');

    const escapes: string[] = [];
    const onKey = (event: KeyboardEvent) => escapes.push(event.key);
    window.addEventListener('keydown', onKey);

    // A sheet is open: back closes it
    useUIStore.setState({ currentScreen: 'camera', activeSidebar: 'filters', activePanel: 'none' });
    app.backHandler!();
    expect(escapes).toEqual(['Escape']);
    expect(app.minimizeApp).not.toHaveBeenCalled();

    // Nothing open on the camera: back leaves the app, like a phone camera
    useUIStore.setState({ activeSidebar: 'none' });
    app.backHandler!();
    expect(app.minimizeApp).toHaveBeenCalledTimes(1);

    useUIStore.setState({ currentScreen: 'landing' });
    app.backHandler!();
    expect(app.minimizeApp).toHaveBeenCalledTimes(2);
    expect(escapes).toEqual(['Escape']);

    window.removeEventListener('keydown', onKey);
  });

  it('re-broadcasts the activity resume so the camera can retry', async () => {
    setNative(true);
    const { initNativeShell } = await import('./nativeShell');
    const { NATIVE_RESUME_EVENT } = await import('./events');
    await initNativeShell();

    const onResume = vi.fn();
    window.addEventListener(NATIVE_RESUME_EVENT, onResume);
    app.resumeHandler!();
    window.removeEventListener(NATIVE_RESUME_EVENT, onResume);

    expect(onResume).toHaveBeenCalledTimes(1);
  });

  it('does nothing in the browser', async () => {
    setNative(false);
    const { initNativeShell } = await import('./nativeShell');
    await initNativeShell();
    expect(app.backHandler).toBeNull();
  });
});
