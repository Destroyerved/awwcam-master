import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FrameSelectorPanel } from './FrameSelectorPanel';
import { useFrameStore } from '../../stores/frameStore';

describe('FrameSelectorPanel Component', () => {
  beforeEach(() => {
    useFrameStore.getState().resetSettings();
  });

  it('renders top tabs for FRAMES and GUIDES', () => {
    render(<FrameSelectorPanel />);
    expect(screen.getByTestId('tab-frames')).toBeInTheDocument();
    expect(screen.getByTestId('tab-guides')).toBeInTheDocument();
  });

  it('renders all 12 photographic frame options in the selector', () => {
    render(<FrameSelectorPanel />);

    const frameIds = [
      'clean_border',
      'instant_print',
      'digicam_date',
      'negative_35mm',
      'medium_format_120',
      'cinema_matte',
      'gallery_print',
      'contact_sheet',
      'viewfinder_corners',
      'minimal_white',
      'minimal_black',
      'none',
    ];

    frameIds.forEach((id) => {
      expect(screen.getByTestId(`frame-item-${id}`)).toBeInTheDocument();
    });
  });

  it('selects Clean Border and displays relevant controls (width, padding, color, corner radius)', () => {
    render(<FrameSelectorPanel />);

    fireEvent.click(screen.getByTestId('frame-item-clean_border'));
    expect(useFrameStore.getState().settings.frameId).toBe('clean_border');

    // Clean border supports width, color, padding, and corner radius
    expect(screen.getByTestId('frame-border-width-slider')).toBeInTheDocument();
    expect(screen.getByTestId('frame-inner-padding-slider')).toBeInTheDocument();
    expect(screen.getByTestId('frame-corner-radius-slider')).toBeInTheDocument();
    expect(screen.getByTestId('frame-color-picker')).toBeInTheDocument();

    // Does NOT show irrelevant controls like film sprockets or date format
    expect(screen.queryByTestId('frame-caption-input')).not.toBeInTheDocument();
    expect(screen.queryByTestId('frame-show-markings-toggle')).not.toBeInTheDocument();
  });

  it('selects Instant Print and displays caption and date controls without width slider', () => {
    render(<FrameSelectorPanel />);

    fireEvent.click(screen.getByTestId('frame-item-instant_print'));
    expect(useFrameStore.getState().settings.frameId).toBe('instant_print');

    // Instant print supports caption and date stamp
    expect(screen.getByTestId('frame-caption-input')).toBeInTheDocument();
    expect(screen.getByTestId('frame-show-date-toggle')).toBeInTheDocument();

    // Does NOT show inner padding or corner radius
    expect(screen.queryByTestId('frame-inner-padding-slider')).not.toBeInTheDocument();
    expect(screen.queryByTestId('frame-corner-radius-slider')).not.toBeInTheDocument();
  });

  it('selects Digicam Date and displays date/time LCD toggles and Awwcam label', () => {
    render(<FrameSelectorPanel />);

    fireEvent.click(screen.getByTestId('frame-item-digicam_date'));
    expect(useFrameStore.getState().settings.frameId).toBe('digicam_date');

    expect(screen.getByTestId('frame-show-date-toggle')).toBeInTheDocument();
    expect(screen.getByTestId('frame-show-time-toggle')).toBeInTheDocument();
    expect(screen.getByTestId('frame-show-label-toggle')).toBeInTheDocument();
    expect(screen.getByTestId('frame-camera-label-input')).toBeInTheDocument();
  });

  it('switches to GUIDES tab and selects composition guides', () => {
    render(<FrameSelectorPanel />);

    fireEvent.click(screen.getByTestId('tab-guides'));

    // Check all guides are listed
    expect(screen.getByTestId('guide-item-rule_of_thirds')).toBeInTheDocument();
    expect(screen.getByTestId('guide-item-golden_ratio')).toBeInTheDocument();
    expect(screen.getByTestId('guide-item-golden_spiral')).toBeInTheDocument();
    expect(screen.getByTestId('guide-item-center_crosshair')).toBeInTheDocument();
    expect(screen.getByTestId('guide-item-horizon_level')).toBeInTheDocument();
    expect(screen.getByTestId('guide-item-portrait_safe_zone')).toBeInTheDocument();
    expect(screen.getByTestId('guide-item-cinema_safe_area')).toBeInTheDocument();
    expect(screen.getByTestId('guide-item-focus_brackets')).toBeInTheDocument();
    expect(screen.getByTestId('guide-item-anamorphic_guides')).toBeInTheDocument();

    // Select Rule of Thirds
    fireEvent.click(screen.getByTestId('guide-item-rule_of_thirds'));
    expect(useFrameStore.getState().settings.activeGuideId).toBe('rule_of_thirds');

    // Check bake guide toggle
    const bakeToggle = screen.getByTestId('bake-guide-toggle');
    expect(bakeToggle).toBeInTheDocument();
    fireEvent.click(bakeToggle);
    expect(useFrameStore.getState().settings.bakeGuideIntoExport).toBe(true);
  });

  it('resets frame settings when clicking reset button', () => {
    render(<FrameSelectorPanel />);

    fireEvent.click(screen.getByTestId('frame-item-clean_border'));
    const widthSlider = screen.getByTestId('frame-border-width-slider');
    fireEvent.change(widthSlider, { target: { value: '12' } });
    expect(useFrameStore.getState().settings.borderWidth).toBe(12);

    fireEvent.click(screen.getByTestId('frame-reset-btn'));
    expect(useFrameStore.getState().settings.borderWidth).toBe(5); // Default clean_border width
  });
});
