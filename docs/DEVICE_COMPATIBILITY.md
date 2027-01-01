# Device & Platform Compatibility Matrix

Awwcam inspects hardware and browser APIs dynamically (`CameraCapabilityInspector.kt` on Android, `browserCapabilities.ts` on Web/Safari) and degrades gracefully rather than crashing or exposing fake controls.

---

## 1. Android Camera2 Hardware Abstraction Layer (HAL) Tiers

Mapped in `CameraCapabilityMapper.kt` (`HardwareLevel`) and surfaced via `ProControlResolver.kt`:

| HAL Tier (`INFO_SUPPORTED_HARDWARE_LEVEL`) | Typical Devices | Supported Pro Controls | Honest Fallbacks |
| --- | --- | --- | --- |
| **`LEVEL_3`** | Flagship Pixel, Galaxy S/Ultra, Pro flagships | Full manual ISO & shutter speed, manual focus distance, manual Kelvin WB + tint, `RAW_SENSOR` DNG (`DngCreator`), HEIF, logical multi-camera physical switching, HDR bracketing | None required for core pro features; per-lens checks still apply (e.g., fixed-focus ultra-wide disables `MF`) |
| **`FULL`** | Upper mid-range & older flagships | Per-frame manual ISO & shutter (`AE_MODE_OFF`), manual focus (`AF_MODE_OFF`), manual color correction (`AWB_MODE_OFF`), EV compensation, HDR/MFNR | `RAW_DNG` disabled unless `CAPABILITY_RAW` + `rawSizes` present |
| **`LIMITED`** | Budget/mid-range Android devices | Subset of manual controls (often EV compensation, focus presets, AWB presets, flash, zoom). Any missing `ISO`/`EXPOSURE_TIME`/`LENS_FOCUS_DISTANCE` capability automatically locks cleanly | Unsupported controls show `Unavailable` / `AUTO` lock badge in `ProControlsTray` (`ProControlResolver`) |
| **`LEGACY`** | Older entry-level devices (`API 26–29`) & some budget tablets | Backward-compatible Camera1-wrapped HAL. `supportsManualExposure`, `supportsManualFocus`, and `supportsKelvinWhiteBalance` forced `false` | `ISO`, `SHUTTER_SPEED`, `MF`, `WB_KELVIN` stay honestly locked in `AUTO`; software film shaders, EV bias (if exposed), tap-to-focus, and MFNR remain active |
| **`EXTERNAL`** | Android ChromeOS / USB UVC cameras | Basic `Preview`, `ImageCapture`, and software film rendering | Manual sensor keys disabled unless explicitly reported |

---

## 2. Physical Multi-Lens Mapping & Optical Zoom Stops

Implemented in `CameraCapabilityInspector.kt` + `CameraCapabilityMapper.kt`:

- On Android 9+ (`API 28+`), when a logical camera advertises `REQUEST_AVAILABLE_CAPABILITIES_LOGICAL_MULTI_CAMERA` (capability `11`), Awwcam inspects `chars.physicalCameraIds` and computes 35mm-equivalent focal length:
  $$\text{eq}_{35\text{mm}} = f_{\text{mm}} \times \frac{36.0}{\text{sensorPhysicalWidth}_{\text{mm}}}$$
- **Lens Classification (`classifyLensType`)**:
  - `ULTRA_WIDE`: equivalent `< 20.5mm` (or raw `<= 2.6mm` fallback)
  - `WIDE`: `20.5mm..42.0mm`
  - `TELEPHOTO`: `> 42.0mm` (or raw `>= 7.5mm` fallback)
  - `MACRO`: `minFocusDistanceDiopters >= 10.5` (`<= 10 cm`) with `AF_MODE_MACRO` or focal `< 3.5mm`
- **Optical Zoom Stops (`computeOpticalZoomStops`)**:
  - Computes real hardware optical ratios relative to the primary `WIDE` lens (excluding dedicated macro lenses), clamped to `CONTROL_ZOOM_RATIO_RANGE`.
  - HUD distinguishes **OPT** (within `0.08x` of a physical stop) vs **DIG** (digital zoom interpolation) in `CameraScreen.kt`.
- **Important Caveat**: Some OEMs restrict third-party apps from directly binding individual physical sub-camera IDs via CameraX `CameraFilter`; `buildCameraSelector()` matches `logicalCameraId` and relies on Camera2 zoom-ratio lens handover when physical streams are private. Physical device testing per OEM is required.

---

## 3. Web & Safari iOS / iPadOS Constraints

| Browser / OS | Camera Capture | Graphics Pipeline | Track Hardware Controls | Storage & Persistence |
| --- | --- | --- | --- | --- |
| **iOS / iPadOS Safari (17–19, Standalone PWA)** | `getUserMedia` (`facingMode: user \| environment`), no `ImageCapture` raw controls | **WebGL2** (primary); **WebGPU** on modern Safari; **Canvas2D** fallback | **No** manual ISO, shutter, focus distance, Kelvin WB, or RAW DNG. Tap-to-focus/EV/Zoom/Torch shown *only* if `track.getCapabilities()` exposes them | IndexedDB v3 (`navigator.storage.persist()`); **Add to Home Screen** strongly recommended to prevent Safari 7-day tab eviction |
| **Desktop Chrome / Edge** | Full webcam/UVC device selector (`enumerateDevices`, `switchDevice`), `ImageCapture` where supported | **WebGL2** (Studio Stage + Live Viewfinder) + progressive **WebGPU** adapter probe | Exposes EV, Zoom, Torch, Focus/WB modes dynamically if UVC/webcam driver reports them | IndexedDB v3 + `<a download>` export (`JPEG`, `PNG`, `WEBP` up to native / 4K) |
| **Desktop Firefox / Safari macOS** | `getUserMedia` + device switching (`permissions.query({ name: 'camera' })` safely wrapped in try/catch) | **WebGL2** + Canvas2D fallback | Capability-gated via `inspectTrackCapabilities` | IndexedDB v3 + `<a download>` / Web Share |

