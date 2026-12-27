# Awwcam Repository Audit

**Audit Date:** 2026-12-13  
**Audited Revision:** `d2f7793` (`Release 1.0.0` + Dependabot limit)  
**Scope:** Complete inspection of frontend (`src/`), rendering/shader pipeline (`src/rendering/`, `src/photoModes/`, `src/digicams/`), storage (`src/storage/`), API sync (`src/services/api/`, `server/`), PWA configuration (`vite.config.ts`, `netlify.toml`), Capacitor Android shell (`android/`), CI/CD (`.github/workflows/`), and build/dev scripts.

---

## 1. Executive Summary

Awwcam v1.0.0 is a well-crafted creative retro camera web application with genuine strengths in its **WebGL2 shader pipeline**, **6 CCD digicam profiles + 6 original film stocks**, **local-first IndexedDB storage (with `rawBlob` retention)**, and **hardened server-side upload image validation**.

However, transforming Awwcam into a multiplatform photography ecosystem reveals **critical architectural, security, and platform-capability gaps**:

1. **Android is currently a Capacitor WebView wrapper (`android/`)**, not a native camera app. It cannot access Android Camera2 HAL, physical lenses (ultra-wide/telephoto), RAW/DNG (`RAW_SENSOR`), manual ISO/shutter/focus, multi-frame computational photography, or native background WorkManager sync. Furthermore, `getUserMedia()` inside Android WebView requires awkward resume-retry workarounds (`NATIVE_RESUME_EVENT` in commit `920f33b`).
2. **Critical Authentication & Signing Weaknesses**:
   - The backend (`server/src/middleware/auth.ts`) accepts any client-supplied UUIDv4 in `X-Client-ID` as authentication — no user accounts, password hashing, JWTs, refresh token rotation, or device management exist. Anyone knowing or guessing a UUID owns that client's photos.
   - `android/app/awwcam-sideload.keystore` is **committed into git** with cleartext passwords in `android/app/build.gradle`.
3. **Desktop PWA is a Stretched Mobile Viewfinder**: No dedicated 3-pane photography studio, drag-and-drop photo import, live histogram, batch editing, EXIF viewer/editor, or studio export dialog.
4. **No Capability Intelligence Layer**: Browser constraints (`getCapabilities()`), WebGPU availability, and Safari-specific Web API restrictions are not probed or surfaced cleanly.
5. **Missing Code Quality Gates**: Commit `3472717` replaced the broken `lint` script with `typecheck`, leaving zero ESLint coverage.

---

## 2. Existing Features Inventory

### Frontend (`src/`)
- **12 Camera Profiles** (`src/digicams/`):
  - 6 CCD Digicams (`ccd-01` Cool CCD, `ccd-02` Direct Flash, `ccd-03` Pocket Color, `ccd-04` Low Light, `ccd-05` Sunny Compact, `ccd-06` Snap JPEG).
  - 6 Original Film Stocks (`film-07` Sunday 200, `film-08` Party Flash, `film-09` Milky Instant, `film-10` Neon Night 800, `film-11` Vivid Slide, `film-12` Lost Roll) with fade, halation, light leaks, plastic-lens vignette, and shadow/highlight tint.
- **WebGL2 Real-Time Pipeline** (`src/rendering/WebGL2Renderer.ts`, `src/rendering/shaders/base.frag.ts`, `Canvas2DFallback.ts`):
  - Single-pass GPU shader handling lens barrel distortion, chromatic aberration, WB, 3×3 color matrix, saturation, direct flash falloff, contrast, unsharp mask, sensor noise, Bayer 4×4/8×8 dithering, 3-way color balance, duotone/monochrome color treatments, and film halation/light leaks/vignette in frame space.
