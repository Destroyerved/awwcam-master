import type { DeviceCapabilityReport } from '@awwcam/shared-types';
import { getPlatformKind, isIosDevice, isIosSafari, isStandaloneDisplay } from '../pwa/platform';

export interface NumericTrackRange {
  supported: boolean;
  min: number;
  max: number;
  step: number;
  current?: number;
}

export interface ModeTrackCapability {
  supported: boolean;
  modes: string[];
  current?: string;
  supportsManual: boolean;
}

export interface BooleanTrackCapability {
  supported: boolean;
  current?: boolean;
}

export interface TrackHardwareCapabilities {
  exposureCompensation: NumericTrackRange;
  exposureMode: ModeTrackCapability;
  zoom: NumericTrackRange;
  torch: BooleanTrackCapability;
  focusMode: ModeTrackCapability;
  whiteBalanceMode: ModeTrackCapability;
  colorTemperature: NumericTrackRange;
  iso: NumericTrackRange;
  exposureTime: NumericTrackRange;
  supportsPointsOfInterest: boolean;
}

export interface BrowserCapabilitySummary {
  hasMediaDevices: boolean;
  hasGetUserMedia: boolean;
  hasEnumerateDevices: boolean;
  hasGetSupportedConstraints: boolean;
  hasImageCapture: boolean;
  supportsWebGL2: boolean;
  supportsWebGPU: boolean;
  webGpuAdapterName?: string;
  webGpuReason?: string;
  supportsIndexedDB: boolean;
  supportsStorageEstimate: boolean;
  storageUsageBytes?: number;
  storageQuotaBytes?: number;
  storagePersisted?: boolean;
  isStandalonePwa: boolean;
  isIosDevice: boolean;
  isIosSafari: boolean;
  supportedConstraints: MediaTrackSupportedConstraints;
  trackCapabilities: TrackHardwareCapabilities;
  report: DeviceCapabilityReport;
}

const UNSUPPORTED_RANGE: NumericTrackRange = {
  supported: false,
  min: 0,
  max: 0,
  step: 0,
};

const UNSUPPORTED_MODE: ModeTrackCapability = {
  supported: false,
  modes: [],
  supportsManual: false,
};

function extractNumericRange(
  raw: unknown,
  current: unknown
): NumericTrackRange {
  if (!raw || typeof raw !== 'object') {
    return { ...UNSUPPORTED_RANGE };
  }
  const obj = raw as { min?: unknown; max?: unknown; step?: unknown };
  if (typeof obj.min !== 'number' || typeof obj.max !== 'number' || obj.max <= obj.min) {
    return { ...UNSUPPORTED_RANGE };
  }
  const step = typeof obj.step === 'number' && obj.step > 0 ? obj.step : (obj.max - obj.min) / 20;
  return {
    supported: true,
    min: obj.min,
    max: obj.max,
    step,
    current: typeof current === 'number' ? current : undefined,
  };
}

function extractModeCapability(
  raw: unknown,
  current: unknown
): ModeTrackCapability {
  if (!Array.isArray(raw) || raw.length === 0) {
    return { ...UNSUPPORTED_MODE };
  }
  const modes = raw.filter((v): v is string => typeof v === 'string');
  if (modes.length === 0) {
    return { ...UNSUPPORTED_MODE };
  }
  return {
    supported: true,
    modes,
    current: typeof current === 'string' ? current : undefined,
    supportsManual: modes.includes('manual'),
  };
}

export function getSupportedMediaConstraints(): MediaTrackSupportedConstraints {
  try {
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getSupportedConstraints) {
      return navigator.mediaDevices.getSupportedConstraints();
    }
  } catch {
    // Ignore restricted environment failures
  }
  return {};
}

export function detectWebGL2Support(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return false;
    try {
      const loseExt = gl.getExtension?.('WEBGL_lose_context');
      loseExt?.loseContext?.();
    } catch {
      // Ignore cleanup errors
    }
    return true;
  } catch {
    return false;
  }
}

