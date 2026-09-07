import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DeviceSwitcher } from './DeviceSwitcher';
import { CameraDeviceInfo } from '../../types/camera';

describe('DeviceSwitcher Component', () => {
  const mockDevices: CameraDeviceInfo[] = [
    { deviceId: 'dev-1', label: 'Rear Main Camera', facingMode: 'environment' },
    { deviceId: 'dev-2', label: 'Front TrueDepth Camera', facingMode: 'user' },
    { deviceId: 'dev-3', label: 'Ultra Wide Camera', facingMode: 'environment' },
  ];

  const onSwitchDeviceMock = vi.fn();
  const onToggleFacingMock = vi.fn();

  it('renders nothing if devices list is empty or has only 1 device', () => {
    const { container, rerender } = render(
      <DeviceSwitcher
        devices={[]}
        activeDeviceId={null}
        facingMode="environment"
        onSwitchDevice={onSwitchDeviceMock}
        onToggleFacing={onToggleFacingMock}
      />
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <DeviceSwitcher
        devices={[mockDevices[0]]}
        activeDeviceId="dev-1"
        facingMode="environment"
        onSwitchDevice={onSwitchDeviceMock}
        onToggleFacing={onToggleFacingMock}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders switcher when devices > 1 and triggers flip action', () => {
    render(
      <DeviceSwitcher
        devices={[mockDevices[0], mockDevices[1]]}
        activeDeviceId="dev-1"
        facingMode="environment"
        onSwitchDevice={onSwitchDeviceMock}
        onToggleFacing={onToggleFacingMock}
      />
    );

    const flipBtn = screen.getByTestId('flip-lens-button');
    expect(flipBtn).toBeInTheDocument();
    expect(screen.getByText('FRONT LENS')).toBeInTheDocument();

    fireEvent.click(flipBtn);
    expect(onToggleFacingMock).toHaveBeenCalledTimes(1);
  });

  it('renders select dropdown when >2 devices exist', () => {
    render(
      <DeviceSwitcher
        devices={mockDevices}
        activeDeviceId="dev-1"
        facingMode="environment"
        onSwitchDevice={onSwitchDeviceMock}
        onToggleFacing={onToggleFacingMock}
      />
    );

    const select = screen.getByTestId('device-select');
    expect(select).toBeInTheDocument();

    fireEvent.change(select, { target: { value: 'dev-3' } });
    expect(onSwitchDeviceMock).toHaveBeenCalledWith('dev-3');
  });
});
