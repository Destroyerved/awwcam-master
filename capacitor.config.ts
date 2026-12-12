import type { CapacitorConfig } from '@capacitor/cli';

// Android app shell. The web build in dist/ is bundled into the APK, so the app runs fully offline.
const config: CapacitorConfig = {
  appId: 'app.awwcam.camera',
  appName: 'Awwcam',
  webDir: 'dist',
  // Matches the app background so nothing flashes white while the WebView loads
  backgroundColor: '#0A0A0A',
  plugins: {
    SystemBars: {
      // index.html uses viewport-fit=cover, so the camera runs edge-to-edge and the UI pads itself
      // with env(safe-area-inset-*) exactly like it does on iPhone
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
      // Light status bar icons over the dark camera UI
      style: 'DARK',
    },
  },
};

export default config;