export async function probeWebGPUAdapter(): Promise<{
  supported: boolean;
  adapterName?: string;
  reason?: string;
}> {
  if (typeof navigator === 'undefined') {
    return { supported: false, reason: 'Navigator unavailable' };
  }
  const navWithGpu = navigator as Navigator & {
    gpu?: {
      requestAdapter?: (opts?: { powerPreference?: string }) => Promise<{
        info?: { vendor?: string; architecture?: string; description?: string; device?: string };
        requestAdapterInfo?: () => Promise<{ vendor?: string; architecture?: string; description?: string; device?: string }>;
      } | null>;
    };
  };

  if (!navWithGpu.gpu || typeof navWithGpu.gpu.requestAdapter !== 'function') {
    return { supported: false, reason: 'WebGPU API not exposed by browser' };
  }

  try {
    const adapter = await navWithGpu.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) {
      return { supported: false, reason: 'No compatible WebGPU adapter found' };
    }
    let info = adapter.info;
    if (!info && typeof adapter.requestAdapterInfo === 'function') {
      try {
        info = await adapter.requestAdapterInfo();
      } catch {
        // Ignore adapter info errors
      }
    }
    const labelParts = [info?.vendor, info?.description || info?.device, info?.architecture].filter(
      (part): part is string => Boolean(part && part.trim().length > 0)
    );
    return {
      supported: true,
      adapterName: labelParts.length > 0 ? labelParts.join(' ') : 'WebGPU Adapter',
    };
  } catch (err) {
    return {
      supported: false,
      reason: err instanceof Error ? err.message : 'WebGPU adapter request failed',
    };
  }
}

/**
 * Inspects an active MediaStreamTrack for hardware controls actually exposed by the browser.
 * Never fabricates manual controls (e.g. ISO/shutter/RAW on iOS Safari).
 */
export function inspectTrackCapabilities(
  track?: MediaStreamTrack | null,
  supportedConstraints: MediaTrackSupportedConstraints = getSupportedMediaConstraints()
): TrackHardwareCapabilities {
  const constraintsMap = supportedConstraints as Record<string, boolean | undefined>;
  const supportsPointsOfInterest = Boolean(constraintsMap.pointsOfInterest);

  if (!track) {
    return {
      exposureCompensation: { ...UNSUPPORTED_RANGE },
      exposureMode: { ...UNSUPPORTED_MODE },
      zoom: { ...UNSUPPORTED_RANGE },
      torch: { supported: false },
      focusMode: { ...UNSUPPORTED_MODE },
      whiteBalanceMode: { ...UNSUPPORTED_MODE },
      colorTemperature: { ...UNSUPPORTED_RANGE },
      iso: { ...UNSUPPORTED_RANGE },
      exposureTime: { ...UNSUPPORTED_RANGE },
      supportsPointsOfInterest,
    };
  }

  let rawCaps: Record<string, unknown> = {};
  let rawSettings: Record<string, unknown> = {};

  try {
    if (typeof track.getCapabilities === 'function') {
      rawCaps = (track.getCapabilities() || {}) as Record<string, unknown>;
    }
  } catch {
    rawCaps = {};
  }

  try {
    if (typeof track.getSettings === 'function') {
      rawSettings = (track.getSettings() || {}) as Record<string, unknown>;
    }
  } catch {
    rawSettings = {};
  }

  const torchSupported = rawCaps.torch === true || (Array.isArray(rawCaps.torch) && rawCaps.torch.includes(true));

  return {
    exposureCompensation: extractNumericRange(
      rawCaps.exposureCompensation,
      rawSettings.exposureCompensation
    ),
    exposureMode: extractModeCapability(rawCaps.exposureMode, rawSettings.exposureMode),
    zoom: extractNumericRange(rawCaps.zoom, rawSettings.zoom),
    torch: {
      supported: torchSupported,
      current: typeof rawSettings.torch === 'boolean' ? rawSettings.torch : undefined,
    },
    focusMode: extractModeCapability(rawCaps.focusMode, rawSettings.focusMode),
    whiteBalanceMode: extractModeCapability(
      rawCaps.whiteBalanceMode,
      rawSettings.whiteBalanceMode
    ),
    colorTemperature: extractNumericRange(
      rawCaps.colorTemperature,
      rawSettings.colorTemperature
    ),
    iso: extractNumericRange(rawCaps.iso, rawSettings.iso),
    exposureTime: extractNumericRange(rawCaps.exposureTime, rawSettings.exposureTime),
    supportsPointsOfInterest,
  };
}

