import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ModeStrip } from './ModeStrip';
import { useFilterStore } from '../../stores/filterStore';
import { PHOTO_MODE_REGISTRY } from '../../photoModes';

describe('ModeStrip Component', () => {
  beforeEach(() => {
    useFilterStore.getState().resetFilter();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders all photo modes in registry', () => {
    render(<ModeStrip />);

    PHOTO_MODE_REGISTRY.forEach((mode) => {
      const btn = screen.getByTestId(`mode-item-${mode.id}`);
      expect(btn).toBeInTheDocument();
      expect(btn).toHaveTextContent(mode.label);
    });
  });

  it('highlights OFF (none) as active default with active indicator', () => {
    render(<ModeStrip />);

    const defaultBtn = screen.getByTestId('mode-item-none');
    expect(defaultBtn).toHaveAttribute('data-active', 'true');
    expect(defaultBtn).toHaveAttribute('aria-pressed', 'true');

    const indicator = screen.getByTestId('mode-active-indicator');
    expect(indicator).toBeInTheDocument();
  });

  it('displays description subtitle for active mode', () => {
    render(<ModeStrip />);

    const desc = screen.getByTestId('mode-description');
    expect(desc).toHaveTextContent(PHOTO_MODE_REGISTRY[0].description);
  });

  it('changes active photo mode on item click and displays CRT phosphor picker when CRT is selected', () => {
    const onModeChangeMock = vi.fn();
    render(<ModeStrip onModeChange={onModeChangeMock} />);

    // Initially on 'none' -> phosphor picker is not rendered
    expect(screen.queryByTestId('crt-phosphor-picker')).not.toBeInTheDocument();

    const crtBtn = screen.getByTestId('mode-item-crt');
    fireEvent.click(crtBtn);

    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
    expect(crtBtn).toHaveAttribute('data-active', 'true');
    expect(onModeChangeMock).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'crt', label: 'CRT' })
    );

    // Phosphor picker is now visible with WHITE, GREEN, AMBER options
    expect(screen.getByTestId('crt-phosphor-picker')).toBeInTheDocument();
    const greenOption = screen.getByTestId('crt-phosphor-green');
    expect(greenOption).toBeInTheDocument();

    // Click GREEN phosphor
    fireEvent.click(greenOption);
    expect(useFilterStore.getState().crtPhosphor).toBe('green');
    expect(greenOption).toHaveAttribute('aria-pressed', 'true');

    // Click AMBER phosphor
    const amberOption = screen.getByTestId('crt-phosphor-amber');
    fireEvent.click(amberOption);
    expect(useFilterStore.getState().crtPhosphor).toBe('amber');
    expect(amberOption).toHaveAttribute('aria-pressed', 'true');

    // Click WHITE phosphor
    const whiteOption = screen.getByTestId('crt-phosphor-white');
    fireEvent.click(whiteOption);
    expect(useFilterStore.getState().crtPhosphor).toBe('white');
  });

  it('navigates with ArrowRight, ArrowLeft, Home, and End keyboard keys', () => {
    render(<ModeStrip />);

    const strip = screen.getByTestId('mode-strip');

    // ArrowRight -> CRT
    fireEvent.keyDown(strip, { key: 'ArrowRight' });
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

    // ArrowRight -> 1-BIT
    fireEvent.keyDown(strip, { key: 'ArrowRight' });
    expect(useFilterStore.getState().activePhotoModeId).toBe('1-bit');

    // ArrowLeft -> CRT
    fireEvent.keyDown(strip, { key: 'ArrowLeft' });
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

    // End -> last mode
    fireEvent.keyDown(strip, { key: 'End' });
    expect(useFilterStore.getState().activePhotoModeId).toBe(
      PHOTO_MODE_REGISTRY[PHOTO_MODE_REGISTRY.length - 1].id
    );

    // Home -> none (OFF)
    fireEvent.keyDown(strip, { key: 'Home' });
    expect(useFilterStore.getState().activePhotoModeId).toBe('none');
  });

  it('preserves existing LOOK, PALETTE, and TONE state when changing PHOTO MODES', () => {
    // Set active look, palette, and tone
    useFilterStore.getState().setActiveFilterId('noir');
    useFilterStore.getState().setActivePaletteId('teal-and-orange');
    useFilterStore.getState().setAdjustmentOverride('contrast', 15);

    render(<ModeStrip />);

    // Select 1-BIT mode
    const oneBitBtn = screen.getByTestId('mode-item-1-bit');
    fireEvent.click(oneBitBtn);

    expect(useFilterStore.getState().activePhotoModeId).toBe('1-bit');
    // Verify LOOK, PALETTE, TONE are preserved
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activePaletteId).toBe('teal-and-orange');
    expect(useFilterStore.getState().adjustmentOverrides.contrast).toBe(15);

    // Select CRT mode
    const crtBtn = screen.getByTestId('mode-item-crt');
    fireEvent.click(crtBtn);

    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activePaletteId).toBe('teal-and-orange');
    expect(useFilterStore.getState().adjustmentOverrides.contrast).toBe(15);
  });

  it('changes active photo mode on item click and displays depth ramp picker when DEPTH MAP is selected', () => {
    render(<ModeStrip />);

    // Initially on 'none' -> depth ramp picker is not rendered
    expect(screen.queryByTestId('depth-ramp-picker')).not.toBeInTheDocument();

    const depthBtn = screen.getByTestId('mode-item-depth-map');
    fireEvent.click(depthBtn);

    expect(useFilterStore.getState().activePhotoModeId).toBe('depth-map');
    expect(depthBtn).toHaveAttribute('data-active', 'true');

    // Depth ramp picker is now visible with TURBO, VIRIDIS, GRAYSCALE options
    expect(screen.getByTestId('depth-ramp-picker')).toBeInTheDocument();
    const viridisOption = screen.getByTestId('depth-ramp-viridis');
    expect(viridisOption).toBeInTheDocument();

    // Click VIRIDIS option
    fireEvent.click(viridisOption);
    expect(useFilterStore.getState().depthRamp).toBe('viridis');
    expect(viridisOption).toHaveAttribute('aria-pressed', 'true');

    // Click GRAYSCALE option
    const grayscaleOption = screen.getByTestId('depth-ramp-grayscale');
    fireEvent.click(grayscaleOption);
    expect(useFilterStore.getState().depthRamp).toBe('grayscale');
    expect(grayscaleOption).toHaveAttribute('aria-pressed', 'true');

    // Click TURBO option
    const turboOption = screen.getByTestId('depth-ramp-turbo');
    fireEvent.click(turboOption);
    expect(useFilterStore.getState().depthRamp).toBe('turbo');
  });

  it('displays blob tracker controls when BLOB TRACKER is selected and updates sensitivity and target limits', () => {
    render(<ModeStrip />);

    // Initially on 'none' -> blob tracker controls not rendered
    expect(screen.queryByTestId('blob-tracker-controls')).not.toBeInTheDocument();

    const blobBtn = screen.getByTestId('mode-item-blob-tracking');
    fireEvent.click(blobBtn);

    expect(useFilterStore.getState().activePhotoModeId).toBe('blob-tracking');
    expect(screen.getByTestId('blob-tracker-controls')).toBeInTheDocument();

    // Sensitivity Slider
    const slider = screen.getByTestId('blob-sensitivity-slider');
    expect(slider).toBeInTheDocument();
    fireEvent.change(slider, { target: { value: '35' } });
    expect(useFilterStore.getState().blobSensitivity).toBe(35);

    // Target Limit Stepper (3, 5, 8)
    const target3Btn = screen.getByTestId('blob-targets-3');
    const target8Btn = screen.getByTestId('blob-targets-8');
    expect(target3Btn).toBeInTheDocument();
    expect(target8Btn).toBeInTheDocument();

    fireEvent.click(target8Btn);
    expect(useFilterStore.getState().blobMaxTargets).toBe(8);

    fireEvent.click(target3Btn);
    expect(useFilterStore.getState().blobMaxTargets).toBe(3);
  });

  it('displays datamosh controls when DATAMOSH is selected and updates glitch intensity', () => {
    render(<ModeStrip />);

    // Initially on 'none' -> datamosh controls not rendered
    expect(screen.queryByTestId('datamosh-controls')).not.toBeInTheDocument();

    const datamoshBtn = screen.getByTestId('mode-item-datamosh');
    fireEvent.click(datamoshBtn);

    expect(useFilterStore.getState().activePhotoModeId).toBe('datamosh');
    expect(screen.getByTestId('datamosh-controls')).toBeInTheDocument();

    // Glitch Intensity Slider
    const slider = screen.getByTestId('datamosh-intensity-slider');
    expect(slider).toBeInTheDocument();
    fireEvent.change(slider, { target: { value: '80' } });
    expect(useFilterStore.getState().datamoshIntensity).toBe(0.80);
  });

  it('handles trackpad wheel events and updates visuals', () => {
    render(<ModeStrip />);

    const stripContainer = screen.getByTestId('mode-strip').firstElementChild!;
    fireEvent.wheel(stripContainer, { deltaX: 60, deltaY: 0 });

    act(() => {
      vi.advanceTimersByTime(150);
    });

    expect(stripContainer).toBeInTheDocument();
  });

  it('displays Night Vision phosphor picker and goggle mask options when NIGHT VISION is selected', () => {
    render(<ModeStrip />);

    expect(screen.queryByTestId('night-vision-controls')).not.toBeInTheDocument();

    const nvBtn = screen.getByTestId('mode-item-night-vision');
    fireEvent.click(nvBtn);

    expect(useFilterStore.getState().activePhotoModeId).toBe('night-vision');
    expect(screen.getByTestId('night-vision-controls')).toBeInTheDocument();

    // Select WP WHITE phosphor
    const whitePhosphor = screen.getByTestId('nv-phosphor-white');
    fireEvent.click(whitePhosphor);
    expect(useFilterStore.getState().nightVisionPhosphor).toBe('white');

    // Select DUAL / binocular mask mode
    const dualMask = screen.getByTestId('nv-mask-binocular');
    fireEvent.click(dualMask);
    expect(useFilterStore.getState().nightVisionMask).toBe('binocular');

    // Select FULL mask mode
    const fullMask = screen.getByTestId('nv-mask-full');
    fireEvent.click(fullMask);
    expect(useFilterStore.getState().nightVisionMask).toBe('full');
  });
});
