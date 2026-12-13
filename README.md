# Awwcam

A retro camera for your phone. Pick an early-2000s CCD digicam or a roll of film, shoot, and get
the look straight away, with grain, halation, light leaks, date stamps and frames. All processing
happens on the device and photos stay there.

Awwcam is a web app. You can use it in a browser, **install it on iPhone as a PWA** (no App
Store or Apple developer account needed), or **install it on Android as an APK**.

## Features

- **12 cameras.** Six CCD digicams (Cool CCD, Direct Flash, Pocket Color, Low Light, Sunny
  Compact, Snap JPEG) and six original film stocks (Sunday 200, Party Flash, Milky Instant,
  Neon Night 800, Vivid Slide, Lost Roll). Film stocks add halation, matte fade, split toning,
  vignetting and light leaks, and each one switches to its own format: 3:2, 1:1 instant or
  16:9.
- **Filters and photo modes.** Mono looks (Classic, Soft Mono, Noir, Silver, High Contrast,
  1-bit dither, Faded, Deep Black), color tints and palettes, and modes such as CRT,
  Night Vision, Receipt Paper and Depth Map.
- **Darkroom adjustments.** Exposure, contrast, highlights, shadows and sharpness, rendered
  live in WebGL2.
- **A phone-camera screen.** Shutter, last photo and front/back switch along the bottom, a row
  of cameras to swipe through above them, and filters, photo modes, frames and adjustments
  behind one **Effects** button. Photos save the moment you take them.
- **Video.** Switch to VIDEO to record clips of up to 3 minutes, with the camera look, the
  photo format and the date stamp burned in. On Android they go to `Movies/Awwcam`.
- **Real-camera controls.** Zoom presets and pinch-to-zoom (the phone's own zoom where the
  browser allows it), a picker for each camera on the phone (ultra-wide, telephoto, front),
  tap to focus with a brightness slider, double-tap to flip, the LED as a flash or video
  light, self-timer, more than 20 aspect ratios, grids and a dated orange timestamp.
- **Settings.** Photo and video quality, sound on clips, grid, date stamp, saving to the phone's
  gallery, and an optional review screen after each shot.
- **Review and edit.** Turn on "Review each photo" to compare with the original, re-edit, add a
  frame or film texture, and export with or without the frame. Any photo can be re-edited from
  the gallery.
- **Local-first gallery.** Photos are kept in the browser's IndexedDB, with an on-screen meter
  for how much space they use. The app asks the browser for persistent storage so they are
  not cleared to free space.
- **Works offline.** After the first visit a service worker caches the whole app, and you get
  a prompt when an update is ready.
- **Remembers your setup.** Your last camera, filter, tint, palette and format come back the
  next time you open the app.

## Install

### iPhone and iPad (free, no signing)