/**
 * Safely applies a single constraint patch on a live MediaStreamTrack.
 * Uses `{ advanced: [patch] }` first and falls back to top-level constraint application.
 */
export async function applyTrackConstraint(
  track: MediaStreamTrack | null | undefined,
  patch: Record<string, unknown>
): Promise<boolean> {
  if (!track || typeof track.applyConstraints !== 'function') {
    return false;
  }
  try {
    await track.applyConstraints({ advanced: [patch as MediaTrackConstraintSet] });
    return true;
  } catch {
    try {
      await track.applyConstraints(patch as MediaTrackConstraints);
      return true;
    } catch {
      return false;
    }
  }
}

function classifyFacingFromLabel(label: string): 'front' | 'back' | 'external' {
  const lower = label.toLowerCase();
  if (
    lower.includes('front') ||
    lower.includes('user') ||
    lower.includes('facetime') ||
    lower.includes('selfie')
  ) {
    return 'front';
  }
  if (lower.includes('back') || lower.includes('rear') || lower.includes('environment')) {
    return 'back';
  }
  return 'external';
}

function classifyLensTypeFromLabel(
  label: string
): 'ultra-wide' | 'wide' | 'telephoto' | 'macro' | 'unknown' {
  const lower = label.toLowerCase();
  if (lower.includes('ultra')) return 'ultra-wide';
  if (lower.includes('tele')) return 'telephoto';
  if (lower.includes('macro')) return 'macro';
  if (lower.includes('wide') || lower.includes('main') || lower.includes('back')) return 'wide';
  return 'unknown';
}

function extractOsVersion(ua: string): string | undefined {
  const iosMatch = ua.match(/OS (\d+[_.]\d+(?:[_.]\d+)?)/i);
  if (iosMatch) return `iOS ${iosMatch[1].replace(/_/g, '.')}`;
  const macMatch = ua.match(/Mac OS X (\d+[_.]\d+(?:[_.]\d+)?)/i);
  if (macMatch) return `macOS ${macMatch[1].replace(/_/g, '.')}`;
  const androidMatch = ua.match(/Android (\d+(?:\.\d+)?)/i);
  if (androidMatch) return `Android ${androidMatch[1]}`;
  const winMatch = ua.match(/Windows NT (\d+\.\d+)/i);
  if (winMatch) return `Windows NT ${winMatch[1]}`;
  return undefined;
}

