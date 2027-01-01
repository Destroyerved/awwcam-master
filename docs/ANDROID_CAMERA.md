# Native Android Camera (`apps/android-native`)

The native Android client (`app.awwcam.nativecamera`) is a standalone **Kotlin + Jetpack Compose + CameraX + Camera2 Interop + OpenGL ES 3.0** camera application targeting Android 8.0 (`minSdk = 26`) through Android 15 (`compileSdk = 35`, `targetSdk = 35`).

---

## 1. Architecture Overview

| Layer | Implementation | Key Modules |
| --- | --- | --- |
| **App Startup & DI** | Camera-first startup (`startDestination = "camera"`), `SplashScreen`, manual AppContainer | `AwwcamApplication.kt`, `MainActivity.kt`, `MainViewModel.kt` |
| **Camera Session & HAL** | CameraX `ProcessCameraProvider` (`Preview`, `ImageCapture`, `ImageAnalysis`, `VideoCapture`) + `Camera2Interop` | `CameraSessionController.kt`, `CameraCapabilityInspector.kt`, `CameraCapabilityMapper.kt` |
| **Live GPU Viewfinder** | `GLSurfaceView` (`GLES30` + `GL_OES_EGL_image_external_essl3`) rendering 3-pass film shader live | `LiveFilmPreviewView.kt`, `FilmOesRenderer.kt`, `FilmShaderProgram.kt`, `ViewfinderGeometry.kt` |
| **Film Look in Video** | CameraX `CameraEffect` that grades every recorded frame on the GPU before it reaches the encoder | `FilmVideoEffect.kt`, `FilmOesRenderer.kt` |
| **Still Capture & Computational Imaging** | MFNR burst alignment, Mertens HDR fusion, H/S recovery, Camera2 `RAW_SENSOR` + `DngCreator` | `CapturePipeline.kt`, `MultiFrameProcessor.kt`, `DngCaptureSupport.kt`, `FilmEglRenderer.kt` |
| **Cameras and Prints** | 30 cameras and eight extra looks from `cameras.json`, real pixel counts, prints and the date stamp | `FilmProfileModels.kt`, `FilmDetail.kt`, `PrintFrame.kt`, `DateStamp.kt`, `CameraPickerSheet.kt` |
| **Configurable Pro Controls** | 31 controls across 8 categories, 5 built-in presets + custom presets, hardware capability gating | `ControlLayoutModels.kt`, `ProControlResolver.kt`, `ControlLayoutRepository.kt`, `CameraOptionsSheet.kt`, `ControlLayoutEditorScreen.kt` |
| **Local Persistence & Gallery** | Room (`AwwcamDatabase` v1), DataStore Preferences, `MediaStoreRepository` (`Pictures/Awwcam`, `Movies/Awwcam`), `FileProvider` | `AwwcamDatabase.kt`, `AwwcamEntities.kt`, `MediaStoreRepository.kt`, `GalleryScreen.kt`, `PhotoScreen.kt`, `PhotoEditor.kt` |
| **Optional Cloud Sync** | Android Keystore AES-256-GCM token encryption (`AuthTokenStore`), OkHttp single-flight JWT refresh, WorkManager queue | `AuthTokenStore.kt`, `AwwcamApiService.kt`, `PhotoSyncWorker.kt` |

---

## 2. Camera-First Startup & Navigation

1. `MainActivity` launches directly into the `"camera"` Compose destination via `NavHost(startDestination = "camera")` with edge-to-edge system bars.
2. There is **no forced login gate**, onboarding blocker, or unrequested permission cascade.
3. On foreground (`MainActivity.onResume()`), `MainViewModel.onAppForegrounded()` starts the `OrientationSensor` and refreshes OS permission states without re-prompting previously denied permissions.
4. Navigation destinations:
   - `camera`: Fullscreen GLES3 viewfinder, HUD, lens stops, Expert RAW tray, film carousel, shutter deck.
   - `control_layout`: Expert RAW control visibility, ordering, quick-pin, and preset manager (`ControlLayoutEditorScreen`).
   - `gallery`: Local-first photo grid, album filtering, sync status badges (`GalleryScreen`).
   - `photo/{photoId}`: Non-destructive film re-editor, Before/After wipe comparison, EXIF/storage inspector, MediaStore export, share sheet (`PhotoScreen`, `PhotoEditor`).
   - `settings`: Control layout shortcut, permissions dashboard, privacy/geotagging toggles, optional cloud sync sign-in, live Camera2 capability JSON inspector (`SettingsScreen`).