1. Open the hosted app in **Safari**. The camera only works over HTTPS; see
   [Deploying the PWA](#deploying-the-pwa).
2. Tap **Share**, then **Add to Home Screen**. Awwcam shows a hint with these steps.
3. Open Awwcam from the Home Screen. It runs full screen and works offline.

To save a photo to the Photos app, open it in the gallery, tap **Save** and choose **Save
Image** in the share sheet. A finished video opens the same sheet.

iOS may ask again for camera access after the app has been closed for a while. That prompt
comes from iOS for Home Screen web apps and can't be turned off by the app.

Install it to the Home Screen instead of using it as a Safari tab. Safari can clear data for
websites you haven't visited in a while, which would delete the in-app gallery. Export the
photos you want to keep either way.

### Android

1. Download `Awwcam-<version>.apk` from the
   [latest release](https://github.com/harsheellhu/Awwcam/releases/latest).
2. Open it and allow your browser or file manager to install apps.
3. Open Awwcam and allow camera access once. Android remembers it; if you tap "Don't allow",
   the app offers a button to the app's permission settings.

Every photo is saved to `Pictures/Awwcam` and every video to `Movies/Awwcam`, so they appear in
Google Photos and every other gallery app, and they stay there if you uninstall Awwcam (you can
turn photo saving off in settings). A new APK installs over the old one
and keeps your in-app gallery, as long as both are signed with the same key (see
[Android signing](#android-signing)).

The APK is not on Google Play. Android checks a sideloaded APK when you install it, and Play
Protect may ask you to confirm.

### Desktop

Open the app in Chrome, Edge or Safari. Chromium browsers show an **Install** button on the
landing screen.

## Development

You need **Node.js 22.13 or newer**. The sync server uses the built-in `node:sqlite`.

```bash
npm ci
npm run dev          # http://localhost:5173
```

Browsers allow the camera on `localhost`. To test on a phone, use a tunnel with HTTPS (for
example `npx localtunnel --port 5173`), or deploy a preview. If you have no camera, choose
**Use demo sensor**, or open `/?sensor=demo`.

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with hot reload. Service workers are turned off in dev. |
| `npm test` | Unit and integration tests (Vitest, jsdom) |
| `npm run typecheck` | TypeScript project check (`tsc -b`) |
| `npm run build` | Type-checks and builds the production PWA into `dist/` |
| `npm run preview` | Serves `dist/` locally, with the real service worker |
| `npm run deploy:web` | Builds and deploys `dist/` to Netlify |
| `npm run android:apk` | Builds the web app, syncs Capacitor and assembles the release APK |
| `npm run android:sync` | Builds the web app and copies it into `android/` |
| `npm run android:open` | Opens the Android project in Android Studio |
| `npm run android:assets` | Regenerates the Android launcher icons and splash from `public/icon.svg` |
| `npm run server:dev` | Starts the optional sync server on port 3000 |
| `npm run server:test` | Server tests |

### Project layout

```
src/
  camera/, hooks/      camera stream, devices and permissions
  rendering/           WebGL2 renderer and shaders (digicam, film, filters)
  digicams/            CCD profiles and film stocks
  filters/, photoModes/, frames/, textures/
  capture/             still capture, encoding worker, metadata
  storage/             IndexedDB photo store, persistent-storage helpers
  services/api/        optional cloud sync (off unless configured)
  pwa/                 install hint, offline and update toasts
  native/              Android shell: back button, saving to the gallery
  components/          UI
server/                optional Express + SQLite sync server
android/               Capacitor Android project
scripts/               asset generation and build helpers
.github/workflows/     CI, Android APK and releases
```

## Deploying the PWA

The PWA is a static site. `netlify.toml` sets up SPA routing, makes sure the service worker and
manifest are never cached, caches hashed assets for a long time, and allows camera access.

**From your machine:**

```bash
npm run deploy:web
```

The first time, the Netlify CLI asks you to log in and pick or create a site. The free plan is
enough.

**Automatically from GitHub:** the CI deploys every push to `main` once the repository has two
secrets: `NETLIFY_AUTH_TOKEN` (Netlify → User settings → Applications → Personal access
tokens) and `NETLIFY_SITE_ID` (the Project ID, or Site ID, on the site's configuration page).
Until then, the deploy job is skipped and leaves a notice.

Any other static host with HTTPS also works: upload `dist/`, or the `awwcam-web-<version>.zip`
attached to each release. Configure it to serve `index.html` for unknown paths and not to cache
`sw.js`.

## Android builds

You need **JDK 21** and the **Android SDK** (Android Studio installs both). Set `ANDROID_HOME`
if Gradle cannot find the SDK.

```bash
npm run android:apk
# → android/app/build/outputs/apk/release/app-release.apk
```

The Android app is the same web build inside a Capacitor 8 shell. It adds a native camera
permission prompt, edge-to-edge system bars, a hardware back button that closes panels, and
saving to the gallery through a small built-in MediaStore plugin
(`android/app/src/main/java/app/awwcam/camera/GallerySaverPlugin.java`). The version name and
version code come from `package.json`: 1.2.3 becomes version code 10203.

### Android signing

Release APKs are signed with the first of these that is available:

1. The `AWWCAM_KEYSTORE_FILE`, `AWWCAM_KEYSTORE_PASSWORD`, `AWWCAM_KEY_ALIAS` and
   `AWWCAM_KEY_PASSWORD` environment variables
2. `android/keystore.properties`, which git ignores:
   ```properties
   storeFile=/absolute/path/to/awwcam-release.jks
   storePassword=…
   keyAlias=awwcam
   keyPassword=…
   ```
3. **The sideload key, `android/app/awwcam-sideload.keystore`.** It is committed on purpose,
   with its password in `build.gradle`, so that anyone can build an installable APK and every
   build can update the previous one.

> **The sideload key is public.** Anyone can sign an APK that Android will accept as an update
> to an install signed with it. That's fine for personal use and for sharing with friends. If
> you publish more widely or on a store, use a private key.

To use a private key in CI:

```bash
keytool -genkeypair -v -keystore awwcam-release.jks -alias awwcam \
  -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 awwcam-release.jks   # macOS: base64 -i awwcam-release.jks
```

Then add the repository secrets `ANDROID_KEYSTORE_BASE64` (the base64 output),
`ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`. Back the key up:
if you lose it, you can't ship updates to people who installed with it. Switching keys means
uninstalling first, which deletes the in-app gallery (photos already saved to
`Pictures/Awwcam` stay).

## Optional cloud sync

By default Awwcam is **local-only**: it uploads nothing, and the gallery says so. The
`server/` folder has an optional sync service (Express + SQLite, with local or S3 storage)
that backs up photos.

| Variable (build time) | Effect |
| --- | --- |
| `VITE_API_URL` | URL of the sync server. When set, captures are queued and uploaded. |
| `VITE_ENABLE_SYNC=false` | Forces sync off, even in dev or when `VITE_API_URL` is set. |

Sync is on in `npm run dev` (against `http://localhost:3000`) and off in production builds
unless `VITE_API_URL` is set. To run the server:

```bash
cp server/.env.example server/.env
npm --prefix server ci
npm run server:dev
```

## CI and releases

| Workflow | Runs on | What it does |
| --- | --- | --- |
| `ci.yml` | Pushes to `main`, pull requests | Type-checks, tests and builds the web app, tests the server, builds the APK (as a workflow artifact) and deploys to Netlify if it's configured |
| `android.yml` | Called by the other two, or run by hand | Builds and signs the release APK |
| `release.yml` | Tags `v*` | Checks that the tag matches `package.json`, runs the tests, and publishes a GitHub Release with the APK, a zipped web build and `SHA256SUMS.txt` |

To cut a release:

```bash
npm version 1.1.0 --no-git-tag-version   # bumps package.json and the APK version
git commit -am "Release 1.1.0"
git tag v1.1.0
git push origin main v1.1.0
```

If a release job fails, fix the problem, then run **Release** from the Actions tab with the
existing tag to publish it again.

## Privacy

- The camera feed and every photo are processed on your device.
- Nothing is uploaded unless you build the app with a sync server.
- There are no analytics or trackers. The only third-party request is for the Google Fonts
  stylesheet, which is cached for offline use.