export async function gatherBrowserCapabilities(options?: {
  stream?: MediaStream | null;
  devices?: MediaDeviceInfo[];
}): Promise<BrowserCapabilitySummary> {
  const hasNav = typeof navigator !== 'undefined';
  const hasMediaDevices = Boolean(hasNav && navigator.mediaDevices);
  const hasGetUserMedia = Boolean(hasMediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');
  const hasEnumerateDevices = Boolean(
    hasMediaDevices && typeof navigator.mediaDevices.enumerateDevices === 'function'
  );
  const hasGetSupportedConstraints = Boolean(
    hasMediaDevices && typeof navigator.mediaDevices.getSupportedConstraints === 'function'
  );
  const hasImageCapture =
    typeof globalThis !== 'undefined' &&
    typeof (globalThis as { ImageCapture?: unknown }).ImageCapture === 'function';

  const supportedConstraints = getSupportedMediaConstraints();
  const supportsWebGL2 = detectWebGL2Support();
  const webGpuProbe = await probeWebGPUAdapter();
  const supportsIndexedDB = typeof indexedDB !== 'undefined';

  let supportsStorageEstimate = false;
  let storageUsageBytes: number | undefined;
  let storageQuotaBytes: number | undefined;
  let storagePersisted: boolean | undefined;

  if (hasNav && navigator.storage) {
    if (typeof navigator.storage.estimate === 'function') {
      supportsStorageEstimate = true;
      try {
        const est = await navigator.storage.estimate();
        storageUsageBytes = est.usage;
        storageQuotaBytes = est.quota;
      } catch {
        // Ignore storage estimate failure
      }
    }
    if (typeof navigator.storage.persisted === 'function') {
      try {
        storagePersisted = await navigator.storage.persisted();
      } catch {
        // Ignore persisted probe failure
      }
    }
  }

  const activeTrack = options?.stream?.getVideoTracks?.()[0] ?? null;
  const trackCapabilities = inspectTrackCapabilities(activeTrack, supportedConstraints);

  let enumeratedDevices: MediaDeviceInfo[] = options?.devices ?? [];
  if (!options?.devices && hasEnumerateDevices) {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      enumeratedDevices = all.filter((d) => d.kind === 'videoinput');
    } catch {
      enumeratedDevices = [];
    }
  }

  const lenses = enumeratedDevices
    .filter((d) => d.kind === 'videoinput')
    .map((d, idx) => ({
      id: d.deviceId || `cam-${idx + 1}`,
      label: d.label || `Camera ${idx + 1}`,
      facing: classifyFacingFromLabel(d.label || ''),
      type: classifyLensTypeFromLabel(d.label || ''),
      isoRange: trackCapabilities.iso.supported
        ? ([trackCapabilities.iso.min, trackCapabilities.iso.max] as [number, number])
        : null,
      exposureNsRange: trackCapabilities.exposureTime.supported
        ? ([
            Math.round(trackCapabilities.exposureTime.min * 100_000),
            Math.round(trackCapabilities.exposureTime.max * 100_000),
          ] as [number, number])
        : null,
    }));

  const ua = hasNav ? navigator.userAgent : 'SSR';
  const ios = isIosDevice();
  const iosSafari = isIosSafari();
  const standalone = isStandaloneDisplay();

  const notes: string[] = [];
  if (iosSafari) {
    notes.push(
      'iOS Safari/WebKit manages camera permission persistence per origin/session and does not expose manual ISO, shutter speed, Kelvin WB, or RAW DNG.'
    );
  }
  if (!webGpuProbe.supported) {
    notes.push(
      supportsWebGL2
        ? `WebGPU unavailable (${webGpuProbe.reason ?? 'not supported'}); running WebGL2 hardware film pipeline.`
        : 'WebGPU and WebGL2 unavailable; running Canvas2D fallback.'
    );
  } else {
    notes.push(`WebGPU adapter available (${webGpuProbe.adapterName}); progressive compute/render ready.`);
  }
  notes.push('Web capture outputs JPEG, PNG, or WebP; Camera2 RAW DNG is only available on native Android.');

  const report: DeviceCapabilityReport = {
    generatedAt: new Date().toISOString(),
    platform: getPlatformKind(),
    userAgentOrModel: ua,
    osVersion: extractOsVersion(ua),
    cameraAccessAvailable: hasMediaDevices && hasGetUserMedia,
    supportsRawDng: false,
    supportsHeif: false,
    supportsManualExposure: trackCapabilities.exposureMode.supportsManual,
    supportsManualFocus: trackCapabilities.focusMode.supportsManual,
    supportsKelvinWhiteBalance: trackCapabilities.colorTemperature.supported,
    supportsExposureCompensation: trackCapabilities.exposureCompensation.supported,
    supportsWebGL2,
    supportsWebGPU: webGpuProbe.supported,
    supportsIndexedDB,
    supportsImageCapture: hasImageCapture,
    isStandalonePwa: standalone,
    isIosSafari: iosSafari,
    lenses,
    notes,
  };

  return {
    hasMediaDevices,
    hasGetUserMedia,
    hasEnumerateDevices,
    hasGetSupportedConstraints,
    hasImageCapture,
    supportsWebGL2,
    supportsWebGPU: webGpuProbe.supported,
    webGpuAdapterName: webGpuProbe.adapterName,
    webGpuReason: webGpuProbe.reason,
    supportsIndexedDB,
    supportsStorageEstimate,
    storageUsageBytes,
    storageQuotaBytes,
    storagePersisted,
    isStandalonePwa: standalone,
    isIosDevice: ios,
    isIosSafari: iosSafari,
    supportedConstraints,
    trackCapabilities,
    report,
  };
}
