import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { LandingView } from './LandingView';
import { useUIStore } from '../../stores/uiStore';
import { useFilterStore } from '../../stores/filterStore';

describe('LandingView & Global Navigation System', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useUIStore.getState().resetUI();
    useFilterStore.setState({ activePhotoModeId: 'none' });
    vi.restoreAllMocks();

    // Mock scrollIntoView
    Element.prototype.scrollIntoView = vi.fn();

    // Mock IntersectionObserver
    class MockIntersectionObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
    window.IntersectionObserver = MockIntersectionObserver as any;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const advanceAwakening = (ms: number) => {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  };

  it('1. Initial Awakening State: opens dark with AWWCAM typography and interaction cue', () => {
    render(<LandingView onEnterCamera={vi.fn()} />);

    const landing = screen.getByTestId('landing-view');
    expect(landing).toBeInTheDocument();
    expect(landing).toHaveAttribute('data-stage', 'initial');

    expect(screen.getByTestId('awakening-logo')).toHaveTextContent('AWWCAM');
    expect(screen.getByTestId('awakening-cue')).toHaveTextContent('AWAKEN');
  });

  it('2. Smooth Awakening Progression: sequentially reveals frame, image, telemetry, and navigation', () => {
    render(<LandingView onEnterCamera={vi.fn()} />);

    // Initial trigger at 350ms
    advanceAwakening(400);
    expect(screen.getByTestId('landing-view')).toHaveAttribute('data-stage', 'awakening');
    expect(screen.getByTestId('landing-view')).toHaveAttribute('data-awakening-step', '1');

    // Step 2 at 600ms -> Frame lines
    advanceAwakening(650);
    expect(screen.getByTestId('landing-view')).toHaveAttribute('data-awakening-step', '2');

    // Step 3 at 1100ms -> Photographic visual
    advanceAwakening(550);
    expect(screen.getByTestId('landing-view')).toHaveAttribute('data-awakening-step', '3');

    // Step 4 at 1700ms -> Telemetry
    advanceAwakening(650);
    expect(screen.getByTestId('landing-view')).toHaveAttribute('data-awakening-step', '4');

    // Step 5 at 2300ms -> Complete ready state
    advanceAwakening(700);
    expect(screen.getByTestId('landing-view')).toHaveAttribute('data-stage', 'ready');
    expect(screen.getByTestId('landing-view')).toHaveAttribute('data-awakening-step', '5');
    expect(useUIStore.getState().hasBooted).toBe(true);
  });

  it('3. Instant Skip Affordance: click or keypress instantly skips to ready state', () => {
    render(<LandingView onEnterCamera={vi.fn()} />);

    const skipBtn = screen.getByTestId('awakening-skip-btn');
    fireEvent.click(skipBtn);

    expect(screen.getByTestId('landing-view')).toHaveAttribute('data-stage', 'ready');
    expect(screen.queryByTestId('awakening-overlay')).not.toBeInTheDocument();
    expect(screen.getByTestId('hero-headline')).toHaveTextContent('SEE DIFFERENT.');
  });

  it('4. Hero Viewfinder Composition: renders camera frame, telemetry, headline, and primary CTA', () => {
    useUIStore.getState().setHasBooted(true);
    render(<LandingView onEnterCamera={vi.fn()} />);

    expect(screen.getByTestId('hero-viewfinder-frame')).toBeInTheDocument();
    expect(screen.getByTestId('hero-photographic-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('hero-top-telemetry')).toHaveTextContent('REC');
    expect(screen.getByTestId('hero-top-telemetry')).toHaveTextContent('LIVE');
    expect(screen.getByTestId('hero-bottom-telemetry')).toHaveTextContent('ISO 400');
    expect(screen.getByTestId('hero-bottom-telemetry')).toHaveTextContent('35MM PRIME');
    expect(screen.getByTestId('hero-headline')).toHaveTextContent('SEE DIFFERENT.');
    expect(screen.getByTestId('hero-enter-camera-btn')).toBeInTheDocument();
  });

  it('5. Global Floating HUD Navigation: supports section links, brand link, and mobile toggle', () => {
    useUIStore.getState().setHasBooted(true);
    const onEnterCameraMock = vi.fn();
    render(<LandingView onEnterCamera={onEnterCameraMock} />);

    const nav = screen.getByTestId('global-nav');
    expect(nav).toBeInTheDocument();

    // Section links
    const worldBtn = screen.getByTestId('nav-section-world');
    const modesBtn = screen.getByTestId('nav-section-modes');
    const galleryBtn = screen.getByTestId('nav-section-gallery');

    expect(worldBtn).toBeInTheDocument();
    expect(modesBtn).toBeInTheDocument();
    expect(galleryBtn).toBeInTheDocument();

    // Active indicator on world by default
    expect(screen.getByTestId('nav-active-dot-world')).toBeInTheDocument();

    // Click modes link
    fireEvent.click(modesBtn);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();

    // Click nav enter camera button
    const navEnterBtn = screen.getByTestId('nav-enter-camera-btn');
    fireEvent.click(navEnterBtn);
    advanceAwakening(250);
    expect(onEnterCameraMock).toHaveBeenCalled();
  });

  it('6. Mobile Navigation Drawer: toggles dropdown menu on small viewports', () => {
    useUIStore.getState().setHasBooted(true);
    render(<LandingView onEnterCamera={vi.fn()} />);

    const toggleBtn = screen.getByTestId('mobile-menu-toggle-btn');
    expect(screen.queryByTestId('mobile-nav-drawer')).not.toBeInTheDocument();

    fireEvent.click(toggleBtn);
    expect(screen.getByTestId('mobile-nav-drawer')).toBeInTheDocument();

    // Click section in drawer
    const mobileModesBtn = screen.getByTestId('mobile-nav-section-modes');
    fireEvent.click(mobileModesBtn);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(screen.queryByTestId('mobile-nav-drawer')).not.toBeInTheDocument();
  });

  it('7. Photo Mode Discovery & Handoff: selecting a mode and clicking ENTER WITH MODE launches camera with that mode', () => {
    useUIStore.getState().setHasBooted(true);
    const onEnterCameraMock = vi.fn();
    render(<LandingView onEnterCamera={onEnterCameraMock} />);

    // Select Night Vision card
    const nvgCard = screen.getByTestId('mode-card-night-vision');
    expect(nvgCard).toBeInTheDocument();
    fireEvent.click(nvgCard);

    // Detail stage updates
    const detailStage = screen.getByTestId('mode-detail-stage');
    expect(detailStage).toHaveTextContent('NIGHT VISION');
    expect(detailStage).toHaveTextContent('Phosphor Image Intensifier');

    // Click ENTER WITH NIGHT VISION button
    const enterModeBtn = screen.getByTestId('enter-with-selected-mode-btn');
    expect(enterModeBtn).toHaveTextContent('ENTER WITH NIGHT VISION');

    fireEvent.click(enterModeBtn);
    advanceAwakening(250);

    expect(useFilterStore.getState().activePhotoModeId).toBe('night-vision');
    expect(onEnterCameraMock).toHaveBeenCalledWith({ modeId: 'night-vision' });
  });

  it('8. Keyboard Navigation: Space / Enter on initial screen advances awakening, Escape skips', () => {
    const onEnterCameraMock = vi.fn();
    render(<LandingView onEnterCamera={onEnterCameraMock} />);

    // Press Space to complete awakening
    fireEvent.keyDown(window, { key: ' ' });
    expect(screen.getByTestId('landing-view')).toHaveAttribute('data-stage', 'ready');

    // Press Cmd+Enter to enter camera
    fireEvent.keyDown(window, { key: 'Enter', metaKey: true });
    advanceAwakening(250);
    expect(onEnterCameraMock).toHaveBeenCalled();
  });

  it('9. Session Memory: skips awakening automatically if storeHasBooted is true', () => {
    useUIStore.getState().setHasBooted(true);
    render(<LandingView onEnterCamera={vi.fn()} />);

    expect(screen.getByTestId('landing-view')).toHaveAttribute('data-stage', 'ready');
    expect(screen.queryByTestId('awakening-overlay')).not.toBeInTheDocument();
  });
});
