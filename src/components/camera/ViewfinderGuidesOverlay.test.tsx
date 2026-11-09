import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ViewfinderGuidesOverlay } from './ViewfinderGuidesOverlay';
import { useFrameStore } from '../../stores/frameStore';

describe('ViewfinderGuidesOverlay Component', () => {
  beforeEach(() => {
    useFrameStore.getState().resetSettings();
  });

  it('renders nothing when activeGuideId is "none"', () => {
    useFrameStore.getState().setActiveGuideId('none');
    const { container } = render(<ViewfinderGuidesOverlay />);
    expect(container.firstChild).toBeNull();
  });

  it('renders Rule of Thirds grid and 4 power points when active', () => {
    useFrameStore.getState().setActiveGuideId('rule_of_thirds');
    render(<ViewfinderGuidesOverlay />);

    const overlay = screen.getByTestId('viewfinder-guides-overlay');
    expect(overlay).toBeInTheDocument();
    expect(overlay).toHaveAttribute('data-guide-id', 'rule_of_thirds');
  });

  it('renders Golden Ratio grid when active', () => {
    useFrameStore.getState().setActiveGuideId('golden_ratio');
    render(<ViewfinderGuidesOverlay />);

    const overlay = screen.getByTestId('viewfinder-guides-overlay');
    expect(overlay).toBeInTheDocument();
    expect(overlay).toHaveAttribute('data-guide-id', 'golden_ratio');
  });

  it('renders Golden Spiral logarithmic path when active', () => {
    useFrameStore.getState().setActiveGuideId('golden_spiral');
    render(<ViewfinderGuidesOverlay />);

    const overlay = screen.getByTestId('viewfinder-guides-overlay');
    expect(overlay).toBeInTheDocument();
    expect(overlay).toHaveAttribute('data-guide-id', 'golden_spiral');
  });

  it('renders Center Crosshair reticle when active', () => {
    useFrameStore.getState().setActiveGuideId('center_crosshair');
    render(<ViewfinderGuidesOverlay />);

    const overlay = screen.getByTestId('viewfinder-guides-overlay');
    expect(overlay).toBeInTheDocument();
    expect(overlay).toHaveAttribute('data-guide-id', 'center_crosshair');
  });

  it('renders Horizon Level crossbeam when active', () => {
    useFrameStore.getState().setActiveGuideId('horizon_level');
    render(<ViewfinderGuidesOverlay />);

    const overlay = screen.getByTestId('viewfinder-guides-overlay');
    expect(overlay).toBeInTheDocument();
    expect(overlay).toHaveAttribute('data-guide-id', 'horizon_level');
  });

  it('renders Portrait Safe Zone when active', () => {
    useFrameStore.getState().setActiveGuideId('portrait_safe_zone');
    render(<ViewfinderGuidesOverlay />);

    const overlay = screen.getByTestId('viewfinder-guides-overlay');
    expect(overlay).toBeInTheDocument();
    expect(overlay).toHaveAttribute('data-guide-id', 'portrait_safe_zone');
  });

  it('renders Cinema Safe Area (90% Action / 80% Title) when active', () => {
    useFrameStore.getState().setActiveGuideId('cinema_safe_area');
    render(<ViewfinderGuidesOverlay />);

    const overlay = screen.getByTestId('viewfinder-guides-overlay');
    expect(overlay).toBeInTheDocument();
    expect(overlay).toHaveAttribute('data-guide-id', 'cinema_safe_area');
  });

  it('renders Focus Brackets autofocus target zone when active', () => {
    useFrameStore.getState().setActiveGuideId('focus_brackets');
    render(<ViewfinderGuidesOverlay />);

    const overlay = screen.getByTestId('viewfinder-guides-overlay');
    expect(overlay).toBeInTheDocument();
    expect(overlay).toHaveAttribute('data-guide-id', 'focus_brackets');
  });

  it('renders Anamorphic Cinema scope guidelines when active', () => {
    useFrameStore.getState().setActiveGuideId('anamorphic_guides');
    render(<ViewfinderGuidesOverlay />);

    const overlay = screen.getByTestId('viewfinder-guides-overlay');
    expect(overlay).toBeInTheDocument();
    expect(overlay).toHaveAttribute('data-guide-id', 'anamorphic_guides');
  });
});