- **7 Photo Modes** (`src/photoModes/`): `none`, `crt`, `1-bit`, `night-vision`, `receipt`, `depth-map`, `blob-tracking`, `datamosh`.
- **Darkroom Adjustments & Frames** (`src/filters/`, `src/frames/`, `src/textures/`): 9 mono filters, tints/palettes, 20+ aspect ratios (`4:3`, `3:2`, `1:1`, `16:9`, IMAX, Scope `2.39:1`), 12 frames including `35mm`, `120`, `instant_print`, `digicam_date`, framing guides, and grain compositor.
- **Capture & Storage** (`src/capture/`, `src/storage/`):
  - Off-main-thread JPEG encoding via `encodeWorker.ts` (`OffscreenCanvas` + `ImageBitmap`).
  - `IndexedDB` v2 (`awwcam` DB: `photos`, `syncQueue`, `preferences`) preserving `rawBlob` alongside processed `blob` and `thumbnailBlob`.
  - Virtual demo camera stream (`createVirtualCameraStream`) for webcam-less testing (`/?sensor=demo`).
- **PWA** (`vite.config.ts`, `src/pwa/`): `vite-plugin-pwa` with `registerType: 'prompt'`, Workbox offline caching, iOS Add-to-Home-Screen hint, update toast.

### Backend (`server/`)
- **Runtime**: Express + built-in Node 22 `node:sqlite` (`DatabaseSync`) + `sharp` + `multer` + `zod`.
- **Strong existing security primitives**:
  - Magic byte checking (`JPEG`/`PNG`/`WebP`) + `sharp` `limitInputPixels` decompression bomb defense + animated image rejection (`server/src/utils/imageValidator.ts`).
  - Atomic SQLite `BEGIN IMMEDIATE` quota enforcement (`server/src/repositories/photo.repository.ts`).
  - `UploadId` idempotency unique index, sliding-window rate limiters, security headers, strict production CORS, orphan cleanup/reconciliation scripts, Local & S3 storage providers.

### Android (`android/`, `capacitor.config.ts`)
- **Capacitor 8 WebView shell** bundling `dist/` with `GallerySaverPlugin.java` (MediaStore `Pictures/Awwcam` write on API 29+, `WRITE_EXTERNAL_STORAGE` fallback on API 24–28).

### CI/CD (`.github/workflows/`)
- `ci.yml`, `android.yml`, `release.yml`, `dependabot.yml` (referencing `@v7`/`@v8` action tags and building the Capacitor APK).

---

## 3. Features Worth Preserving

| Component | Preservation Decision | Rationale |
| --- | --- | --- |
| 6 CCD + 6 Film Stock definitions | **Preserve & Standardize** | Preserve exact IDs (`ccd-01..06`, `film-07..12`), color matrices, WB, and analog character while generalizing into shared JSON schema (`packages/film-profiles`). |
| `base.frag.ts` + Photo Modes | **Preserve & Extend** | High-value real-time GLSL shaders; add bloom and tone curve uniforms cleanly plus WebGPU progressive path. |
| `rawBlob` non-destructive capture + `encodeWorker.ts` | **Preserve** | Solid non-destructive model and off-thread encoding; build edit recipes and batch reprocessing on top. |
| `IndexedDB` persistence + persistent storage request | **Preserve & Upgrade (v3)** | Upgrade schema to add albums, edit recipes, custom profiles, EXIF metadata, and permission state without breaking v2 migrations. |
| `GallerySaverPlugin.java` MediaStore logic | **Migrate to Native Kotlin** | Clean API 29+ scoped MediaStore `IS_PENDING` transaction logic worth porting directly into native Android `MediaStoreRepository`. |
| `server/src/utils/imageValidator.ts` & `quota.service.ts` | **Preserve & Wire** | Excellent decompression-bomb and magic-byte defense; integrate `sanitizeImageBuffer` and upgrade auth around it. |
| `createVirtualCameraStream` demo sensor | **Preserve** | Essential for headless/desktop testing without physical camera hardware. |

---

## 4. Broken, Incomplete, or Missing Features

