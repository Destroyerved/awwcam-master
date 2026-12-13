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

  it('keeps the camera UI up while the camera starts, with no permission screen', () => {
    for (const status of ['idle', 'requesting'] as const) {
      const { unmount } = render(
        <PermissionGate status={status} errorMessage={null} onRetry={onRetryMock}>
          <div data-testid="camera-feed">LIVE CAMERA FEED</div>
        </PermissionGate>
      );

      expect(screen.getByTestId('camera-feed')).toBeInTheDocument();
      expect(screen.getByTestId('camera-starting')).toHaveTextContent('STARTING CAMERA');
      expect(screen.queryByText('CAMERA ACCESS NEEDED')).not.toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      unmount();
    }
  });

  it('sends Android app users to system Settings when the camera is denied', async () => {
    (window as Window & { Capacitor?: unknown }).Capacitor = { isNativePlatform: () => true };
    const openSettings = vi.fn().mockResolvedValue(undefined);
    vi.doMock('../../native/nativeSystem', () => ({ openAppSettings: openSettings }));
    vi.resetModules();
    const { PermissionGate: NativeGate } = await import('./PermissionGate');

    render(
      <NativeGate status="denied" errorMessage="Camera permission denied" onRetry={onRetryMock}>
        <div data-testid="camera-feed">LIVE CAMERA FEED</div>
      </NativeGate>
    );
    fireEvent.click(screen.getByRole('button', { name: /OPEN SETTINGS/i }));

    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/You only need to do this once/i)).toBeInTheDocument();
    vi.doUnmock('../../native/nativeSystem');
    (window as Window & { Capacitor?: unknown }).Capacitor = undefined;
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
