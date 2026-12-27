import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { InstallHint } from './InstallHint';
import { DEMO_CAMERAS } from '../capture/demoCamera';
import { useCameraStore } from '../stores/cameraStore';
import { useCaptureStore } from '../stores/captureStore';
import { useUIStore } from '../stores/uiStore';

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';

const setUserAgent = (ua: string) => {
  Object.defineProperty(window.navigator, 'userAgent', { value: ua, configurable: true });
};

const setStandalone = (standalone: boolean) => {
  Object.defineProperty(window.navigator, 'standalone', { value: standalone, configurable: true });
};

describe('InstallHint', () => {
  beforeEach(() => {
    localStorage.clear();
    useUIStore.getState().resetUI();
    useUIStore.setState({ currentScreen: 'landing' });
    useCameraStore.setState({ activeDeviceId: null });
    setStandalone(false);
  });

  afterEach(() => {
    setUserAgent(ANDROID_UA);
    vi.restoreAllMocks();
  });

  it('shows Add to Home Screen steps in iPhone Safari', () => {
    setUserAgent(IPHONE_UA);
    render(<InstallHint />);

    expect(screen.getByTestId('install-hint')).toBeInTheDocument();
    expect(screen.getByTestId('install-hint-ios-steps')).toHaveTextContent('Add to Home Screen');
    expect(screen.queryByTestId('install-hint-install-btn')).not.toBeInTheDocument();
  });

  it('stays hidden once the app runs from the home screen', () => {
    setUserAgent(IPHONE_UA);
    setStandalone(true);
    render(<InstallHint />);

    expect(screen.queryByTestId('install-hint')).not.toBeInTheDocument();
  });

  it('shows on the camera of an iPhone once the swipe hint is gone', () => {
    setUserAgent(IPHONE_UA);
    useUIStore.setState({ currentScreen: 'camera', hasSeenFirstTimeHint: false });
    render(<InstallHint />);
    expect(screen.queryByTestId('install-hint')).not.toBeInTheDocument();

    act(() => useUIStore.setState({ hasSeenFirstTimeHint: true }));
    expect(screen.getByTestId('install-hint')).toHaveTextContent('Best before your first photos');
  });

  it('stays away from the demo, the gallery and the photo you just took', () => {
    setUserAgent(IPHONE_UA);
    useUIStore.setState({ currentScreen: 'camera', hasSeenFirstTimeHint: true });
    render(<InstallHint />);
    const hint = () => screen.queryByTestId('install-hint');
    expect(hint()).toBeInTheDocument();

    act(() => useCameraStore.setState({ activeDeviceId: DEMO_CAMERAS[0]!.deviceId }));
    expect(hint()).not.toBeInTheDocument();
    act(() => useCameraStore.setState({ activeDeviceId: 'back' }));
    expect(hint()).toBeInTheDocument();

    act(() => useUIStore.setState({ activePanel: 'gallery' }));
    expect(hint()).not.toBeInTheDocument();
    act(() => useUIStore.setState({ activePanel: 'none' }));

    act(() => useCaptureStore.setState({ flowState: 'reviewing' }));
    expect(hint()).not.toBeInTheDocument();
    act(() => useCaptureStore.setState({ flowState: 'idle' }));
    expect(hint()).toBeInTheDocument();
  });

  it('remembers dismissal across visits', () => {
    setUserAgent(IPHONE_UA);
    const { unmount } = render(<InstallHint />);
    fireEvent.click(screen.getByTestId('install-hint-dismiss-btn'));
    expect(screen.queryByTestId('install-hint')).not.toBeInTheDocument();
    unmount();

    render(<InstallHint />);
    expect(screen.queryByTestId('install-hint')).not.toBeInTheDocument();
  });

  it('offers a one-tap install on Android once the browser allows it', async () => {
    setUserAgent(ANDROID_UA);
    render(<InstallHint />);
    expect(screen.queryByTestId('install-hint')).not.toBeInTheDocument();

    const prompt = vi.fn().mockResolvedValue(undefined);
    const installEvent = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    });
    act(() => {
      window.dispatchEvent(installEvent);
    });

    expect(installEvent.defaultPrevented).toBe(true);
    await act(async () => {
      fireEvent.click(screen.getByTestId('install-hint-install-btn'));
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('install-hint')).not.toBeInTheDocument();
  });
});