---

## 3. Viewfinder Gesture Map & Conflict Avoidance

`CameraScreen.kt` uses one tap detector and one combined drag/pinch detector (`ViewfinderGestures.kt`). Pinch, vertical drag and horizontal swipe are decided in the same place, because separate detectors consume each other's touches:

| Surface | Gesture | Action | Conflict Avoidance |
| --- | --- | --- | --- |
| **Viewfinder** | Single Tap | Focus & meter (`triggerTapToFocus(..., lockAe = false)`) + cyan reticle | `detectTapGestures` (`onTap`) |
| **Viewfinder** | Long Press | Lock AE/AF (`lockAe = true`) + amber reticle + haptic feedback | `detectTapGestures` (`onLongPress`) |
| **Viewfinder** | Double Tap | Flip front ↔ rear camera (`flipFrontBackCamera()`) | `detectTapGestures` (`onDoubleTap`) |
| **Viewfinder** | Pinch | Smooth optical/digital zoom clamped to `lens.zoomRatioRange` | A second finger always means pinch; the gesture can no longer change the look |
| **Viewfinder** | Vertical Drag (when focus reticle active) | Adjust EV compensation index step-by-step | One finger, mostly vertical, and `focusTapNorm != null` |
| **Viewfinder** | Horizontal Swipe | Next or previous look, or the next camera when one is in use | One finger, mostly horizontal; ignored while recording |
| **Shutter Button** | Tap | Single capture (or start/stop video in `VIDEO` mode), or cancel a running countdown | `detectTapGestures` (`onTap`) |
| **Shutter Button** | Long Press | Four separate photos in a row (still modes) or toggle recording (`VIDEO` mode) | `detectTapGestures` (`onLongPress`) |

### Picture Format on Screen

- The viewfinder always shows the whole picture in the shape it will be saved in, between the top bar and the capture controls (`ViewfinderGeometry.fit`). Tall formats such as 16:9 get side margins instead of running under the controls.
- The shape button in the top bar offers 4:3, 3:2, 1:1, 16:9 and IMAX 1.43 with one tap each. **More** opens a list with every format, each drawn in its own shape (`ShapeSheet.kt`). The button is off while a clip is recording.
- Photos and videos remember their own format. Videos are cut to it by the CameraX `ViewPort`, photos after capture.
- A film brings its own format until one is picked by hand. From then on the picked format stays when the film changes.
- A camera always brings its own format, and so does a camcorder for videos. Choosing a look instead of a camera gives back the format from before.

---

## 4. Cameras

A camera is a film profile with a `camera` block (year, kind, print, color of the date) and a `digital` block for what its sensor or tape did wrong. `packages/film-profiles/art/cameras.mjs` holds them in short form and writes `packages/film-profiles/data/cameras.json`; `scripts/sync-shared-assets.mjs` copies it into the app.

- **Real pixels.** `detail` is how many pixels the short side of the picture has while it is graded (`FilmDetail.gradeSize`). Noise, soft edges and JPEG blocks are as large as these pixels, in the viewfinder and in the photo. The photo is then saved with a short side of at least 1600 pixels, or as many as the phone took.
- **Steps in the shader.** Colored noise and JPEG blocks belong to pass 1. Running colors, streaks below lamps, scan lines and flicker belong to pass 3.
- **Prints.** `PrintFrame` adds the white paper after grading, and the viewfinder shows the same paper (`PrintOverlays.kt`).
- **Names.** Names and models of real cameras belong to their makers. Ours have their own, and `tests/cameras.test.ts` looks for the names of makers.

