import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PhotoModeCard } from './PhotoModeCard';
import { PhotoModeCarousel } from './PhotoModeCarousel';
import { PhotoModeControls } from './PhotoModeControls';
import { PhotoModePanel } from './PhotoModePanel';
import { useFilterStore } from '../../stores/filterStore';
import { PHOTO_MODE_REGISTRY, getPhotoModeById } from '../../photoModes';

describe('PhotoMode Components', () => {
  beforeEach(() => {
    useFilterStore.getState().resetFilter();
  });

  describe('PhotoModeCard', () => {
    it('renders mode name, title description, and visual motif', () => {
      const crtMode = getPhotoModeById('crt');
      const onSelect = vi.fn();

      render(
        <PhotoModeCard
          mode={crtMode}
          isActive={false}
          onSelect={onSelect}
        />
      );

      expect(screen.getByText('CRT')).toBeInTheDocument();
      expect(screen.getByTestId('photo-mode-card-crt')).toHaveAttribute('title', crtMode.description);
      expect(screen.queryByTestId('photo-mode-active-crt')).not.toBeInTheDocument();

      fireEvent.click(screen.getByTestId('photo-mode-card-crt'));
      expect(onSelect).toHaveBeenCalledWith(crtMode);
    });

    it('shows active indicator dot when isActive is true', () => {
      const oneBitMode = getPhotoModeById('1-bit');
      render(
        <PhotoModeCard
          mode={oneBitMode}
          isActive={true}
          onSelect={vi.fn()}
        />
      );

      expect(screen.getByTestId('photo-mode-active-1-bit')).toBeInTheDocument();
      const card = screen.getByTestId('photo-mode-card-1-bit');
      expect(card).toHaveAttribute('aria-checked', 'true');
    });
  });

  describe('PhotoModeCarousel', () => {
    it('renders concise labels for all 8 photo modes in registry', () => {
      render(<PhotoModeCarousel />);

      PHOTO_MODE_REGISTRY.forEach((mode) => {
        expect(screen.getByTestId(`photo-mode-card-${mode.id}`)).toBeInTheDocument();
      });

      expect(screen.getByText('NONE')).toBeInTheDocument();
      expect(screen.getByText('CRT')).toBeInTheDocument();
      expect(screen.getByText('1-BIT')).toBeInTheDocument();
      expect(screen.getByText('NIGHT')).toBeInTheDocument();
      expect(screen.getByText('RECEIPT')).toBeInTheDocument();
      expect(screen.getByText('DEPTH')).toBeInTheDocument();
      expect(screen.getByText('BLOB')).toBeInTheDocument();
      expect(screen.getByText('MOSH')).toBeInTheDocument();
    });

    it('renders micro description readout when active mode is not none', () => {
      useFilterStore.getState().setActivePhotoModeId('crt');
      render(<PhotoModeCarousel />);

      expect(screen.getByTestId('photo-mode-description-readout')).toBeInTheDocument();
      expect(screen.getByText(/Curved cathode ray tube/i)).toBeInTheDocument();
    });

    it('changes active photo mode on card click', () => {
      render(<PhotoModeCarousel />);

      const nvCard = screen.getByTestId('photo-mode-card-night-vision');
      fireEvent.click(nvCard);

      expect(useFilterStore.getState().activePhotoModeId).toBe('night-vision');
    });

    it('navigates with keyboard arrow keys', () => {
      render(<PhotoModeCarousel />);

      const carousel = screen.getByTestId('photo-mode-carousel');

      // ArrowRight -> CRT
      fireEvent.keyDown(carousel, { key: 'ArrowRight' });
      expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

      // ArrowRight -> 1-BIT
      fireEvent.keyDown(carousel, { key: 'ArrowRight' });
      expect(useFilterStore.getState().activePhotoModeId).toBe('1-bit');

      // ArrowLeft -> CRT
      fireEvent.keyDown(carousel, { key: 'ArrowLeft' });
      expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

      // Home -> NONE
      fireEvent.keyDown(carousel, { key: 'Home' });
      expect(useFilterStore.getState().activePhotoModeId).toBe('none');
    });
  });

  describe('PhotoModeControls', () => {
    it('renders nothing when active mode is NONE', () => {
      useFilterStore.getState().setActivePhotoModeId('none');
      const { container } = render(<PhotoModeControls />);
      expect(container.firstChild).toBeNull();
    });

    it('renders CRT controls when CRT is active', () => {
      useFilterStore.getState().setActivePhotoModeId('crt');
      render(<PhotoModeControls />);

      expect(screen.getByTestId('photo-mode-controls')).toBeInTheDocument();
      expect(screen.getByTestId('crt-controls')).toBeInTheDocument();
      expect(screen.getByTestId('crt-phosphor-green')).toBeInTheDocument();
      expect(screen.getByTestId('crt-toggle-bloom')).toBeInTheDocument();
    });

    it('renders 1-BIT controls when 1-BIT is active', () => {
      useFilterStore.getState().setActivePhotoModeId('1-bit');
      render(<PhotoModeControls />);

      expect(screen.getByTestId('photo-mode-controls')).toBeInTheDocument();
      expect(screen.getByTestId('onebit-controls')).toBeInTheDocument();
      expect(screen.getByText('BAYER 8×8')).toBeInTheDocument();
      expect(screen.getByTestId('onebit-palette-mono')).toBeInTheDocument();
      expect(screen.getByTestId('onebit-palette-gameboy')).toBeInTheDocument();
      expect(screen.getByTestId('onebit-matrix-4x4')).toBeInTheDocument();

      // Switch matrix
      fireEvent.click(screen.getByTestId('onebit-matrix-4x4'));
      expect(useFilterStore.getState().oneBitMatrix).toBe('4x4');

      // Switch palette
      fireEvent.click(screen.getByTestId('onebit-palette-gameboy'));
      expect(useFilterStore.getState().oneBitPalette).toBe('gameboy');
    });


    it('renders Night Vision controls when Night Vision is active', () => {
      useFilterStore.getState().setActivePhotoModeId('night-vision');
      render(<PhotoModeControls />);

      expect(screen.getByTestId('photo-mode-controls')).toBeInTheDocument();
      expect(screen.getByTestId('night-vision-controls')).toBeInTheDocument();
      expect(screen.getByTestId('nv-phosphor-white')).toBeInTheDocument();
      expect(screen.getByTestId('nv-mask-binocular')).toBeInTheDocument();
    });

    it('renders Depth Map controls when Depth Map is active', () => {
      useFilterStore.getState().setActivePhotoModeId('depth-map');
      render(<PhotoModeControls />);

      expect(screen.getByTestId('depth-map-controls')).toBeInTheDocument();
      expect(screen.getByTestId('depth-ramp-viridis')).toBeInTheDocument();
    });

    it('renders Blob Tracker controls when Blob Tracker is active', () => {
      useFilterStore.getState().setActivePhotoModeId('blob-tracking');
      render(<PhotoModeControls />);

      expect(screen.getByTestId('blob-tracker-controls')).toBeInTheDocument();
      expect(screen.getByTestId('blob-targets-8')).toBeInTheDocument();
    });

    it('renders Receipt controls when Receipt is active', () => {
      useFilterStore.getState().setActivePhotoModeId('receipt');
      render(<PhotoModeControls />);

      expect(screen.getByTestId('photo-mode-controls')).toBeInTheDocument();
      expect(screen.getByTestId('receipt-controls')).toBeInTheDocument();
      expect(screen.getByTestId('receipt-tone-cream')).toBeInTheDocument();
      expect(screen.getByTestId('receipt-tone-white')).toBeInTheDocument();
      expect(screen.getByTestId('receipt-tone-aged')).toBeInTheDocument();
      expect(screen.getByText('3:7 TALL PRINT')).toBeInTheDocument();

      // Switch paper tone
      fireEvent.click(screen.getByTestId('receipt-tone-aged'));
      expect(useFilterStore.getState().receiptPaperTone).toBe('aged');
    });

    it('renders Datamosh controls when Datamosh is active', () => {
      useFilterStore.getState().setActivePhotoModeId('datamosh');
      render(<PhotoModeControls />);

      expect(screen.getByTestId('datamosh-controls')).toBeInTheDocument();
    });
  });

  describe('PhotoModePanel', () => {
    it('renders carousel and contextual controls, preserving Look, Palette, Tone state', () => {
      useFilterStore.getState().setActiveFilterId('street');
      useFilterStore.getState().setActivePaletteId('cyberpunk');
      useFilterStore.getState().setAdjustmentOverride('exposure', 0.2);

      render(<PhotoModePanel />);

      expect(screen.getByTestId('photo-mode-panel')).toBeInTheDocument();
      expect(screen.getByTestId('photo-mode-carousel')).toBeInTheDocument();

      // Click 1-BIT card
      const oneBitCard = screen.getByTestId('photo-mode-card-1-bit');
      fireEvent.click(oneBitCard);

      expect(useFilterStore.getState().activePhotoModeId).toBe('1-bit');
      expect(screen.getByTestId('onebit-controls')).toBeInTheDocument();

      // Verify Look, Palette, Tone are preserved
      expect(useFilterStore.getState().activeFilterId).toBe('street');
      expect(useFilterStore.getState().activePaletteId).toBe('cyberpunk');
      expect(useFilterStore.getState().adjustmentOverrides.exposure).toBe(0.2);
    });

    it('resets only current mode settings on RESET click without resetting Look or Tone', () => {
      useFilterStore.getState().setActiveFilterId('noir');
      useFilterStore.getState().setAdjustmentOverride('contrast', 15);
      useFilterStore.getState().setActivePhotoModeId('crt');
      useFilterStore.getState().setCrtIntensity(0.42);

      render(<PhotoModePanel />);

      expect(useFilterStore.getState().crtIntensity).toBe(0.42);

      const resetBtn = screen.getByTestId('mode-reset-btn');
      fireEvent.click(resetBtn);

      // CRT intensity restored to default 1.0
      expect(useFilterStore.getState().crtIntensity).toBe(1.0);

      // Look and Tone untouched
      expect(useFilterStore.getState().activeFilterId).toBe('noir');
      expect(useFilterStore.getState().adjustmentOverrides.contrast).toBe(15);
    });

    it('persists mode settings when switching between different modes', () => {
      // 1. Configure CRT
      useFilterStore.getState().setActivePhotoModeId('crt');
      useFilterStore.getState().setCrtIntensity(0.72);

      // 2. Switch to 1-BIT and configure
      useFilterStore.getState().setActivePhotoModeId('1-bit');
      useFilterStore.getState().setOneBitThreshold(0.85);

      // 3. Switch back to CRT
      useFilterStore.getState().setActivePhotoModeId('crt');
      expect(useFilterStore.getState().crtIntensity).toBe(0.72);

      // 4. Switch back to 1-BIT
      useFilterStore.getState().setActivePhotoModeId('1-bit');
      expect(useFilterStore.getState().oneBitThreshold).toBe(0.85);
    });

    it('renders drawer header with current mode indicator and supports close button callback', () => {
      const onClose = vi.fn();
      useFilterStore.getState().setActivePhotoModeId('crt');

      render(<PhotoModePanel onClose={onClose} />);

      expect(screen.getByRole('region', { name: /Photo Mode Drawer/i })).toBeInTheDocument();
      expect(screen.getByText('MODE')).toBeInTheDocument();
      expect(screen.getByTestId('close-photo-mode-drawer-btn')).toBeInTheDocument();

      fireEvent.click(screen.getByTestId('close-photo-mode-drawer-btn'));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('displays micro-descriptions on hover and focus for each photo mode', () => {
      render(<PhotoModePanel />);

      const modesToTest = [
        { id: 'crt', micro: 'analog display' },
        { id: '1-bit', micro: 'dithered monochrome' },
        { id: 'night-vision', micro: 'phosphor vision' },
        { id: 'receipt', micro: 'thermal print' },
        { id: 'depth-map', micro: 'pseudo depth' },
        { id: 'blob-tracking', micro: 'target tracking' },
        { id: 'datamosh', micro: 'codec glitch' },
        { id: 'none', micro: 'standard' },
      ];

      modesToTest.forEach(({ id, micro }) => {
        const card = screen.getByTestId(`photo-mode-card-${id}`);

        // Pointer Enter -> displays micro description
        fireEvent.pointerEnter(card);
        expect(screen.getByTestId('photo-mode-description-readout')).toHaveTextContent(micro);

        // Pointer Leave
        fireEvent.pointerLeave(card);
      });
    });
  });
});
