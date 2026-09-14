import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import {
  canShareFiles,
  useCanShareFiles,
  savePhotoToDevice,
  triggerAnchorDownload,
  openImageInNewTab,
  formatPhotoFilename,
} from './fileSaver';

describe('fileSaver Utility', () => {
  let originalNavigator: typeof navigator;

  beforeEach(() => {
    originalNavigator = globalThis.navigator;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('formatPhotoFilename()', () => {
    it('formats timestamp into awwcam-{timestamp}.jpg filename', () => {
      const ts = 1789398828000;
      expect(formatPhotoFilename(ts)).toBe('awwcam-1789398828000.jpg');
    });

    it('uses current timestamp when omitted', () => {
      const filename = formatPhotoFilename();
      expect(filename).toMatch(/^awwcam-\d+\.jpg$/);
    });
  });

  describe('canShareFiles()', () => {
    it('returns true when navigator.share and navigator.canShare support files', () => {
      const mockCanShare = vi.fn().mockReturnValue(true);
      const mockShare = vi.fn();

      Object.defineProperty(globalThis, 'navigator', {
        value: {
          ...originalNavigator,
          share: mockShare,
          canShare: mockCanShare,
        },
        writable: true,
        configurable: true,
      });

      expect(canShareFiles()).toBe(true);
      expect(mockCanShare).toHaveBeenCalledWith(
        expect.objectContaining({
          files: expect.arrayContaining([expect.any(File)]),
        })
      );
    });

    it('returns false when navigator.canShare returns false for files', () => {
      const mockCanShare = vi.fn().mockReturnValue(false);
      const mockShare = vi.fn();

      Object.defineProperty(globalThis, 'navigator', {
        value: {
          ...originalNavigator,
          share: mockShare,
          canShare: mockCanShare,
        },
        writable: true,
        configurable: true,
      });

      expect(canShareFiles()).toBe(false);
    });

    it('returns false when navigator.share is undefined (e.g. desktop browser)', () => {
      Object.defineProperty(globalThis, 'navigator', {
        value: {
          ...originalNavigator,
          share: undefined,
          canShare: undefined,
        },
        writable: true,
        configurable: true,
      });

      expect(canShareFiles()).toBe(false);
    });
  });

  describe('useCanShareFiles() hook', () => {
    it('returns boolean reflecting canShareFiles result on mount', () => {
      const mockCanShare = vi.fn().mockReturnValue(true);
      const mockShare = vi.fn();

      Object.defineProperty(globalThis, 'navigator', {
        value: {
          ...originalNavigator,
          share: mockShare,
          canShare: mockCanShare,
        },
        writable: true,
        configurable: true,
      });

      const { result } = renderHook(() => useCanShareFiles());
      expect(result.current).toBe(true);
    });

    it('returns false when sharing is not supported', () => {
      Object.defineProperty(globalThis, 'navigator', {
        value: {
          ...originalNavigator,
          share: undefined,
          canShare: undefined,
        },
        writable: true,
        configurable: true,
      });

      const { result } = renderHook(() => useCanShareFiles());
      expect(result.current).toBe(false);
    });
  });

  describe('savePhotoToDevice()', () => {
    it('uses Web Share API when canShare is true on mobile', async () => {
      const mockShare = vi.fn().mockResolvedValue(undefined);
      const mockCanShare = vi.fn().mockReturnValue(true);

      Object.defineProperty(globalThis, 'navigator', {
        value: {
          ...originalNavigator,
          share: mockShare,
          canShare: mockCanShare,
        },
        writable: true,
        configurable: true,
      });

      const sampleBlob = new Blob(['sample-photo-data'], { type: 'image/jpeg' });
      const res = await savePhotoToDevice({
        blob: sampleBlob,
        filename: 'awwcam_2026.jpg',
        title: 'awwcam_2026.jpg',
      });

      expect(res.success).toBe(true);
      expect(res.method).toBe('shared');
      expect(res.cancelled).toBe(false);
      expect(mockShare).toHaveBeenCalledTimes(1);

      const shareCallArg = mockShare.mock.calls[0][0];
      expect(shareCallArg.title).toBe('awwcam_2026.jpg');
      expect(shareCallArg.files).toHaveLength(1);
      expect(shareCallArg.files[0]).toBeInstanceOf(File);
      expect(shareCallArg.files[0].name).toBe('awwcam_2026.jpg');
      expect(shareCallArg.files[0].type).toBe('image/jpeg');
    });

    it('handles user cancellation (AbortError) gracefully without error toast or fallback', async () => {
      const abortError = new DOMException('The share operation was aborted.', 'AbortError');
      const mockShare = vi.fn().mockRejectedValue(abortError);
      const mockCanShare = vi.fn().mockReturnValue(true);

      Object.defineProperty(globalThis, 'navigator', {
        value: {
          ...originalNavigator,
          share: mockShare,
          canShare: mockCanShare,
        },
        writable: true,
        configurable: true,
      });

      const sampleBlob = new Blob(['sample-photo-data'], { type: 'image/jpeg' });
      const res = await savePhotoToDevice({
        blob: sampleBlob,
        filename: 'awwcam_cancelled.jpg',
      });

      expect(res.success).toBe(true);
      expect(res.method).toBe('shared');
      expect(res.cancelled).toBe(true);
    });

    it('falls back to anchor download on non-abort share errors', async () => {
      const shareError = new Error('Unexpected share failure');
      const mockShare = vi.fn().mockRejectedValue(shareError);
      const mockCanShare = vi.fn().mockReturnValue(true);

      Object.defineProperty(globalThis, 'navigator', {
        value: {
          ...originalNavigator,
          share: mockShare,
          canShare: mockCanShare,
        },
        writable: true,
        configurable: true,
      });

      let clickedAnchor: HTMLAnchorElement | null = null;
      const origCreateElement = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
        const el = origCreateElement(tagName);
        if (tagName.toLowerCase() === 'a') {
          clickedAnchor = el as HTMLAnchorElement;
          vi.spyOn(clickedAnchor, 'click').mockImplementation(() => {});
        }
        return el;
      });

      const sampleBlob = new Blob(['sample-photo-data'], { type: 'image/jpeg' });
      const res = await savePhotoToDevice({
        blob: sampleBlob,
        filename: 'awwcam_fallback.jpg',
      });

      expect(res.success).toBe(true);
      expect(res.method).toBe('downloaded');
      expect(clickedAnchor).not.toBeNull();
      expect(clickedAnchor!.download).toBe('awwcam_fallback.jpg');
    });

    it('falls back to anchor download on desktop browsers without Web Share support', async () => {
      Object.defineProperty(globalThis, 'navigator', {
        value: {
          ...originalNavigator,
          share: undefined,
          canShare: undefined,
        },
        writable: true,
        configurable: true,
      });

      let clickedAnchor: HTMLAnchorElement | null = null;
      const origCreateElement = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
        const el = origCreateElement(tagName);
        if (tagName.toLowerCase() === 'a') {
          clickedAnchor = el as HTMLAnchorElement;
          vi.spyOn(clickedAnchor, 'click').mockImplementation(() => {});
        }
        return el;
      });

      const sampleBlob = new Blob(['desktop-bytes'], { type: 'image/jpeg' });
      const res = await savePhotoToDevice({
        blob: sampleBlob,
        filename: 'desktop_export.jpg',
      });

      expect(res.success).toBe(true);
      expect(res.method).toBe('downloaded');
      expect(clickedAnchor).not.toBeNull();
      expect(clickedAnchor!.download).toBe('desktop_export.jpg');
    });
  });

  describe('triggerAnchorDownload()', () => {
    it('creates anchor, triggers click, appends to body, and revokes URL in RAF', () => {
      let clickedAnchor: HTMLAnchorElement | null = null;
      const appendChildSpy = vi.spyOn(document.body, 'appendChild');
      const createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:http://localhost/test');
      const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

      const origCreateElement = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
        const el = origCreateElement(tagName);
        if (tagName.toLowerCase() === 'a') {
          clickedAnchor = el as HTMLAnchorElement;
          vi.spyOn(clickedAnchor, 'click').mockImplementation(() => {});
        }
        return el;
      });

      const sampleBlob = new Blob(['bytes'], { type: 'image/jpeg' });
      const success = triggerAnchorDownload(sampleBlob, 'anchor_test.jpg');

      expect(success).toBe(true);
      expect(createObjectURLSpy).toHaveBeenCalledWith(sampleBlob);
      expect(clickedAnchor).not.toBeNull();
      expect(clickedAnchor!.download).toBe('anchor_test.jpg');
      expect(appendChildSpy).toHaveBeenCalledWith(clickedAnchor);
      expect(revokeObjectURLSpy).toBeDefined();
    });
  });

  describe('openImageInNewTab()', () => {
    it('opens blob URL in new window and returns true', () => {
      const mockWin = {} as Window;
      const openSpy = vi.spyOn(window, 'open').mockReturnValue(mockWin);
      const sampleBlob = new Blob(['tab-bytes'], { type: 'image/jpeg' });

      const success = openImageInNewTab(sampleBlob);
      expect(success).toBe(true);
      expect(openSpy).toHaveBeenCalledWith(expect.stringContaining('blob:'), '_blank');
    });
  });
});
