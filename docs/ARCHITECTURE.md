# Awwcam Ecosystem Architecture

Awwcam is a multiplatform creative photography ecosystem designed around one core invariant: **preserve the original image, render non-destructive creative looks consistently across hardware, and expose only the real capabilities each device supports.**

---

## 1. Platform Topology

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                              SHARED ECOSYSTEM PACKAGES                                 │
│  @awwcam/shared-types  │  @awwcam/film-profiles  │  @awwcam/design-tokens  │ @awwcam/api-client
│   (Zod + TS schemas)   │  (18 JSON profiles, 8   │  (Darkroom tokens ->    │ (JWT + refresh
│                        │   categories + LUT ref) │   CSS & DesignTokens.kt)│  rotation client)
└────────────┬───────────────────────────┬──────────────────────────┬────────────────────┘
             │                           │                          │
     ┌───────▼────────┐          ┌───────▼────────┐         ┌───────▼────────┐
     │ apps/          │          │ apps/web       │         │ apps/backend   │
     │ android-native │          │                │         │                │
     │                │          │  iPhone PWA    │         │ Express +      │
     │ Kotlin/Compose │          │  (Touch-first) │         │ node:sqlite +  │
     │ CameraX +      │◄────────►│                │◄───────►│ node:crypto +  │
     │ Camera2 HAL    │ REST/JSON│  Desktop PWA   │REST/JSON│ Sharp + Local/ │
     │ GLES3 + DNG    │ Bearer   │  (3-Pane       │ Bearer  │ S3 Storage     │
     │ Room + WorkMgr │ JWT      │   Studio)      │ JWT     │                │
     └────────────────┘          └────────────────┘         └────────────────┘
```

---

## 2. Shared Contracts & Single Source of Truth

### A. Shared Film Schema (`packages/film-profiles/`)
- All 18 profiles (6 preserved CCD digicams `ccd-01..06`, 6 preserved Awwcam stocks `film-07..12`, 6 new stocks `film-13..18` across 8 categories) live in `packages/film-profiles/data/profiles.json`.
- The 30 cameras and eight more looks live next to them in `data/cameras.json`, and both apps read it. `art/cameras.mjs` writes that file, and `art/render.mjs` draws the models of the cameras. They need the steps in `digital` (few real pixels, running colors, streaks, scan lines, flicker). On Android those are in `FilmEglRenderer.kt`, in the web app in `rendering/filmStage.ts`. `tests/film-parity.test.ts` checks that both get the same numbers.
- Validated by `film-profile.schema.json` (JSON Schema) and Zod (`packages/film-profiles/src/schema.ts`).
- `scripts/sync-shared-assets.mjs` syncs `profiles.json` to `apps/android-native/app/src/main/assets/film_profiles.json` so WebGL2/WebGPU and Android OpenGL ES 3.0 read identical color matrices, white balance, tone curves, halation, bloom, grain, vignette, and light leaks.
- `packages/image-reference-tests/` enforces deterministic cross-platform visual parity via synthetic chart tests.

### B. Shared Data & API Contracts (`packages/shared-types/` & `packages/api-client/`)
- Strongly typed contracts for Auth (`UserProfile`, `AuthTokens`), `DeviceRecord`, `PhotoMetadata`, `EditRecipe`, `ExifMetadata`, `AlbumRecord`, `UserSettings` (including per-device `CameraControlLayout`), `SyncDeltaRequest`/`SyncDeltaResponse`, `ResumableUpload*`, and `DeviceCapabilityReport`.

### C. Design Tokens (`packages/design-tokens/`)
- The palette (plum black `#0D070A`, hot pink `#FF2E7E`, blush `#FFD3E3`, butter `#FFE07A`), sizes and fonts, compiled to both CSS variables (`tokens.css`) and Jetpack Compose Kotlin objects (`DesignTokens.kt`).

---

## 3. Native Android Architecture (`apps/android-native/`)

