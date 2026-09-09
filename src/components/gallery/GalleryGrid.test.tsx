import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GalleryGrid } from './GalleryGrid';
import { PhotoMetadata } from '../../types/gallery';

describe('GalleryGrid Component', () => {
  const generateMockPhotos = (count: number): PhotoMetadata[] => {
    return Array.from({ length: count }, (_, i) => ({
      id: `photo-${i + 1}`,
      timestamp: Date.now() - i * 10000,
      width: 1920,
      height: 1440,
      aspectRatio: '4:3',
      filterId: i % 2 === 0 ? 'vintage_warm' : 'noir_film',
      mimeType: 'image/jpeg',
      fileSize: 102400 + i * 500,
      thumbnailBlob: new Blob([`thumb-${i}`], { type: 'image/jpeg' }),
    }));
  };

  it('renders all photos in grid smoothly for 25+ photos', () => {
    const photos = generateMockPhotos(25);
    const handleSelect = vi.fn();

    render(<GalleryGrid photos={photos} onSelectPhoto={handleSelect} />);

    expect(screen.getByTestId('gallery-grid')).toBeInTheDocument();
    expect(screen.getByTestId('gallery-thumbnail-photo-1')).toBeInTheDocument();
    expect(screen.getByTestId('gallery-thumbnail-photo-25')).toBeInTheDocument();
  });

  it('triggers onSelectPhoto when a thumbnail in the grid is clicked', () => {
    const photos = generateMockPhotos(5);
    const handleSelect = vi.fn();

    render(<GalleryGrid photos={photos} onSelectPhoto={handleSelect} />);

    fireEvent.click(screen.getByTestId('gallery-thumbnail-photo-3'));
    expect(handleSelect).toHaveBeenCalledWith('photo-3', expect.any(Object));
  });
});