1. **Android Native Camera & Pro Controls**: Completely absent. Capacitor WebView restricts camera access to basic `getUserMedia()`, has zero Camera2 characteristics inspection, zero RAW/DNG support, zero physical lens selection, zero histogram/focus peaking/zebra warnings, and zero native computational photography.
2. **Authentication, User Accounts & Device Management**: Only anonymous `X-Client-ID` UUID headers exist. No accounts, login/register, device list/revocation, albums, settings sync, delta sync cursors, or resumable uploads.
3. **Desktop Photography Studio**: Desktop renders the mobile camera shell stretched to wide screens. Missing drag-and-drop import, multi-photo batch editing, RGB/luma histogram, crop tool, EXIF parser/editor, export format/quality dialog, and keyboard shortcuts.
4. **Device Capability Intelligence**: No runtime inspection of Android Camera2 HAL levels or browser `MediaTrackCapabilities` / `navigator.gpu` / `ImageCapture`.
5. **Contextual Permission Lifecycle**: Web calls `getUserMedia` immediately on camera mount and shows a generic retry gate (`PermissionGate.tsx`), with no persistent denial state tracking or pre-request rationale step. Android relies on WebView system prompts.
6. **ESLint & Cross-Platform Visual Regression**: ESLint is missing (`npm run lint` does not exist), and there are no deterministic image regression reference tests comparing film transforms.
7. **Incomplete `sanitizeImageBuffer` wiring**: `server/src/utils/imageValidator.ts` exports `sanitizeImageBuffer()` to strip GPS/EXIF privacy metadata, but `photo.service.ts` never invokes it.

---

## 5. Security Weaknesses

| Severity | Finding | Location | Remediation |
| --- | --- | --- | --- |
| **CRITICAL** | Client-generated UUID (`X-Client-ID`) trusted as authentication; zero cryptographic proof of identity | `server/src/middleware/auth.ts`, `src/services/api/clientIdentity.ts` | Replace with `scrypt` password hashing, HS256 JWT access tokens (short TTL), SHA-256 hashed opaque refresh tokens with rotation & reuse-family revocation, and strict `user_id` ownership checks. Reject `X-Client-ID` as auth. |
| **HIGH** | Signing keystore & passwords committed to git | `android/app/awwcam-sideload.keystore`, `android/app/build.gradle` | Remove committed keystore completely; ignore `*.keystore`/`*.jks`/`keystore.properties`; inject signing credentials strictly via GitHub Secrets / local ignored properties. |
| **MEDIUM** | No structured security audit log table in DB | `server/src/repositories/db.ts` | Add `audit_logs` table recording login failures, token reuse detections, device revocations, deletions, and admin maintenance actions. |
| **MEDIUM** | Privacy metadata (`EXIF` GPS) preserved verbatim on uploaded files | `server/src/services/photo.service.ts` | Enable optional/default GPS metadata stripping via `sanitizeImageBuffer` and parse non-sensitive photographic EXIF separately. |
| **LOW** | GitHub workflows reference non-standard action versions (`@v7`/`@v8`) | `.github/workflows/*.yml` | Standardize on verified `@v4` GitHub Action versions (`actions/checkout@v4`, etc.) and add security audit workflow. |

---

## 6. Architecture Problems & Performance Bottlenecks

- **Flat Single-Repo Coupling**: Frontend lived at repo root while backend lived in `server/` and Capacitor lived in `android/`, preventing shared TypeScript types, shared API client, or shared JSON film definitions between Web, Backend, and Android.
- **Unshared Film Math**: Film parameters existed only as TS objects in `src/digicams/`; native Android could not consume them without duplicating constants.
- **Web Capture Memory & Single-Shot Frame Limits**: `WebGL2Renderer` uses `preserveDrawingBuffer: true` for offscreen captures, and capture pipeline lacks progressive WebGPU acceleration or multi-file batch worker throttling.
- **Monolithic `sync.service.ts`**: Full manifest ID array reconciliation (`max 1000`) scales poorly vs cursor-based delta sync (`updated_at` / monotonic version) with explicit `409` edit recipe conflict responses.

