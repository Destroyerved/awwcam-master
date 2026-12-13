import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ViewfinderGestureLayer } from './ViewfinderGestureLayer';
import { useCameraStore } from '../../stores/cameraStore';
import { CameraControlsProvider, type CameraControls } from '../../camera/CameraControlsContext';

function renderLayer() {
  const applyConstraints = vi.fn().mockResolvedValue(undefined);
  const stream = { getVideoTracks: () => [{ applyConstraints }] } as unknown as MediaStream;
  const toggleFacing = vi.fn().mockResolvedValue(undefined);
  const controls = { stream, toggleFacing } as unknown as CameraControls;
  render(
    <CameraControlsProvider value={controls}>
      <ViewfinderGestureLayer />
    </CameraControlsProvider>
  );
  return { applyConstraints, toggleFacing, layer: screen.getByTestId('viewfinder-gesture-layer') };
}

function tap(layer: HTMLElement, x: number, y: number, timeStamp: number) {
  // jsdom has no PointerEvent constructor with coordinates, so build the events by hand
  for (const type of ['pointerdown', 'pointerup']) {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
    Object.defineProperty(event, 'isPrimary', { value: true });
    Object.defineProperty(event, 'timeStamp', { value: timeStamp });
    fireEvent(layer, event);
  }
}

describe('ViewfinderGestureLayer', () => {
  beforeEach(() => {
    useCameraStore.getState().reset();
    useCameraStore.setState({
      capabilities: {
        zoom: null,
        torch: false,
        focusModes: ['continuous'],
        pointsOfInterest: true,
        exposure: { min: -2, max: 2, step: 0.5 },
      },
    });
  });

  it('focuses where you tap and shows the focus square with a brightness slider', () => {
    const { applyConstraints, layer } = renderLayer();
    tap(layer, 100, 200, 1000);

    expect(applyConstraints).toHaveBeenCalledWith({
      advanced: [{ pointsOfInterest: [expect.objectContaining({ x: expect.any(Number) })], focusMode: 'continuous' }],
    });
    expect(screen.getByTestId('focus-reticle')).toBeInTheDocument();
    expect(screen.getByTestId('exposure-slider')).toHaveAttribute('aria-valuenow', '0');
  });

  it('changes brightness with the slider keys', () => {
    const { layer } = renderLayer();
    tap(layer, 100, 200, 1000);
    const slider = screen.getByTestId('exposure-slider');

    fireEvent.keyDown(slider, { key: 'ArrowUp' });
    fireEvent.keyDown(screen.getByTestId('exposure-slider'), { key: 'ArrowUp' });
    expect(useCameraStore.getState().exposure).toBe(1);
    expect(screen.getByTestId('exposure-slider')).toHaveAttribute('aria-valuetext', '+1.0 EV');
  });

  it('switches cameras on a double tap', () => {
    const { toggleFacing, layer } = renderLayer();
    tap(layer, 100, 200, 1000);
    tap(layer, 104, 203, 1200);
    expect(toggleFacing).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('focus-reticle')).not.toBeInTheDocument();
  });

  it('does not show a focus square on cameras that cannot focus or meter on a point', () => {
    act(() => useCameraStore.setState({ capabilities: { zoom: null, torch: false } }));
    const { applyConstraints, layer } = renderLayer();
    tap(layer, 100, 200, 1000);
    expect(applyConstraints).not.toHaveBeenCalled();
    expect(screen.queryByTestId('focus-reticle')).not.toBeInTheDocument();
  });
});