### New pictures after a change

```bash
node packages/film-profiles/art/cameras.mjs          # the recipes
node packages/film-profiles/art/render.mjs           # the models, needs Chrome, and npm ci in apps/showcase
node scripts/sync-shared-assets.mjs                  # into the app
```

`SamplePicturesDeviceTest` develops one scene with every look and camera, on a phone or an emulator, and leaves the results in `Android/data/app.awwcam.nativecamera.debug/files/samples`. Turned into WebP files, they are `pictures/looks` and `pictures/shots` in `packages/film-profiles`.

---

## 5. Expert RAW Configurable Control Architecture

Defined in `ControlLayoutModels.kt` and `ProControlResolver.kt`:

### Eight Control Categories (`ControlCategory`)
1. **EXPOSURE**: `ISO`, `SHUTTER_SPEED`, `EV_COMPENSATION`, `METERING_AE_LOCK`
2. **FOCUS**: `FOCUS_MODE`, `MANUAL_FOCUS_DISTANCE`, `FOCUS_PEAKING`
3. **WHITE_BALANCE**: `WB_PRESET`, `WB_KELVIN`, `WB_TINT`
4. **LENS_OPTICS**: `LENS_SWITCHER`, `ZOOM_SLIDER`, `FLASH_MODE`
5. **IMAGE_FORMAT**: `CAPTURE_FORMAT` (`JPEG` / `RAW+JPEG`), `ASPECT_RATIO`, `DATE_STAMP`
6. **IMAGE_PROCESSING**: `FILM_PROFILE`, `FILM_STRENGTH`, `SHARPENING`, `NOISE_REDUCTION`, `HIGHLIGHT_SHADOW_RECOVERY`, `HDR_BRACKETING`, `NIGHT_MULTI_FRAME`
7. **COMPOSITION**: `GRID_OVERLAY`, `HORIZON_LEVEL`, `LIVE_HISTOGRAM`, `ZEBRA_STRIPES`
8. **CAPTURE**: `SHUTTER_TIMER`, `BURST_CAPTURE`, `VIDEO_RECORDING`, `MIRROR_FRONT_CAMERA`

### Built-in Presets & Per-Device Sync
- **Presets (`ControlPresetId`)**: `Beginner` (hides advanced pro controls), `Street`, `Portrait`, `Night`, `Professional`, plus user-saved `Custom` presets.
- **Honest Capability Gating (`ProControlResolver`)**: Evaluates each control against the active `LensCapability`. Unsupported parameters (e.g., `ISO`/`SHUTTER_SPEED` on `LEGACY` HAL, `RAW` without `CAPABILITY_RAW`) render as `ControlAvailability.Unavailable` with a lock icon and `"AUTO"` fallback badge instead of non-functional sliders.
- **Persistence**: Saved per device key in `ControlLayoutRepository` (DataStore) and synced across user devices via `UserSettings.perDeviceControlLayouts` and `customControlPresets`.

---

## 6. Computational Photography Pipeline

Implemented across `CameraSessionController.kt`, `MultiFrameProcessor.kt`, `DngCaptureSupport.kt`, and `CapturePipeline.kt`:

1. **Multi-Frame Noise Reduction (`mergeNoiseReductionFrames`)**:
   - Used in 4-frame Night bursts and 4x/5x burst captures.
   - Scores candidate frames via center-weighted Laplacian variance to pick the sharpest anchor frame.
   - Estimates translational alignment offsets (`dx, dy ∈ [-6..6]`) using coarse-to-fine normalized SAD on luma.
   - Merges frames using Gaussian luma-similarity weights (`motionRejectionSigma`) to suppress sensor noise while rejecting moving ghosts.
