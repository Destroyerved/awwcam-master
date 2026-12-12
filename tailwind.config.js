/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    borderRadius: {
      none: '0px',
      sm: '1px',
      DEFAULT: '2px',
      md: '2px',
      lg: '2px',
      xl: '2px',
      '2xl': '2px',
      '3xl': '2px',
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
        background: '#0A0A0A',
        foreground: '#F5F5F0',
        accent: {
          DEFAULT: '#E8492A', // Reserved strictly for record/timer indicators
          muted: '#E8492A26', // 15% opacity tint for indicator halos
        },
        gray: {
          50: '#F5F5F0',
          100: '#E6E6E1',
          200: '#D5D5CE',
          300: '#B0B0A8',
          400: '#8A8A82',
          500: '#666660',
          600: '#474742',
          700: '#2E2E2A',
          800: '#1E1E1C',
          900: '#141412',
          950: '#0A0A0A',
        },
      },
      fontFamily: {
        hud: ['"Barlow Condensed"', '"DIN Alternate"', 'Impact', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        body: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['Inter', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      letterSpacing: {
        hud: '0.15em',
        'hud-wide': '0.22em',
        'hud-widest': '0.3em',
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
  plugins: [],
}
