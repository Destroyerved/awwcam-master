import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PermissionGate } from './PermissionGate';

describe('PermissionGate Component', () => {
  const onRetryMock = vi.fn();

  it('renders children when status is ready (grant state)', () => {
    render(
      <PermissionGate status="ready" errorMessage={null} onRetry={onRetryMock}>
        <div data-testid="camera-feed">LIVE CAMERA FEED</div>
      </PermissionGate>
    );

    expect(screen.getByTestId('camera-feed')).toBeInTheDocument();
    expect(screen.getByText('LIVE CAMERA FEED')).toBeInTheDocument();
  });

  it('renders initializing UI on requesting state', () => {
    render(
      <PermissionGate status="requesting" errorMessage={null} onRetry={onRetryMock}>
        <div data-testid="camera-feed">LIVE CAMERA FEED</div>
      </PermissionGate>
    );

    expect(screen.queryByTestId('camera-feed')).not.toBeInTheDocument();
    expect(screen.getByText('CAMERA ACCESS NEEDED')).toBeInTheDocument();
    expect(
      screen.getByText(/Awwcam needs camera access to capture and preview monochrome photographs/i)
    ).toBeInTheDocument();
  });

  it('renders denied UI with retry button on denied state', () => {
    render(
      <PermissionGate status="denied" errorMessage="Camera permission denied" onRetry={onRetryMock}>
        <div data-testid="camera-feed">LIVE CAMERA FEED</div>
      </PermissionGate>
    );

    expect(screen.queryByTestId('camera-feed')).not.toBeInTheDocument();
    expect(screen.getByText('CAMERA PERMISSION NEEDED')).toBeInTheDocument();

    const retryBtn = screen.getByRole('button', { name: /TRY AGAIN/i });
    expect(retryBtn).toBeInTheDocument();
    fireEvent.click(retryBtn);
    expect(onRetryMock).toHaveBeenCalledTimes(1);
  });

  it('renders no camera found UI on no-camera-found state', () => {
    render(
      <PermissionGate status="no-camera-found" errorMessage={null} onRetry={onRetryMock}>
        <div>FEED</div>
      </PermissionGate>
    );

    expect(screen.getByText('NO CAMERA DETECTED')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /RESCAN SENSORS/i })).toBeInTheDocument();
  });

  it('renders camera unavailable UI on unavailable state', () => {
    render(
      <PermissionGate status="unavailable" errorMessage={null} onRetry={onRetryMock}>
        <div>FEED</div>
      </PermissionGate>
    );

    expect(screen.getByText('CAMERA CURRENTLY IN USE')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /RECONNECT CAMERA/i })).toBeInTheDocument();
  });

  it('renders unsupported UI on unsupported state', () => {
    render(
      <PermissionGate status="unsupported" errorMessage="WebRTC not supported" onRetry={onRetryMock}>
        <div>FEED</div>
      </PermissionGate>
    );

    expect(screen.getByText('CAMERA NOT SUPPORTED')).toBeInTheDocument();
    expect(screen.getByText('WebRTC not supported')).toBeInTheDocument();
  });

  it('renders switch-failure UI on switch-failure state', () => {
    render(
      <PermissionGate status="switch-failure" errorMessage={null} onRetry={onRetryMock}>
        <div>FEED</div>
      </PermissionGate>
    );

    expect(screen.getByText('UNABLE TO SWITCH CAMERA')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /REVERT TO DEFAULT CAMERA/i })).toBeInTheDocument();
  });
});
