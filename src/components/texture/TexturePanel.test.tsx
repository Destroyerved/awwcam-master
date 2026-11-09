import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TexturePanel } from './TexturePanel';
import { useTextureStore } from '../../stores/textureStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { useFilterStore } from '../../stores/filterStore';
import { useCaptureStore } from '../../stores/captureStore';
import { useFrameStore } from '../../stores/frameStore';

describe('TexturePanel Component', () => {
  beforeEach(() => {
    useTextureStore.getState().resetTexture();
    useDigicamStore.getState().setActiveDigicamId('ccd-03');
    useFilterStore.getState().setActiveFilterId('vibrant');
    useCaptureStore.setState({ aspectRatio: '4:3' });
    useFrameStore.getState().setFrameId('clean_border');
  });

  it('renders all 8 grain emulsion presets', () => {
    render(<TexturePanel />);

    const expectedPresets = [
      'clean',
      'fine',
      'grain_35mm',
      'grain_16mm',
      'grain_8mm',
      'coarse',
      'heavy',
      'digital_noise',
    ];

    expectedPresets.forEach((id) => {
      expect(screen.getByTestId(`preset-${id}`)).toBeInTheDocument();
    });
  });

  it('selects 35mm Grain preset and updates store settings', () => {
    render(<TexturePanel />);

    fireEvent.click(screen.getByTestId('preset-grain_35mm'));
    const current = useTextureStore.getState().grainSettings;
    expect(current.presetId).toBe('grain_35mm');
    expect(current.density).toBe(52);
    expect(current.size).toBe(38);
    expect(current.intensity).toBe(46);
    expect(current.character).toBe('monochrome');
    expect(current.distribution).toBe('organic_clustered');
  });

  it('renders all 6 distinct density and characteristic sliders', () => {
    render(<TexturePanel />);

    expect(screen.getByTestId('texture-density-slider')).toBeInTheDocument();
    expect(screen.getByTestId('texture-size-slider')).toBeInTheDocument();
    expect(screen.getByTestId('texture-intensity-slider')).toBeInTheDocument();
    expect(screen.getByTestId('texture-irregularity-slider')).toBeInTheDocument();
    expect(screen.getByTestId('texture-shadow-bias-slider')).toBeInTheDocument();
    expect(screen.getByTestId('texture-highlight-reduction-slider')).toBeInTheDocument();
  });

  it('adjusting Grain Density slider updates density value', () => {
    render(<TexturePanel />);

    const densitySlider = screen.getByTestId('texture-density-slider');
    fireEvent.change(densitySlider, { target: { value: '78' } });

    expect(useTextureStore.getState().grainSettings.density).toBe(78);
  });

  it('allows selecting Monochrome, Chromatic, and Mixed grain characters', () => {
    render(<TexturePanel />);

    // Chromatic
    fireEvent.click(screen.getByTestId('texture-char-chromatic'));
    expect(useTextureStore.getState().grainSettings.character).toBe('chromatic');

    // Mixed
    fireEvent.click(screen.getByTestId('texture-char-mixed'));
    expect(useTextureStore.getState().grainSettings.character).toBe('mixed');

    // Monochrome
    fireEvent.click(screen.getByTestId('texture-char-monochrome'));
    expect(useTextureStore.getState().grainSettings.character).toBe('monochrome');
  });

  it('allows selecting statistical distributions', () => {
    render(<TexturePanel />);

    fireEvent.click(screen.getByTestId('texture-dist-shadow_weighted'));
    expect(useTextureStore.getState().grainSettings.distribution).toBe('shadow_weighted');

    fireEvent.click(screen.getByTestId('texture-dist-highlight_weighted'));
    expect(useTextureStore.getState().grainSettings.distribution).toBe('highlight_weighted');

    fireEvent.click(screen.getByTestId('texture-dist-fine_clustered'));
    expect(useTextureStore.getState().grainSettings.distribution).toBe('fine_clustered');

    fireEvent.click(screen.getByTestId('texture-dist-organic_clustered'));
    expect(useTextureStore.getState().grainSettings.distribution).toBe('organic_clustered');

    fireEvent.click(screen.getByTestId('texture-dist-uniform'));
    expect(useTextureStore.getState().grainSettings.distribution).toBe('uniform');
  });

  it('RESET TEXTURE resets only grain settings without altering other state', () => {
    render(<TexturePanel />);

    // Apply 16mm grain
    fireEvent.click(screen.getByTestId('preset-grain_16mm'));
    expect(useTextureStore.getState().grainSettings.density).toBe(72);

    // Reset Texture
    fireEvent.click(screen.getByTestId('texture-reset-btn'));
    expect(useTextureStore.getState().grainSettings.density).toBe(0);
    expect(useTextureStore.getState().grainSettings.presetId).toBe('clean');

    // Verify other independent state remains unchanged
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-03');
    expect(useFilterStore.getState().activeFilterId).toBe('vibrant');
    expect(useCaptureStore.getState().aspectRatio).toBe('4:3');
    expect(useFrameStore.getState().settings.frameId).toBe('clean_border');
  });
});