2. **HDR Exposure Fusion (`fuseHdrBrackets`)**:
   - Captures `-2 EV`, `0 EV` and `+2 EV` when AE compensation is available. The step size differs per phone, so the index is worked out from `exposureCompensationStep`, and each frame waits until the exposure has settled.
   - Computes Mertens-style per-pixel weights from local Laplacian contrast, RGB standard-deviation saturation, and Gaussian well-exposedness centered at `0.5`, spatially smoothed with a 3×3 box filter to prevent halos.
3. **Highlight/Shadow Recovery & Night Chroma Denoise**:
   - `applyHighlightShadowRecovery()` applies smoothstep luma-ratio shadow lifting and highlight roll-off without color shifts.
   - `chromaDenoiseShadows()` smooths `(R-G, B-G)` chroma differentials in regions below `0.30` luma while keeping edge luminance crisp.
4. **Memory (`MergeMemoryBudget`)**:
   - Night and HDR merges need several full-size frames at once. If the free heap is too small, the frames are scaled down first, so the photo is smaller instead of the capture failing.
5. **Hardware RAW DNG (`DngCaptureSupport`)**:
   - When `RAW_DNG` or `RAW_PLUS_JPEG` is selected on a lens advertising `REQUEST_AVAILABLE_CAPABILITIES_RAW`, `CameraSessionController` temporarily unbinds CameraX, opens a Camera2 session targeting `ImageFormat.RAW_SENSOR` + `ImageFormat.JPEG`, writes a hardware-backed Adobe DNG via Android `DngCreator` (with `CameraCharacteristics` + `TotalCaptureResult`), and rebinds CameraX. It lets exposure and focus settle first and uses the same manual ISO, shutter, focus and white balance as a normal photo.

### Lens fallback

Some phones list a separate lens but refuse to stream from it on its own, and CameraX reports that only after binding. `CameraSessionController` waits for the first frame of such a lens. If it gets a stream error instead, it opens the phone's combined camera and zooms to the field of view of the requested lens.

### Orientation

The screen is locked to portrait. `OrientationSensor` follows how the phone is held and `CameraSessionController.setDeviceRotation()` passes that on, so photos, RAW files and videos taken sideways are saved the right way round. A clip keeps the orientation it started with.

---

## 7. OpenGL ES 3.0 Shared Film Shaders

`FilmShaderProgram.kt`, `LiveFilmPreviewView.kt`, and `FilmEglRenderer.kt` load `app/src/main/assets/film_profiles.json` (synced from `packages/film-profiles/data/profiles.json`) and execute the exact 3-pass GLSL ES 3.00 pipeline matching WebGL2/WebGPU and `@awwcam/image-reference-tests`:

- **Pass 1 (MRT — Graded + Masks)**:
  - Barrel lens distortion, grid-quantized retro JPEG blocks, radial chromatic aberration, recipe EV/temp/tint adjustments, white balance multiplier, row-major 3×3 `colorMatrix`, saturation, flash radial profile, 7-parameter tone curve + contrast, highlight/shadow clip, 4-tap unsharp mask, sensor noise, clumped film grain, and optical corner falloff.
  - Outputs `outGraded` (`COLOR_ATTACHMENT0`) and `outMasks` (`COLOR_ATTACHMENT1`: halation mask in `R`, bloom mask in `G`, original luminance in `B`).
- **Pass 2 (Separable Gaussian Blur)**:
  - Horizontal and vertical separable blur passes on `outMasks` when `halation.strength` or `bloom.strength` is active.
- **Pass 3 (Composite + Live HUD)**:
  - Adds halation and bloom glow, shadow/highlight split tint, matte fade, screen-blended corner light leak, film vignette, monochrome collapse, fine editor contrast/saturation, and `mix(orig, col, uStrength)`.
  - In live preview (`LiveFilmPreviewView`), optionally overlays cyan Focus Peaking edges (`#00F0FF`) and diagonal amber Zebra clipping stripes (`luma >= 0.95`).
  - Offscreen `FilmEglRenderer` renders full-resolution exports via EGL14 Pbuffer and falls back deterministically to `renderCpuReference()` if EGL texture size limits are exceeded.
