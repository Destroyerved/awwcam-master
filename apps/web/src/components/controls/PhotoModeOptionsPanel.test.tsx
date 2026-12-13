import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PhotoModeOptionsPanel } from './PhotoModeOptionsPanel';
import { useFilterStore } from '../../stores/filterStore';

describe('PhotoModeOptionsPanel Component', () => {
  beforeEach(() => {
    useFilterStore.getState().resetFilter();
    useFilterStore.getState().resetPhotoMode();
  });

  it('renders panel with mode title and calls onClose when close button clicked', () => {
    useFilterStore.getState().setActivePhotoModeId('crt');
    const onCloseMock = vi.fn();

    render(<PhotoModeOptionsPanel onClose={onCloseMock} />);

    expect(screen.getByTestId('photo-mode-options-panel')).toBeInTheDocument();
    expect(screen.getByText('CRT OPTIONS')).toBeInTheDocument();

    const closeBtn = screen.getByTestId('close-photo-mode-options-btn');
    fireEvent.click(closeBtn);
    expect(onCloseMock).toHaveBeenCalledTimes(1);
  });

  describe('Night Vision Options', () => {
    beforeEach(() => {
      useFilterStore.getState().setActivePhotoModeId('night-vision');
    });

    it('renders all night vision controls and updates phosphor spectrum', () => {
      render(<PhotoModeOptionsPanel />);

      expect(screen.getByTestId('nv-options-section')).toBeInTheDocument();

      const whitePhosphorBtn = screen.getByTestId('panel-nv-phosphor-white');
      fireEvent.click(whitePhosphorBtn);
      expect(useFilterStore.getState().nightVisionPhosphor).toBe('white');

      const amberPhosphorBtn = screen.getByTestId('panel-nv-phosphor-amber');
      fireEvent.click(amberPhosphorBtn);
      expect(useFilterStore.getState().nightVisionPhosphor).toBe('amber');
    });

    it('updates optic mask mode', () => {
      render(<PhotoModeOptionsPanel />);

      const binocularBtn = screen.getByTestId('panel-nv-mask-binocular');
      fireEvent.click(binocularBtn);
      expect(useFilterStore.getState().nightVisionMask).toBe('binocular');

      const fullBtn = screen.getByTestId('panel-nv-mask-full');
      fireEvent.click(fullBtn);
      expect(useFilterStore.getState().nightVisionMask).toBe('full');
    });

    it('updates gain and noise sliders', () => {
      render(<PhotoModeOptionsPanel />);

      const gainSlider = screen.getByLabelText('AMPLIFICATION GAIN');
      fireEvent.change(gainSlider, { target: { value: '90' } });
      expect(useFilterStore.getState().nightVisionGain).toBeCloseTo(0.90, 2);

      const noiseSlider = screen.getByLabelText('TUBE STATIC / SCINTILLATION');
      fireEvent.change(noiseSlider, { target: { value: '50' } });
      expect(useFilterStore.getState().nightVisionNoise).toBeCloseTo(0.20, 2);
    });

    it('toggles bloom and MCP hex grid', () => {
      render(<PhotoModeOptionsPanel />);

      const bloomToggle = screen.getByTestId('toggle-nv-bloom');
      expect(bloomToggle).toHaveTextContent('BLOOM: ON');
      fireEvent.click(bloomToggle);
      expect(useFilterStore.getState().nightVisionBloom).toBe(false);
      expect(bloomToggle).toHaveTextContent('BLOOM: OFF');

      const hexGridToggle = screen.getByTestId('toggle-nv-hexgrid');
      expect(hexGridToggle).toHaveTextContent('MCP MESH: ON');
      fireEvent.click(hexGridToggle);
      expect(useFilterStore.getState().nightVisionHexGrid).toBe(false);
      expect(hexGridToggle).toHaveTextContent('MCP MESH: OFF');
    });
  });

  describe('CRT Options', () => {
    beforeEach(() => {
      useFilterStore.getState().setActivePhotoModeId('crt');
    });

    it('renders CRT controls and updates phosphor coating', () => {
      render(<PhotoModeOptionsPanel />);

      expect(screen.getByTestId('crt-options-section')).toBeInTheDocument();

      const greenBtn = screen.getByTestId('panel-crt-phosphor-green');
      fireEvent.click(greenBtn);
      expect(useFilterStore.getState().crtPhosphor).toBe('green');
    });

    it('updates scanline density slider', () => {
      render(<PhotoModeOptionsPanel />);

      const slider = screen.getByLabelText('SCANLINE DENSITY');
      fireEvent.change(slider, { target: { value: '150' } });
      expect(useFilterStore.getState().crtScanlineDensity).toBeCloseTo(1.50, 2);
    });

    it('toggles CRT bloom and RGB split', () => {
      render(<PhotoModeOptionsPanel />);

      const bloomToggle = screen.getByTestId('toggle-crt-bloom');
      fireEvent.click(bloomToggle);
      expect(useFilterStore.getState().crtEnableBloom).toBe(false);

      const aberrationToggle = screen.getByTestId('toggle-crt-aberration');
      fireEvent.click(aberrationToggle);
      expect(useFilterStore.getState().crtEnableAberration).toBe(false);
    });
  });

  describe('Depth Map Options', () => {
    beforeEach(() => {
      useFilterStore.getState().setActivePhotoModeId('depth-map');
    });

    it('updates depth ramp palette', () => {
      render(<PhotoModeOptionsPanel />);

      expect(screen.getByTestId('depth-map-options-section')).toBeInTheDocument();

      const viridisBtn = screen.getByTestId('panel-depth-ramp-viridis');
      fireEvent.click(viridisBtn);
      expect(useFilterStore.getState().depthRamp).toBe('viridis');

      const grayscaleBtn = screen.getByTestId('panel-depth-ramp-grayscale');
      fireEvent.click(grayscaleBtn);
      expect(useFilterStore.getState().depthRamp).toBe('grayscale');
    });
  });

  describe('Blob Tracker Options', () => {
    beforeEach(() => {
      useFilterStore.getState().setActivePhotoModeId('blob-tracking');
    });

    it('updates sensitivity and max targets', () => {
      render(<PhotoModeOptionsPanel />);

      expect(screen.getByTestId('blob-options-section')).toBeInTheDocument();

      const sensSlider = screen.getByLabelText('MOTION SENSITIVITY');
      fireEvent.change(sensSlider, { target: { value: '45' } });
      expect(useFilterStore.getState().blobSensitivity).toBe(45);

      const limit3Btn = screen.getByTestId('panel-blob-limit-3');
      fireEvent.click(limit3Btn);
      expect(useFilterStore.getState().blobMaxTargets).toBe(3);
    });
  });

  describe('Datamosh Options', () => {
    beforeEach(() => {
      useFilterStore.getState().setActivePhotoModeId('datamosh');
    });

    it('updates datamosh intensity', () => {
      render(<PhotoModeOptionsPanel />);

      expect(screen.getByTestId('datamosh-options-section')).toBeInTheDocument();

      const intensitySlider = screen.getByLabelText('GLITCH CORRUPTION INTENSITY');
      fireEvent.change(intensitySlider, { target: { value: '85' } });
      expect(useFilterStore.getState().datamoshIntensity).toBeCloseTo(0.85, 2);
    });
  });
});