- **Zero WebView**: 100% Kotlin + Jetpack Compose + Material 3.
- **Camera Stack**: CameraX (`Preview`, `ImageCapture`, `ImageAnalysis`, `VideoCapture`) bridged via `Camera2CameraControl` & `Camera2Interop` to real `CameraCharacteristics` & `CaptureRequest` keys.
- **Device Capability Intelligence**: `CameraCapabilityInspector` probes hardware level (`LEGACY`, `LIMITED`, `FULL`, `LEVEL_3`), physical lenses, ISO/shutter/EV ranges, AF modes, focal lengths, RAW (`RAW_SENSOR`) and HEIF support. Controls not supported by hardware are marked `Unavailable(reason)` — never faked.
- **Expert RAW Configurable Panel**: `ControlLayoutRepository` + `ProControlResolver` allow users to toggle, reorder, pin quick-access controls, and save presets (`Beginner`, `Street`, `Portrait`, `Night`, `Professional`, `Custom`) per device.
- **Computational Photography & GLES3 Pipeline**:
  1. Capture request (`JPEG`, `HEIF`, `RAW/DNG`, `RAW+JPEG`, `Burst`, `HDR Bracket`, `Night`)
  2. Multi-frame alignment & MFNR / Mertens HDR exposure fusion (`MultiFrameProcessor`)
  3. OpenGL ES 3.0 film shader (`FilmEglRenderer` + `FilmShaderProgram`)
  4. Date stamp & JPEG/HEIF encoding
  5. Original + processed + DNG + recipe saved locally (`Room`) + exported to `MediaStore` (`Pictures/Awwcam`)
  6. Background `WorkManager` upload (`PhotoSyncWorker`)
- **Contextual Permissions**: `PermissionStateMachine` + DataStore remembers explanation/denial state, never loops prompts on startup or after denial, and directs to system settings when revoked.

---

## 4. Web & PWA Architecture (`apps/web/`)

Adaptive experience powered by `usePlatformExperience` & `BrowserCapabilityInspector`:
1. **iPhone / Mobile PWA**:
   - Touch-first full-screen viewfinder with safe-area padding (`viewport-fit=cover`).
   - Exposes only supported `MediaTrackCapabilities` (e.g., zoom, EV compensation, torch when reported). Explicitly communicates Safari constraints rather than simulating native controls.
   - Photo library import (`<input type="file">`) & native iOS Share Sheet / Save Image export.
2. **Desktop & Laptop Photography Studio**:
   - Dedicated 3-pane studio layout at `>= 1024px`:
     - Left: Webcam capture + camera selector + drag-and-drop import + filmstrip multi-select + albums.
     - Center: Precision WebGL2 / progressive WebGPU canvas with before/after split wipe, crop/aspect ratio framing, zebra highlight clipping.
     - Right: Real-time RGB + Luminance histogram, 8-category Film Simulation Studio, exposure/color sliders, batch editor, EXIF viewer/metadata editor, export dialog, and keyboard shortcuts.
3. **Offline Storage**: IndexedDB (`awwcam` v3) stores `rawBlob`, processed `blob`, `thumbnailBlob`, `editRecipes`, `albums`, `customProfiles`, `exifMetadata`, `syncQueue`, and `permissionState`.

---

## 5. Platform-Neutral Sync Backend (`apps/backend/`)

- **Database**: Embedded SQLite via Node 22 `node:sqlite` (`WAL` mode + `foreign_keys = ON`) with `users`, `devices`, `refresh_tokens`, `photos`, `albums`, `album_photos`, `custom_film_profiles`, `user_settings`, `resumable_uploads`, `audit_logs`.
- **Auth & Token Security**:
  - `scrypt` password hashing (per-user 16B salt, constant-time compare).
  - HS256 JWT access tokens (15m) + opaque 256-bit refresh tokens stored as SHA-256 hashes with **single-use rotation and family revocation on reuse**.
  - Strict `user_id` ownership check on every endpoint.
- **Sync & Storage**:
  - Idempotent photo upload (`uploadId`) + chunked resumable upload (`SHA-256` verified).
  - Optimistic concurrency (`baseVersion` -> `409 CONFLICT` with server copy).
  - Cursor-based delta sync (`POST /api/sync/delta`) & storage provider abstraction (`LocalStorageProvider` / `S3StorageProvider`).