---

## 4. Low-End Device & Headless Fallbacks

- **Android CPU Reference Fallback (`FilmEglRenderer.kt`)**: If an image exceeds `GL_MAX_TEXTURE_SIZE` or an emulator lacks an EGL ES 3.0 Pbuffer config, `FilmEglRenderer.renderBitmap()` falls back seamlessly to `renderCpuReference()` matching `referenceProcessor.ts`.
- **Android Half-Resolution Live Preview (`LiveFilmPreviewView.kt`)**: Runs Pass 1 and Pass 2 blur on half-resolution intermediate FBOs (`viewWidth/2` clamped to `360..1080`) for smooth 60fps viewfinder performance on mid-range GPUs while rendering full sensor resolution on capture.
- **Web Canvas2D Fallback (`Canvas2DFallback.ts`)**: Automatically engages if WebGL2 context creation fails or is lost.
- **Web demo camera (`demoCamera.ts`)**: Provides two computer-made scenes (**Try the demo** or `/?demo=1`) when no physical camera exists or permission is blocked.

---

## 5. Physical Device Verification Checklist (Pre-Distribution QA)

Because automated tests run on headless Node/JVM/jsdom environments, the following behaviors are **Compile / Unit-Test Verified** and require hands-on physical hardware sign-off before public release:

### Automated Android Device Tests

`CameraScreenDeviceTest` and `FullSizeMergeDeviceTest` drive the real camera screen on a connected phone or an emulator: pinch zoom, sideways photos and videos, RAW, the film look in video, lens fallback, and full-size Night/HDR merges. `EveryButtonDeviceTest` presses every button on every screen and lists those that do nothing. `SamplePicturesDeviceTest` develops one scene with every look and camera. Tests a device cannot run are skipped. They are not part of CI.

```bash
cd apps/android-native
./gradlew :app:connectedDebugAndroidTest -PfastDeviceTests
```

An emulator needs `-camera-back virtualscene -camera-front emulated`, and `-gpu host` to finish in a reasonable time. It has no flash or real optics, so the checklist below still needs a phone.

### Native Android Physical Devices (Target: Pixel `LEVEL_3`, Samsung Galaxy Multi-Cam, Mid-Range `LIMITED`/`LEGACY`)
- [ ] Install signed `app-release.apk` (`adb install`) and verify cold start lands on live GLES3 viewfinder `< 1.5s` without forced login.
- [ ] Verify all film profiles and cameras render live at smooth frame rate without green/black frame artifacts or OES orientation inversion in portrait, landscape-left, landscape-right, and 180°.
- [ ] Verify physical multi-lens switching (`0.5x` Ultra-Wide, `1x` Wide, `2x/3x/5x` Telephoto) and confirm `OPT` vs `DIG` badge accuracy.
- [ ] Test manual `ISO`, `Shutter Speed`, `Manual Focus` (+ Focus Peaking cyan overlay), and `Kelvin WB` on `FULL`/`LEVEL_3` device; verify unsupported controls show `AUTO`/lock on `LEGACY`/`LIMITED` device.
- [ ] Capture `RAW + JPEG` on a `CAPABILITY_RAW` device and verify the generated `.dng` opens cleanly in Adobe Lightroom / Snapseed with valid `DngCreator` metadata and orientation.
- [ ] Capture 3-bracket `HDR` and `NIGHT` 4-frame burst scenes; verify alignment sharpness, absence of ghosting, and highlight/shadow balance.
- [ ] Record MP4 video both with `RECORD_AUDIO` granted and with `RECORD_AUDIO` denied (silent fallback), confirming output in `Movies/Awwcam`, that the clip has the selected film look, and that a clip recorded sideways plays sideways.
- [ ] Test flash `Auto` and `On` in the dark, and tap-to-focus on near and far subjects with both cameras.
- [ ] Revoke Camera permission in Android System Settings while app is backgrounded, return to app, and confirm `REVOKED_BY_OS` guidance appears with zero auto-prompt loop.
- [ ] Verify exported JPEGs appear in `Pictures/Awwcam` (Google Photos) and remain intact after app uninstall.

### iPhone / iPad Physical Devices (iOS 17 / 18 / 19 Safari & Home-Screen PWA)
- [ ] Open HTTPS deployment in Safari, verify `InstallHint` displays **Share → Add to Home Screen** steps, install to Home Screen, and confirm standalone fullscreen launch.
- [ ] Verify live WebGL2 viewfinder, front/rear camera toggle, horizontal profile swipe, and `Save` → iOS Share Sheet → **Save Image** to Apple Photos at full resolution.
- [ ] Verify zero fake manual ISO/shutter/RAW controls appear on iOS Safari.
- [ ] Test offline capture/gallery browsing in Airplane Mode after initial load.
- [ ] Verify camera permission denial recovery (`Import Photo Library` and the demo work cleanly).

### Desktop Studio Browsers (Chrome, Edge, Safari, Firefox)
- [ ] Verify 3-pane Studio activates on `>= 1024px` viewports and switches cleanly via `C` / `E` / `G` shortcuts.
- [ ] Tether physical USB/built-in webcam, switch between multiple cameras, capture with `Space`, edit live sliders + RGB histogram + Zebra overlay, batch-apply a recipe across 5+ photos, edit EXIF tags, and export `JPEG`/`PNG`/`WEBP` with `GPS PRIVACY STRIP` toggled ON.
