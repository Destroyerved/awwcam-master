// Made from tokens.json by scripts/sync-shared-assets.mjs. Do not edit.
export const DESIGN_TOKENS = {
  color: {
    bgCanvas: '#0D070A',
    bgSurface: '#1A0F15',
    bgSurfaceElevated: '#281821',
    bgSurfaceOverlay: '#3A2430',
    borderSubtle: '#3D2733',
    borderStrong: '#6E4C5D',
    textPrimary: '#FFF3F7',
    textSecondary: '#DCC3CE',
    textMuted: '#AB8E9B',
    accentPink: '#FF2E7E',
    accentPinkDeep: '#E0115F',
    accentBlush: '#FFD3E3',
    accentButter: '#FFE07A',
    accentIce: '#A9E5FF',
    ink: '#2B0716',
    statusSuccess: '#6EE7A8',
    statusWarning: '#FFC45C',
    statusDanger: '#FF5C5C',
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
    minTouchTargetDp: 48,
  },
  radius: {
    none: 0,
    sm: 10,
    md: 16,
    lg: 24,
    pill: 9999,
  },
  typography: {
    fontDisplay: 'Unbounded',
    fontSans: 'Figtree',
  },
  motion: {
    fadeFastMs: 120,
    fadeMs: 150,
    viewfinderMs: 200,
    shutterMs: 220,
    snapMs: 280,
  },
} as const;

export type DesignTokens = typeof DESIGN_TOKENS;
