import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CameraSettingsSheet } from './CameraSettingsSheet';
import { useUIStore } from '../../stores/uiStore';
import { useCameraStore } from '../../stores/cameraStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { useFrameStore } from '../../stores/frameStore';
import { useCaptureStore } from '../../stores/captureStore';
import { CameraControlsProvider, type CameraControls } from '../../camera/CameraControlsContext';

describe('CameraSettingsSheet', () => {
  beforeEach(() => {
    useSettingsStore.getState().resetSettings();
    useCameraStore.getState().reset();
    useUIStore.getState().setActivePanel('settings');
  });

  it('stays hidden until the gear opens it, and closes', () => {
    useUIStore.getState().setActivePanel('none');
    const { rerender } = render(<CameraSettingsSheet />);
    expect(screen.queryByTestId('camera-settings-sheet')).not.toBeInTheDocument();

    useUIStore.getState().setActivePanel('settings');
    rerender(<CameraSettingsSheet />);
    expect(screen.getByTestId('camera-settings-sheet')).toBeInTheDocument();
    expect(screen.getByText(__APP_VERSION__)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('settings-close-btn'));
    expect(useUIStore.getState().activePanel).toBe('none');
  });

  it('changes photo, video and viewfinder settings', () => {
    render(<CameraSettingsSheet />);

    fireEvent.click(screen.getByTestId('setting-review'));
    expect(useSettingsStore.getState().reviewAfterCapture).toBe(false);

    fireEvent.click(screen.getByTestId('setting-photo-quality-high'));
    expect(useCaptureStore.getState().outputResolution).toBe('high');

    fireEvent.click(screen.getByTestId('setting-video-quality-720p'));
    expect(useSettingsStore.getState().videoQuality).toBe('720p');

    fireEvent.click(screen.getByTestId('setting-record-audio'));
    expect(useSettingsStore.getState().recordAudio).toBe(false);

    fireEvent.click(screen.getByTestId('setting-grid'));
    expect(useFrameStore.getState().settings.activeGuideId).toBe('rule_of_thirds');
  });

  it('lists every camera on the phone and switches to the one picked', () => {
    const switchDevice = vi.fn().mockResolvedValue(undefined);
    useCameraStore.setState({
      activeDeviceId: 'back-0',
      devices: [
        { deviceId: 'back-0', label: 'camera2 0, facing back', facingMode: 'environment' },
        { deviceId: 'back-2', label: 'camera2 2, facing back', facingMode: 'environment' },
        { deviceId: 'front-1', label: 'camera2 1, facing front', facingMode: 'user' },
      ],
    });
    render(
      <CameraControlsProvider value={{ switchDevice } as unknown as CameraControls}>
        <CameraSettingsSheet />
      </CameraControlsProvider>
    );

    expect(screen.getByTestId('settings-lens-back-0')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('settings-lens-front-1'));
    expect(switchDevice).toHaveBeenCalledWith('front-1');
  });

  it('shows which camera features this phone offers', () => {
    useCameraStore.setState({
      capabilities: {
        zoom: { min: 0.6, max: 10, step: 0.1 },
        torch: true,
        focusModes: ['continuous'],
        pointsOfInterest: true,
        exposure: null,
      },
    });
    render(<CameraSettingsSheet />);
    expect(screen.getByText('Hardware 0.6–10×')).toBeInTheDocument();
    expect(screen.getAllByText('Yes')).toHaveLength(2);
    expect(screen.getByText('Not on this device')).toBeInTheDocument();
  });
});