---

## 7. Dependencies to Replace or Add

- **Remove**: `@capacitor/core`, `@capacitor/android`, `@capacitor/app`, `@capacitor/cli` (replaced by native Kotlin + Jetpack Compose + CameraX + Camera2 application in `apps/android-native/`).
- **Retain**: `react` 18, `zustand`, `idb`, `tailwindcss`, `vite`, `vite-plugin-pwa`, `workbox-window`, `vitest`, `express`, `sharp`, `multer`, `zod`, built-in `node:sqlite`, built-in `node:crypto`.
- **Add**:
  - Web/Monorepo: `eslint` 9 + `typescript-eslint`, shared workspace packages (`@awwcam/shared-types`, `@awwcam/film-profiles`, `@awwcam/api-client`, `@awwcam/design-tokens`, `@awwcam/image-reference-tests`).
  - Android Native: Jetpack Compose BOM, Material 3, Navigation Compose, CameraX (`1.4.x`) + Camera2 Interop, Room (`2.6.x` via KSP), WorkManager, DataStore Preferences, ExifInterface, Kotlinx Serialization, OkHttp, Coil.

---

## 8. Migration Plan & Recommended Final Architecture

### Incremental Migration Steps
1. **Stage 1 (Monorepo & Shared Contracts)**: Move web root -> `apps/web/`, `server/` -> `apps/backend/`, extract MediaStore/asset patterns then retire Capacitor `android/` + committed keystore. Establish `packages/shared-types`, `packages/design-tokens`, `packages/film-profiles`, `packages/api-client`.
2. **Stage 2–3 (Core Engines in Parallel)**:
   - Imaging Agent finalizes 18 film profiles across 8 categories + visual reference suite.
   - Backend Agent implements real JWT/scrypt auth, refresh rotation, albums, resumable uploads, delta sync, and audit logging.
   - DevOps Agent authors `ci.yml`, `android-release.yml`, `pwa-deploy.yml`, `security.yml`, and asset sync scripts.
3. **Stage 4 (Flagship Native Android + Dual-Experience PWA)**:
   - Android Agent builds pure Kotlin/Compose/CameraX/Camera2 flagship with Expert RAW configurable control panel, MFNR/HDR/DNG computational pipeline, OpenGL ES 3.0 shared film shaders, contextual permissions, Room + WorkManager.
   - Web Agent builds Browser Capability Intelligence, WebGPU progressive path, iPhone Safari PWA enhancements, and the dedicated 3-pane Desktop Photography Studio.
4. **Stage 5–6 (QA, Security Audit & Release)**: Cross-platform API contract tests, film parity tests, security audits, complete `docs/` suite, full build verification, and remote pushes.

### Final Repository Layout
```text
/
├── apps/
│   ├── android-native/         # Native Kotlin + Jetpack Compose + CameraX/Camera2 flagship
│   ├── web/                    # React + TS + Vite PWA (iPhone Safari + Desktop Studio)
│   └── backend/                # Platform-neutral Express + node:sqlite + S3/Local sync API
├── packages/
│   ├── shared-types/           # Zod + TS ecosystem contracts
│   ├── film-profiles/          # Shared JSON schema + 18 curated profiles (8 categories)
│   ├── api-client/             # Token-rotating platform-neutral REST client
│   ├── design-tokens/          # Cross-platform darkroom colors, typography, spacing
│   └── image-reference-tests/  # Deterministic chart + reference processor + visual tests
├── docs/                       # Audit, Architecture, Platform guides, Security, API, QA
├── scripts/                    # Asset sync, schema validation, version bump
├── tests/                      # Cross-platform contract, parity, and security suites
└── .github/workflows/          # CI, Android release, PWA deploy, Security scan
```
