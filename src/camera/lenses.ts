import type { CameraDeviceInfo, CameraFacingMode } from '../types/camera';

export type LensKind = 'ultra-wide' | 'wide' | 'telephoto' | 'multi' | 'front' | 'other';

export interface LensOption {
  deviceId: string;
  kind: LensKind;
  /** Friendly name for menus, e.g. "Ultra wide" or "Back camera 2" */
  name: string;
  facingMode: CameraFacingMode;
}

/**
 * Works out what a camera is from its label. Safari names lenses ("Back Ultra Wide Camera",
 * "Back Telephoto Camera", "Back Triple Camera"); Chrome on Android uses "camera2 2, facing back",
 * which says nothing about the lens, so those become numbered cameras.
 */
export function classifyLens(label: string, facingMode: CameraFacingMode | undefined): LensKind {
  const text = label.toLowerCase();
  if (facingMode === 'user' || /front|facetime|selfie|user/.test(text)) return 'front';
  if (/ultra\s*wide|ultrawide|\buw\b|0\.5/.test(text)) return 'ultra-wide';
  if (/tele|zoom/.test(text)) return 'telephoto';
  if (/dual|triple|multi/.test(text)) return 'multi';
  if (/^back camera$|\bwide\b|\bmain\b/.test(text)) return 'wide';
  return 'other';
}

const KIND_NAMES: Record<Exclude<LensKind, 'other'>, string> = {
  'ultra-wide': 'Ultra wide',
  wide: 'Wide',
  telephoto: 'Telephoto',
  multi: 'Auto (all lenses)',
  front: 'Front',
};

/** Order lenses like a camera app: ultra wide, wide, telephoto, then the rest. */
const KIND_ORDER: LensKind[] = ['ultra-wide', 'wide', 'multi', 'telephoto', 'other', 'front'];

/** All cameras that face the given way, with friendly names, in a stable order. */
export function getLensOptions(devices: CameraDeviceInfo[], facingMode: CameraFacingMode): LensOption[] {
  const matching = devices.filter((device) => (device.facingMode ?? 'environment') === facingMode);
  const options = matching.map((device, index) => {
    const kind = classifyLens(device.label, device.facingMode);
    const side = facingMode === 'user' ? 'Front' : 'Back';
    const name =
      kind === 'other' || (kind === 'front' && matching.length > 1)
        ? `${side} camera ${index + 1}`
        : KIND_NAMES[kind as Exclude<LensKind, 'other'>];
    return { deviceId: device.deviceId, kind, name, facingMode };
  });
  return options.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
}
