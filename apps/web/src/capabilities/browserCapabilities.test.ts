import { describe, it, expect, vi, afterEach } from 'vitest';
import { DeviceCapabilityReportSchema } from '@awwcam/shared-types';
import {
  gatherBrowserCapabilities,
  inspectTrackCapabilities,
  probeWebGPUAdapter,
  applyTrackConstraint,
} from './browserCapabilities';

describe('browserCapabilities', () => {
  const originalNavigator = globalThis.navigator;

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
      writable: true,
    });
    vi.restoreAllMocks();
  });

  it('honestly reports iOS Safari limitations (no fake RAW DNG or manual ISO/shutter)', async () => {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      writable: true,
      value: {
        ...originalNavigator,
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
        mediaDevices: {
          getUserMedia: vi.fn(),
          enumerateDevices: vi.fn().mockResolvedValue([
            { deviceId: 'back-cam', kind: 'videoinput', label: 'Back Camera', groupId: 'g1' },
          ]),
          getSupportedConstraints: vi.fn().mockReturnValue({ facingMode: true, width: true }),
        },
        storage: {
          estimate: vi.fn().mockResolvedValue({ usage: 1024, quota: 10_000_000 }),
          persisted: vi.fn().mockResolvedValue(false),
        },
      },
    });

    const summary = await gatherBrowserCapabilities();
    expect(summary.isIosDevice).toBe(true);
    expect(summary.isIosSafari).toBe(true);
    expect(summary.report.platform).toBe('ios-pwa');
    expect(summary.report.supportsRawDng).toBe(false);
    expect(summary.report.supportsManualExposure).toBe(false);
    expect(summary.report.supportsManualFocus).toBe(false);
    expect(summary.report.supportsKelvinWhiteBalance).toBe(false);
    expect(() => DeviceCapabilityReportSchema.parse(summary.report)).not.toThrow();
  });

  it('inspects MediaStreamTrack capabilities only when exposed by the track', async () => {
    const mockTrack = {
      getCapabilities: () => ({
        exposureCompensation: { min: -2, max: 2, step: 0.25 },
        zoom: { min: 1, max: 5, step: 0.1 },
        torch: true,
        focusMode: ['continuous', 'manual'],
        whiteBalanceMode: ['continuous', 'manual'],
        colorTemperature: { min: 2800, max: 6500, step: 100 },
      }),
      getSettings: () => ({
        exposureCompensation: 0.5,
        zoom: 1.5,
        torch: false,
        focusMode: 'continuous',
      }),
      applyConstraints: vi.fn().mockResolvedValue(undefined),
    } as unknown as MediaStreamTrack;

    const caps = inspectTrackCapabilities(mockTrack, { pointsOfInterest: true } as MediaTrackSupportedConstraints);
    expect(caps.exposureCompensation).toEqual({
      supported: true,
      min: -2,
      max: 2,
      step: 0.25,
      current: 0.5,
    });
    expect(caps.zoom.supported).toBe(true);
    expect(caps.torch.supported).toBe(true);
    expect(caps.focusMode.supportsManual).toBe(true);
    expect(caps.colorTemperature.supported).toBe(true);
    expect(caps.supportsPointsOfInterest).toBe(true);
    expect(caps.iso.supported).toBe(false);

    const applied = await applyTrackConstraint(mockTrack, { zoom: 2.0 });
    expect(applied).toBe(true);
    expect(mockTrack.applyConstraints).toHaveBeenCalled();
  });

  it('detects WebGPU adapter availability cleanly when exposed and when absent', async () => {
    const absent = await probeWebGPUAdapter();
    expect(absent.supported).toBe(false);

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      writable: true,
      value: {
        ...originalNavigator,
        gpu: {
          requestAdapter: vi.fn().mockResolvedValue({
            info: { vendor: 'Apple', description: 'Apple GPU' },
          }),
        },
      },
    });

    const present = await probeWebGPUAdapter();
    expect(present.supported).toBe(true);
    expect(present.adapterName).toContain('Apple GPU');
  });
});
