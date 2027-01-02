# iPhone & iPad Safari / PWA (`apps/web` — iOS Experience)

On iPhone and iPad, Awwcam runs in Safari / WebKit as a **touch-first, local-first camera and darkroom PWA** (`ios-pwa` platform mode in `apps/web/src/hooks/usePlatformExperience.ts` and `apps/web/src/pwa/platform.ts`). No Apple Developer certificate, Xcode build, or App Store review is required.

---

## 1. Platform Detection & Add-to-Home-Screen Architecture

- **Detection (`apps/web/src/pwa/platform.ts`)**:
  - `isIosDevice()` detects iPhone, iPod, and iPadOS (`MacIntel` with `maxTouchPoints > 1`).
  - `isIosSafari()` identifies WebKit engines on iOS/iPadOS (including standalone Home Screen PWAs where `"Safari"` may be omitted from the user agent).
  - `resolvePlatformExperience()` routes all iOS/iPadOS devices to `'ios-pwa'` (never the 3-pane desktop studio layout).
- **Install Hint (`apps/web/src/pwa/InstallHint.tsx`)**:
  - Because iOS Safari does not expose `beforeinstallprompt`, `InstallHint` displays explicit **Share → Add to Home Screen** instructions on the camera, after the swipe hint, when not already running in `standalone` display mode.
  - Once added to the Home Screen (`display: 'standalone'`, `navigator.standalone === true`), Awwcam opens full screen (`100dvh` with `viewport-fit=cover` safe-area padding) without Safari browser chrome.

---

## 2. Explicit Browser & Safari Web API Limitations

Awwcam follows a strict **never fake unsupported hardware controls** rule (`apps/web/src/capabilities/browserCapabilities.ts` and `HardwareCameraControls.tsx`):

| Capability | iOS Safari / WebKit Reality | Awwcam Behavior |
| --- | --- | --- |
| **Manual ISO & Shutter Speed** | Not exposed by `MediaStreamTrack.getCapabilities()` in iOS WebKit | Hidden from `HardwareCameraControls`; auto-exposure runs natively in iOS camera HAL |
| **Manual Focus Distance** | `focusMode: ['manual']` / `focusDistance` not exposed | Hidden; tap-to-focus triggers `pointsOfInterest` only when `supportedConstraints.pointsOfInterest` is true, plus visual reticle feedback |
| **Kelvin White Balance** | `colorTemperature` constraint unsupported | Hidden; color temperature/tint grading handled non-destructively in WebGL2 |
| **Camera2 / Sensor RAW DNG** | Browsers capture video frames / ImageCapture frames (`sRGB`), never raw Bayer DNG | `supportsRawDng: false`; importing `.DNG`/`.CR2`/`.NEF`/`.ARW` shows clear conversion guidance (`photoImporter.ts`) |
| **Hardware EV / Zoom / Torch** | Exposed only if Safari returns valid ranges on the active `MediaStreamTrack` | `HardwareCameraControls` renders only the sliders/toggles actually reported by `track.getCapabilities()` |
| **Rendering Engine** | Safari supports WebGL2 (`WebGL2Renderer`) and WebGPU on modern iOS/macOS Safari | Automatically selects WebGL2 (or progressive WebGPU / Canvas2D fallback) |

---

## 3. Touch-First Camera Controls & Gestures

`CameraViewport.tsx` and the camera shell provide one-handed mobile ergonomics:

- **Horizontal Swipe**: Swipes left/right across the viewfinder (`|dx| > 52px`, `< 650ms`) cycle through the 26 looks and your own ones, or through the 30 cameras while you use one. The name shows on the picture.
- **Pinch-to-Zoom**: Two-finger pinch adjusts `track.applyConstraints({ zoom })` when `caps.zoom.supported` is true, showing real-time zoom feedback (`1.0×`).
- **Tap Viewfinder**: Places an animated amber focus reticle at the tap coordinate and applies `pointsOfInterest` when supported by the track.
- **Idle-Fade Clean View (`App.tsx`)**: After `3.5s` of inactivity (when no sidebar/review/gallery modal is open), HUD controls gently fade out to leave an unobstructed live film viewfinder.
- **Responsive Safe Areas**: Bottom dock, top bar, and install banner respect `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)`.

---

## 4. Photo Library Import & Export

### Importing Photos (`apps/web/src/utils/photoImporter.ts`)
- Accessible from the **Permission Gate** (**Choose a photo instead**) even if camera permission is denied, as well as the Gallery and Studio.
- Supports JPEG, PNG, WebP, and browser-decodable HEIF/HEIC/AVIF files from the iOS Photos picker.
- Parses JPEG EXIF headers (`exifParser.ts`) and saves both the original blob (`rawBlob`) and metadata into IndexedDB v3.
- Rejects raw sensor files (`.DNG`, `.CR2`, `.NEF`, `.ARW`, `.RAF`) with honest conversion instructions.

### Exporting to iOS Photos (`apps/web/src/utils/fileSaver.ts`)
`savePhotoToDevice()` uses a 3-tier export strategy optimized for iOS:
1. **Tier 1 — Web Share API (`navigator.share({ files })`)**: Opens the native iOS Share Sheet so users tap **Save Image** directly into Apple Photos at full capture resolution (never thumbnails).
2. **Tier 2 — Anchor Download (`<a download>`)**: Standard file download fallback when file sharing is unavailable.
3. **Tier 3 — Open in New Tab**: Opens the Blob URL in a new tab for manual long-press **Save to Photos**.

---

## 5. Offline Caching & IndexedDB Persistence

- **Service Worker (`apps/web/vite.config.ts`)**:
  - Uses `vite-plugin-pwa` with `registerType: 'prompt'` so updates never interrupt an active camera session; `UpdateToast.tsx` prompts the user to reload when ready.
  - Precaches app shell assets (`js, css, html, svg, png, ico, webp, woff2`) with `navigateFallback: 'index.html'`.
  - The fonts are part of the app. Nothing is loaded from other websites.
- **IndexedDB v3 (`apps/web/src/storage/db.ts`)**:
  - Stores `photos` (with `rawBlob`, `blob`, `thumbnailBlob`, `editRecipe`, `exifMetadata`, `filmProfileId`), `syncQueue`, `preferences`, `albums`, `customProfiles`, and `editRecipes`.
  - Requests persistent storage (`navigator.storage.persist()`) and surfaces capacity warnings via `storage/persistence.ts`.
  - **Important iOS Safari Caveat**: Safari may evict website data for tabs not opened in ~7 days unless installed to the Home Screen; Awwcam reminds iOS users to **Add to Home Screen** and export treasured photos to Apple Photos.
