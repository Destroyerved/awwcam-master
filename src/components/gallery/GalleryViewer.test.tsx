import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { GalleryViewer } from './GalleryViewer';
import { photoRepository } from '../../storage/photoRepository';
import { useGalleryStore } from '../../stores/galleryStore';
import { PhotoMetadata } from '../../types/gallery';
import { DEFAULT_ADJUSTMENT_VALUES } from '../../types/filter';

describe('GalleryViewer Component', () => {
  const mockPhotos: PhotoMetadata[] = [
    {
      id: 'photo-1',
      timestamp: 1718000000000,
      width: 1920,
      height: 1440,
      aspectRatio: '4:3',
      filterId: 'noir_film',
      mimeType: 'image/jpeg',
      fileSize: 102400,
      thumbnailBlob: new Blob(['thumb-1']),
      fullBlob: new Blob(['full-1']),
    },
    {
      id: 'photo-2',
      timestamp: 1718001000000,
      width: 1920,
      height: 1080,
      aspectRatio: '16:9',
      filterId: 'vintage_warm',
      mimeType: 'image/jpeg',
      fileSize: 102400,
      thumbnailBlob: new Blob(['thumb-2']),
      fullBlob: new Blob(['full-2']),
    },
    {
      id: 'photo-3',
      timestamp: 1718002000000,
      width: 1080,
      height: 1080,
      aspectRatio: '1:1',
      filterId: 'vibrant_color',
      mimeType: 'image/jpeg',
      fileSize: 102400,
      thumbnailBlob: new Blob(['thumb-3']),
      fullBlob: new Blob(['full-3']),
    },
  ];

  beforeEach(() => {
    useGalleryStore.setState({
      photoMetadataList: [...mockPhotos],
      selectedPhotoId: 'photo-1',
    });

    vi.spyOn(photoRepository, 'getPhoto').mockImplementation(async (id: string) => {
      const match = mockPhotos.find((p) => p.id === id);
      if (!match) return undefined;
      return {
        id: match.id,
        blob: new Blob([`full-blob-${id}`]),
        thumbnailBlob: new Blob([`thumb-blob-${id}`]),
        timestamp: match.timestamp,
        filterId: match.filterId || 'normal',
        adjustments: DEFAULT_ADJUSTMENT_VALUES,
        aspectRatio: match.aspectRatio,
        width: match.width,
        height: match.height,
        filename: `awwcam_${id}.jpg`,
      };
    });

    vi.spyOn(photoRepository, 'deletePhoto').mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads full-resolution photo and preloads adjacent photos', async () => {
    render(
      <GalleryViewer
        photoId="photo-2"
        photos={mockPhotos}
        onClose={() => {}}
        onSelectPhoto={() => {}}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('viewer-main-image')).toBeInTheDocument();
    });

    // photo-2 should be loaded, and photo-1 & photo-3 preloaded in 3-photo sliding window
    expect(photoRepository.getPhoto).toHaveBeenCalledWith('photo-2');
    expect(photoRepository.getPhoto).toHaveBeenCalledWith('photo-1');
    expect(photoRepository.getPhoto).toHaveBeenCalledWith('photo-3');

    expect(screen.getByTestId('viewer-index-counter')).toHaveTextContent('2/3');
    expect(screen.getByTestId('viewer-metadata')).toHaveTextContent('1920×1080');
    expect(screen.getByTestId('viewer-metadata')).toHaveTextContent('16:9');
    expect(screen.getByTestId('viewer-metadata')).toHaveTextContent('VINTAGE WARM');
  });

  it('navigates to next photo on next button click', async () => {
    const handleSelect = vi.fn();
    render(
      <GalleryViewer
        photoId="photo-1"
        photos={mockPhotos}
        onClose={() => {}}
        onSelectPhoto={handleSelect}
      />
    );

    const nextBtn = screen.getByTestId('viewer-next-btn');
    expect(nextBtn).toBeEnabled();
    fireEvent.click(nextBtn);

    await waitFor(() => {
      expect(handleSelect).toHaveBeenCalledWith('photo-2');
    });
  });

  it('disables prev button when on first photo and next button on last photo', async () => {
    const { rerender } = render(
      <GalleryViewer
        photoId="photo-1"
        photos={mockPhotos}
        onClose={() => {}}
        onSelectPhoto={() => {}}
      />
    );

    expect(screen.getByTestId('viewer-prev-btn')).toBeDisabled();
    expect(screen.getByTestId('viewer-next-btn')).toBeEnabled();

    await act(async () => {
      rerender(
        <GalleryViewer
          photoId="photo-3"
          photos={mockPhotos}
          onClose={() => {}}
          onSelectPhoto={() => {}}
        />
      );
    });

    expect(screen.getByTestId('viewer-prev-btn')).toBeEnabled();
    expect(screen.getByTestId('viewer-next-btn')).toBeDisabled();
  });

  it('handles keyboard navigation (ArrowLeft, ArrowRight, Escape)', async () => {
    const handleSelect = vi.fn();
    const handleClose = vi.fn();

    render(
      <GalleryViewer
        photoId="photo-2"
        photos={mockPhotos}
        onClose={handleClose}
        onSelectPhoto={handleSelect}
      />
    );

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    await waitFor(() => {
      expect(handleSelect).toHaveBeenCalledWith('photo-3');
    });

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    await waitFor(() => {
      expect(handleSelect).toHaveBeenCalledWith('photo-1');
    });

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(handleClose).toHaveBeenCalledTimes(1);
    });
  });

  it('handles horizontal swipe gestures with velocity release', async () => {
    const handleSelect = vi.fn();
    render(
      <GalleryViewer
        photoId="photo-2"
        photos={mockPhotos}
        onClose={() => {}}
        onSelectPhoto={handleSelect}
      />
    );

    const mainTrack = screen.getByRole('dialog').querySelector('main')!;

    // Swipe Left (drag left -> next photo)
    fireEvent.pointerDown(mainTrack, { clientX: 300, pointerId: 1 });
    fireEvent.pointerMove(mainTrack, { clientX: 40, pointerId: 1 });
    fireEvent.pointerUp(mainTrack, { clientX: 40, pointerId: 1 });

    await waitFor(() => {
      expect(handleSelect).toHaveBeenCalledWith('photo-3');
    });
  });

  it('triggers download on DOWNLOAD button click', async () => {
    render(
      <GalleryViewer
        photoId="photo-1"
        photos={mockPhotos}
        onClose={() => {}}
        onSelectPhoto={() => {}}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('viewer-main-image')).toBeInTheDocument();
    });

    const downloadBtn = screen.getByTestId('viewer-download-btn');
    fireEvent.click(downloadBtn);

    expect(screen.getByTestId('viewer-feedback')).toHaveTextContent('IMAGE DOWNLOADED');
  });

  it('animates photo deletion and triggers photoRepository.deletePhoto', async () => {
    const handleSelect = vi.fn();
    const handleClose = vi.fn();

    render(
      <GalleryViewer
        photoId="photo-2"
        photos={mockPhotos}
        onClose={handleClose}
        onSelectPhoto={handleSelect}
      />
    );

    const deleteBtn = screen.getByTestId('viewer-delete-btn');
    fireEvent.click(deleteBtn);

    await waitFor(() => {
      expect(useGalleryStore.getState().photoMetadataList.map((p) => p.id)).toEqual(['photo-1', 'photo-3']);
      expect(handleSelect).toHaveBeenCalledWith('photo-3');
      expect(photoRepository.deletePhoto).toHaveBeenCalledWith('photo-2');
    });
  });

  it('closes viewer when deleting the last remaining photo', async () => {
    const singlePhoto = [mockPhotos[0]];
    useGalleryStore.setState({ photoMetadataList: singlePhoto });
    const handleClose = vi.fn();

    render(
      <GalleryViewer
        photoId="photo-1"
        photos={singlePhoto}
        onClose={handleClose}
        onSelectPhoto={() => {}}
      />
    );

    const deleteBtn = screen.getByTestId('viewer-delete-btn');
    fireEvent.click(deleteBtn);

    await waitFor(() => {
      expect(useGalleryStore.getState().photoMetadataList).toEqual([]);
      expect(handleClose).toHaveBeenCalledTimes(1);
      expect(photoRepository.deletePhoto).toHaveBeenCalledWith('photo-1');
    });
  });
});
