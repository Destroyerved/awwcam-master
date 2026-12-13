import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { webPermissionManager } from './webPermissionManager';
import { useCameraStream } from '../hooks/useCameraStream';
import { useCameraStore } from '../stores/cameraStore';

describe('webPermissionManager & Request-Once Lifecycle', () => {
  const originalNavigator = globalThis.navigator;

  beforeEach(() => {
    webPermissionManager.reset();
    useCameraStore.getState().reset();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
      writable: true,
    });
    vi.restoreAllMocks();
  });

  it('tracks not-requested -> explained -> granted -> revoked transitions', () => {
    expect(webPermissionManager.getFlowState()).toBe('not-requested');
    webPermissionManager.markExplained();
    expect(webPermissionManager.getFlowState()).toBe('explained');

    webPermissionManager.recordOutcome('granted');
    expect(webPermissionManager.getFlowState()).toBe('granted');

    // Subsequent denial after grant is classified as 'revoked'
    webPermissionManager.recordOutcome('denied');
    expect(webPermissionManager.getFlowState()).toBe('revoked');
  });

  it('does NOT auto-prompt getUserMedia in a loop when denied state is persisted', async () => {
    webPermissionManager.recordOutcome('denied');

    const getUserMediaMock = vi.fn();
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      writable: true,
      value: {
        ...originalNavigator,
        mediaDevices: {
          getUserMedia: getUserMediaMock,
          enumerateDevices: vi.fn().mockResolvedValue([]),
        },
      },
    });

    const { result } = renderHook(() => useCameraStream({ enabled: true }));

    await waitFor(() => {
      expect(result.current.status).toBe('denied');
    });

    // Must NOT call getUserMedia automatically when previously denied
    expect(getUserMediaMock).not.toHaveBeenCalled();

    // User-initiated retry DOES call getUserMedia
    getUserMediaMock.mockResolvedValueOnce({
      getTracks: () => [],
      getVideoTracks: () => [],
    });
    await act(async () => {
      await result.current.retry();
    });
    expect(getUserMediaMock).toHaveBeenCalledTimes(1);
    expect(webPermissionManager.getFlowState()).toBe('granted');
  });

  it('provides honest Safari guidance when running on iOS Safari', () => {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      writable: true,
      value: {
        ...originalNavigator,
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      },
    });

    const text = webPermissionManager.getGuidanceText('denied');
    expect(text.toLowerCase()).toContain('safari');
  });
});
