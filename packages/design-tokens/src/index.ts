export interface DesignTokens {
  color: {
    bgCanvas: string;
    bgSurface: string;
    bgSurfaceElevated: string;
    bgSurfaceOverlay: string;
    borderSubtle: string;
    borderStrong: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    accentShutter: string;
    accentFilmAmber: string;
    accentHudCyan: string;
    statusSuccess: string;
    statusWarning: string;
    statusDanger: string;
  };
  spacing: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
    xxl: number;
    minTouchTargetDp: number;
  };
  radius: {
    none: number;
    sm: number;
    md: number;
    lg: number;
    pill: number;
  };
  typography: {
    fontSans: string;
    fontHud: string;
    fontMono: string;
  };
  motion: {
    fadeFastMs: number;
    fadeMs: number;
    viewfinderMs: number;
    shutterMs: number;
    snapMs: number;
  };
}

export const DESIGN_TOKENS: DesignTokens = {
  color: {
    bgCanvas: '#0A0A0A',
    bgSurface: '#141412',
    bgSurfaceElevated: '#1E1E1C',
    bgSurfaceOverlay: '#2A2A26',
    borderSubtle: '#2E2E2A',
    borderStrong: '#474742',
    textPrimary: '#F5F5F0',
    textSecondary: '#B0B0A8',
    textMuted: '#8A8A82',
    accentShutter: '#E8492A',
    accentFilmAmber: '#F59E0B',
    accentHudCyan: '#00F0FF',
    statusSuccess: '#22C55E',
    statusWarning: '#F59E0B',
    statusDanger: '#EF4444',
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
    sm: 2,
    md: 6,
    lg: 12,
    pill: 9999,
  },
  typography: {
    fontSans: 'Inter',
    fontHud: 'Barlow Condensed',
    fontMono: 'JetBrains Mono',
  },
  motion: {
    fadeFastMs: 120,
    fadeMs: 150,
    viewfinderMs: 200,
    shutterMs: 220,
    snapMs: 280,
  },
};
