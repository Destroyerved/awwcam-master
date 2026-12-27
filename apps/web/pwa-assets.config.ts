import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Generates favicon, PWA, maskable and Apple touch icons from public/icon.svg at build time.
// The logo already keeps its distance from the edge, so it needs no more padding. Behind its round
// corners goes the pink from the middle of the logo, for phones that cut icons to another shape.
const BACKGROUND = '#FA3A85';

export default defineConfig({
  headLinkOptions: {
    preset: '2023',
  },
  preset: {
    ...minimal2023Preset,
    transparent: { ...minimal2023Preset.transparent, padding: 0 },
    maskable: {
      ...minimal2023Preset.maskable,
      padding: 0,
      resizeOptions: { background: BACKGROUND },
    },
    apple: {
      ...minimal2023Preset.apple,
      padding: 0,
      resizeOptions: { background: BACKGROUND },
    },
  },
  images: ['public/icon.svg'],
});
