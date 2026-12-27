import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import plugin from 'tailwindcss/plugin.js';

// The colors of both apps come from one file.
const { color: colors } = JSON.parse(
  readFileSync(new URL('../../packages/design-tokens/tokens.json', import.meta.url), 'utf8')
);

// Greys with a hint of cherry, from light text to dark surfaces
const plum = {
  50: colors.textPrimary,
  100: '#F6E6ED',
  200: '#E9D5DE',
  300: colors.textSecondary,
  400: '#BDA1AE',
  500: colors.textMuted,
  600: colors.borderStrong,
  700: colors.borderSubtle,
  800: colors.bgSurfaceElevated,
  900: colors.bgSurface,
  950: colors.bgCanvas,
};

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    // Soft shapes, like the Android app
    borderRadius: {
      none: '0px',
      sm: '6px',
      DEFAULT: '10px',
      md: '12px',
      lg: '16px',
      xl: '20px',
      '2xl': '24px',
      '3xl': '28px',
      full: '9999px',
    },
    boxShadow: {
      none: 'none',
      scrim: '0 2px 12px rgba(0, 0, 0, 0.15)',
      'scrim-sm': '0 1px 6px rgba(0, 0, 0, 0.12)',
      'scrim-lg': '0 4px 24px rgba(0, 0, 0, 0.15)',
      'scrim-t': '0 -4px 16px rgba(0, 0, 0, 0.15)',
      'scrim-b': '0 4px 16px rgba(0, 0, 0, 0.15)',
    },
    dropShadow: {
      none: 'none',
      scrim: '0 2px 8px rgba(0, 0, 0, 0.15)',
      'scrim-lg': '0 4px 16px rgba(0, 0, 0, 0.15)',
    },
    extend: {
      colors: {
        black: colors.bgCanvas,
        background: colors.bgCanvas,
        surface: colors.bgSurface,
        foreground: colors.textPrimary,
        accent: {
          DEFAULT: colors.accentPink,
          deep: colors.accentPinkDeep, // behind white text
          muted: `${colors.accentPink}26`, // 15% opacity tint for halos
        },
        blush: colors.accentBlush,
        ink: colors.ink, // text on blush, butter and white
        // Butter yellow for things that are switched on
        amber: {
          50: '#FFFBEB',
          100: '#FFF6D6',
          200: '#FFEDB0',
          300: colors.accentButter,
          400: colors.accentButter,
          500: '#F5C94F',
          600: '#C9992B',
          700: '#8F6B1E',
          800: '#5C4417',
          900: '#3A2B12',
          950: '#241A0B',
        },
        gray: plum,
        neutral: plum,
      },
      fontFamily: {
        display: ['"Unbounded Variable"', 'system-ui', 'sans-serif'],
        sans: ['"Figtree Variable"', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      // The camera's shiny parts: the chrome ring and the pink shutter
      backgroundImage: {
        chrome: 'linear-gradient(160deg, #FFFFFF 0%, #B9AEB4 32%, #FFFFFF 52%, #8E8289 76%, #EDE6EA 100%)',
        gloss: `radial-gradient(90% 55% at 50% 12%, rgba(255, 255, 255, 0.75), rgba(255, 255, 255, 0) 70%), linear-gradient(180deg, #FF6FA8 0%, ${colors.accentPink} 45%, ${colors.accentPinkDeep} 100%)`,
      },
      transitionDuration: {
        120: '120ms',
        150: '150ms',
        180: '180ms',
        'fade-fast': '120ms',
        'fade': '150ms',
        'fade-slow': '180ms',
        'shutter': '220ms',
        'snap': '280ms',
      },
      transitionTimingFunction: {
        'fade': 'linear',
        'spring': 'cubic-bezier(0.34, 1.56, 0.64, 1)', // Reserved for shutter and filter-strip snap
        'shutter': 'cubic-bezier(0.34, 1.56, 0.64, 1)',
        'snap': 'cubic-bezier(0.34, 1.56, 0.64, 1)',
      },
      spacing: {
        // 18px icon size used by the camera rail (not in Tailwind's default scale)
        '4.5': '1.125rem',
        'safe-top': 'var(--sat)',
        'safe-right': 'var(--sar)',
        'safe-bottom': 'var(--sab)',
        'safe-left': 'var(--sal)',
      },
      inset: {
        'safe-top': 'var(--sat)',
        'safe-right': 'var(--sar)',
        'safe-bottom': 'var(--sab)',
        'safe-left': 'var(--sal)',
      },
    },
  },
  plugins: [
    // A phone on its side: hardly any height, so the controls move to the right edge
    plugin(({ addVariant }) => addVariant('short', '@media (orientation: landscape) and (max-height: 520px)')),
  ],
}
