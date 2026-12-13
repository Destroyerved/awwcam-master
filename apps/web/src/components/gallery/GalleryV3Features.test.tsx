import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { GalleryView } from './GalleryView';
import { useGalleryStore } from '../../stores/galleryStore';
import { getDB, closeDB } from '../../storage/db';
import { photoRepository } from '../../storage/photoRepository';
import { DEFAULT_ADJUSTMENT_VALUES } from '../../types/filter';

describe('GalleryView v3 Features (Favorites, Albums, Search, Sort)', () => {
  beforeEach(async () => {
    const db = await getDB();
    await db.clear('photos');
    await db.clear('albums');
    useGalleryStore.getState().clearGallery();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await closeDB();
  });

  it('filters by Favorites, searches by title/tag, and renders Import & Diagnostics controls', async () => {
    const p1 = await photoRepository.savePhoto({
      blob: new Blob(['p1'], { type: 'image/jpeg' }),
      filterId: 'classic',
      adjustments: DEFAULT_ADJUSTMENT_VALUES,
      aspectRatio: '4:3',
      width: 1920,
      height: 1440,
      digicamProfile: 'SUNNY COMPACT',
      filmProfileId: 'ccd-05',
      isFavorite: true,
      exifMetadata: { title: 'Kyoto Morning', tags: ['japan', 'analog'] },
    });

    const p2 = await photoRepository.savePhoto({
      blob: new Blob(['p2'], { type: 'image/jpeg' }),
      filterId: 'noir',
      adjustments: DEFAULT_ADJUSTMENT_VALUES,
      aspectRatio: '16:9',
      width: 1920,
      height: 1080,
      digicamProfile: 'LOW LIGHT',
      filmProfileId: 'ccd-04',
      isFavorite: false,
      exifMetadata: { title: 'Midnight Alley', tags: ['night'] },
    });

    render(<GalleryView onBackToCamera={() => {}} />);

    await waitFor(() => {
      expect(screen.getByTestId(`gallery-thumbnail-${p1.id}`)).toBeInTheDocument();
      expect(screen.getByTestId(`gallery-thumbnail-${p2.id}`)).toBeInTheDocument();
    });

    // Filter to Favorites
    fireEvent.click(screen.getByTestId('gallery-tab-favorites'));
    expect(screen.getByTestId(`gallery-thumbnail-${p1.id}`)).toBeInTheDocument();
    expect(screen.queryByTestId(`gallery-thumbnail-${p2.id}`)).not.toBeInTheDocument();

    // Switch back to All and search
    fireEvent.click(screen.getByTestId('gallery-tab-all'));
    fireEvent.change(screen.getByTestId('gallery-search-input'), {
      target: { value: 'Midnight' },
    });
    expect(screen.queryByTestId(`gallery-thumbnail-${p1.id}`)).not.toBeInTheDocument();
    expect(screen.getByTestId(`gallery-thumbnail-${p2.id}`)).toBeInTheDocument();

    expect(screen.getByTestId('gallery-import-btn')).toBeInTheDocument();
    expect(screen.getByTestId('gallery-diagnostics-btn')).toBeInTheDocument();
  });
});
