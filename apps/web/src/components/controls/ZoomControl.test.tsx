import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ZoomControl, activePreset } from './ZoomControl';
import { useCameraStore } from '../../stores/cameraStore';
import { CameraControlsProvider, type CameraControls } from '../../camera/CameraControlsContext';

describe('ZoomControl', () => {
  beforeEach(() => {
    useCameraStore.getState().reset();
  });

  it('zooms digitally with 1× / 2× / 5× steps and shows the live zoom on the active step', () => {
    render(<ZoomControl />);
    expect(screen.getByTestId('zoom-preset-1')).toHaveTextContent('1×');

    fireEvent.click(screen.getByTestId('zoom-preset-2'));
    expect(useCameraStore.getState().zoom).toBe(2);

    act(() => useCameraStore.getState().setZoom(2.7));
    expect(activePreset([1, 2, 5], 2.7)).toBe(2);
    expect(screen.getByTestId('zoom-preset-2')).toHaveTextContent('2.7×');
    expect(screen.queryByTestId('lens-picker-btn')).not.toBeInTheDocument();
  });

  it('lists every back lens the phone exposes and switches to the picked one', () => {
    const switchDevice = vi.fn().mockResolvedValue(undefined);
    useCameraStore.setState({
      facingMode: 'environment',
      activeDeviceId: 'main',
      devices: [
        { deviceId: 'main', label: 'camera2 0, facing back', facingMode: 'environment' },
        { deviceId: 'uw', label: 'camera2 2, facing back', facingMode: 'environment' },
        { deviceId: 'front', label: 'camera2 1, facing front', facingMode: 'user' },
      ],
    });
    const controls = { switchDevice } as unknown as CameraControls;

    render(
      <CameraControlsProvider value={controls}>
        <ZoomControl />
      </CameraControlsProvider>
    );
    fireEvent.click(screen.getByTestId('lens-picker-btn'));

    expect(screen.getByTestId('lens-option-main')).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByTestId('lens-option-front')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('lens-option-uw'));
    expect(switchDevice).toHaveBeenCalledWith('uw');
    expect(screen.queryByTestId('lens-menu')).not.toBeInTheDocument();
  });
});
