import { DepthRampType, DepthRampOption } from './types';

export const DEPTH_RAMP_STOPS: Record<DepthRampType, [number, number, number][]> = {
  turbo: [
    [0.18, 0.08, 0.45], // Stop 0: Deep Violet / Far
    [0.12, 0.45, 0.95], // Stop 1: Cyan / Blue
    [0.15, 0.85, 0.35], // Stop 2: Green
    [0.98, 0.82, 0.12], // Stop 3: Yellow
    [0.95, 0.15, 0.10], // Stop 4: Bright Red / Near
  ],
  viridis: [
    [0.267, 0.004, 0.329], // Stop 0: Deep Purple / Far
    [0.191, 0.407, 0.556], // Stop 1: Muted Blue
    [0.127, 0.567, 0.551], // Stop 2: Teal
    [0.369, 0.789, 0.383], // Stop 3: Light Green
    [0.993, 0.906, 0.144], // Stop 4: Bright Yellow / Near
  ],
  grayscale: [
    [0.05, 0.05, 0.05], // Stop 0: Near Black / Far
    [0.28, 0.28, 0.28], // Stop 1: Dark Gray
    [0.52, 0.52, 0.52], // Stop 2: Mid Gray
    [0.78, 0.78, 0.78], // Stop 3: Light Gray
    [1.0, 1.0, 1.0],    // Stop 4: Pure White / Near
  ],
};

/**
 * Returns a flattened 15-float array for WebGL `u_depthRampColors` uniform uploads.
 */
export function getDepthRampFloats(ramp: DepthRampType): number[] {
  const stops = DEPTH_RAMP_STOPS[ramp] || DEPTH_RAMP_STOPS.turbo;
  return stops.flat();
}

export const DEPTH_RAMP_OPTIONS: DepthRampOption[] = [
  {
    id: 'turbo',
    label: 'TURBO',
    dotColor: '#FF4500',
  },
  {
    id: 'viridis',
    label: 'VIRIDIS',
    dotColor: '#20B2AA',
  },
  {
    id: 'grayscale',
    label: 'GRAYSCALE',
    dotColor: '#D3D3D3',
  },
];
