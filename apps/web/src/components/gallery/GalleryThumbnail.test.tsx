import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { GalleryThumbnail } from './GalleryThumbnail';
import { PhotoMetadata } from '../../types/gallery';

describe('GalleryThumbnail Component', () => {
  let mockCreateObjectURL: any;
  let mockRevokeObjectURL: any;
  let observerCallbacks: ((entries: IntersectionObserverEntry[]) => void)[] = [];

  const mockPhoto: PhotoMetadata = {
    id: 'test-photo-123',
    timestamp: 1718000000000,
    width: 1920,
    height: 1440,
    aspectRatio: '4:3',
    filterId: 'bw_high_contrast',
    mimeType: 'image/jpeg',
    fileSize: 102400,
    thumbnailBlob: new Blob(['mock-thumb-data'], { type: 'image/jpeg' }),
  };

  beforeEach(() => {
    observerCallbacks = [];
    mockCreateObjectURL = vi.fn().mockReturnValue('blob:awwcam/thumb-123');
    mockRevokeObjectURL = vi.fn();
    globalThis.URL.createObjectURL = mockCreateObjectURL;
    globalThis.URL.revokeObjectURL = mockRevokeObjectURL;

    // Mock IntersectionObserver to allow manual trigger
    globalThis.IntersectionObserver = class MockIntersectionObserver {
      readonly root = null;
      readonly rootMargin = '';
      readonly thresholds = [];
      private cb: any;

      constructor(callback: any) {
        this.cb = callback;
        observerCallbacks.push(callback);
      }
      observe() {
        // Automatically trigger intersection by default in standard setup
        this.cb([{ isIntersecting: true } as unknown as IntersectionObserverEntry]);
      }
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    } as any;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('renders thumbnail with filter badge and aspect ratio', () => {
    render(<GalleryThumbnail photo={mockPhoto} onClick={() => {}} />);

    expect(screen.getByTestId('gallery-thumbnail-test-photo-123')).toBeInTheDocument();
    expect(screen.getByText('bw high contrast')).toBeInTheDocument();
    expect(screen.getByText('4:3')).toBeInTheDocument();
  });

  it('creates object URL when intersecting and renders img', () => {
    render(<GalleryThumbnail photo={mockPhoto} onClick={() => {}} />);

    expect(mockCreateObjectURL).toHaveBeenCalledWith(mockPhoto.thumbnailBlob);
    const img = screen.getByRole('img', { name: /Thumbnail/ });
    expect(img).toHaveAttribute('src', 'blob:awwcam/thumb-123');
  });

  it('revokes object URL when leaving viewport', () => {
    render(<GalleryThumbnail photo={mockPhoto} onClick={() => {}} />);
    expect(mockCreateObjectURL).toHaveBeenCalledTimes(1);

    // Simulate scrolled offscreen (isIntersecting: false)
    act(() => {
      observerCallbacks.forEach((cb) => {
        cb([{ isIntersecting: false } as unknown as IntersectionObserverEntry]);
      });
    });

    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:awwcam/thumb-123');
  });

  it('revokes object URL on unmount', () => {
    const { unmount } = render(<GalleryThumbnail photo={mockPhoto} onClick={() => {}} />);
    expect(mockCreateObjectURL).toHaveBeenCalled();

    unmount();
    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:awwcam/thumb-123');
  });

  it('calls onClick with photo id when clicked', () => {
    const handleClick = vi.fn();
    render(<GalleryThumbnail photo={mockPhoto} onClick={handleClick} />);

    fireEvent.click(screen.getByTestId('gallery-thumbnail-test-photo-123'));
    expect(handleClick).toHaveBeenCalledWith('test-photo-123', expect.any(Object));
  });
});
