import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Generates favicon, PWA, maskable and Apple touch icons from public/icon.svg at build time.
// Padded icons sit on the app's dark background instead of the preset's default white.
const BACKGROUND = '#0A0A0A';

export default defineConfig({
  headLinkOptions: {
    preset: '2023',
  },
  preset: {
    ...minimal2023Preset,
    maskable: {
      ...minimal2023Preset.maskable,
      resizeOptions: { background: BACKGROUND },
    },
    apple: {
      ...minimal2023Preset.apple,
      resizeOptions: { background: BACKGROUND },
    },
  },
  images: ['public/icon.svg'],
});
