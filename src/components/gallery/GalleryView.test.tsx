import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { GalleryView } from './GalleryView';
import { photoRepository } from '../../storage/photoRepository';
import { useGalleryStore } from '../../stores/galleryStore';
import { useUIStore } from '../../stores/uiStore';
import { DEFAULT_ADJUSTMENT_VALUES } from '../../types/filter';

describe('GalleryView Component', () => {
  const mockMetadataRecords = [
    {
      id: 'stored-1',
      thumbnailBlob: new Blob(['thumb-1'], { type: 'image/jpeg' }),
      timestamp: 1718000000000,
      syncStatus: 'LOCAL' as const,
      filterId: 'noir_film',
      adjustments: DEFAULT_ADJUSTMENT_VALUES,
      aspectRatio: '4:3' as const,
      width: 1920,
      height: 1440,
      filename: 'awwcam_1.jpg',
    },
    {
      id: 'stored-2',
      thumbnailBlob: new Blob(['thumb-2'], { type: 'image/jpeg' }),
      timestamp: 1718001000000,
      syncStatus: 'LOCAL' as const,
      filterId: 'vintage_warm',
      adjustments: DEFAULT_ADJUSTMENT_VALUES,
      aspectRatio: '16:9' as const,
      width: 1920,
      height: 1080,
      filename: 'awwcam_2.jpg',
    },
  ];

  beforeEach(() => {
    useGalleryStore.getState().clearGallery();
    useUIStore.getState().resetUI();
    useUIStore.getState().setActivePanel('gallery');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hydrates photos from photoRepository on mount and displays grid', async () => {
    vi.spyOn(photoRepository, 'getAllPhotoMetadata').mockResolvedValue([...mockMetadataRecords]);

    render(<GalleryView />);

    await waitFor(() => {
      expect(screen.getByTestId('gallery-grid')).toBeInTheDocument();
    });

    expect(photoRepository.getAllPhotoMetadata).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('gallery-count-badge')).toHaveTextContent('DARKROOM [2]');
    expect(screen.getByTestId('gallery-thumbnail-stored-1')).toBeInTheDocument();
    expect(screen.getByTestId('gallery-thumbnail-stored-2')).toBeInTheDocument();
  });

  it('renders EmptyState and privacy disclosure badge when no photos exist', async () => {
    vi.spyOn(photoRepository, 'getAllPhotoMetadata').mockResolvedValue([]);

    render(<GalleryView />);

    await waitFor(() => {
      expect(screen.getByTestId('gallery-empty-state')).toBeInTheDocument();
    });

    expect(screen.getByText('DARKROOM IS EMPTY')).toBeInTheDocument();
    expect(screen.getByTestId('storage-disclosure-badge')).toHaveTextContent(
      'ON-DEVICE STORAGE • ZERO CLOUD SYNC'
    );
  });

  it('returns to camera when clicking CAPTURE PHOTO on empty state', async () => {
    vi.spyOn(photoRepository, 'getAllPhotoMetadata').mockResolvedValue([]);
    const handleBack = vi.fn();

    render(<GalleryView onBackToCamera={handleBack} />);

    await waitFor(() => {
      expect(screen.getByTestId('empty-capture-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('empty-capture-btn'));
    expect(handleBack).toHaveBeenCalledTimes(1);
  });

  it('returns to camera when clicking ← CAMERA header button', async () => {
    vi.spyOn(photoRepository, 'getAllPhotoMetadata').mockResolvedValue([...mockMetadataRecords]);
    const handleBack = vi.fn();

    render(<GalleryView onBackToCamera={handleBack} />);

    await waitFor(() => {
      expect(screen.getByTestId('gallery-camera-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('gallery-camera-btn'));
    expect(handleBack).toHaveBeenCalledTimes(1);
  });

  it('opens GalleryViewer when selecting a photo and closes on viewer back', async () => {
    vi.spyOn(photoRepository, 'getAllPhotoMetadata').mockResolvedValue([...mockMetadataRecords]);
    vi.spyOn(photoRepository, 'getPhoto').mockResolvedValue({
      ...mockMetadataRecords[0],
      blob: new Blob(['blob-1'], { type: 'image/jpeg' }),
    });

    render(<GalleryView />);

    await waitFor(() => {
      expect(screen.getByTestId('gallery-thumbnail-stored-1')).toBeInTheDocument();
    });

    // Click thumbnail to select photo
    fireEvent.click(screen.getByTestId('gallery-thumbnail-stored-1'));

    await waitFor(() => {
      expect(screen.getByTestId('gallery-viewer')).toBeInTheDocument();
    });

    // Click back in viewer
    fireEvent.click(screen.getByTestId('viewer-back-btn'));

    await waitFor(() => {
      expect(screen.queryByTestId('gallery-viewer')).not.toBeInTheDocument();
    });
  });
});
