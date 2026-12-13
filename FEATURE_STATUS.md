# Awwcam Feature Verification Status

> **Status Legend**
> - **Implemented & Automated-Test Verified**: Implemented in source code and verified by passing automated unit, integration, contract, parity, or visual regression tests.
> - **Built / Compile Verified — Requires Physical Device Hardware Verification**: Compiled, linted, and unit-tested against JVM/browser mocks or synthetic buffers, but real physical camera sensors, GPU drivers, Safari WebKit origins, or OEM HAL behavior require hands-on physical hardware QA ([`docs/DEVICE_COMPATIBILITY.md`](docs/DEVICE_COMPATIBILITY.md)).

---

## 1. Implemented & Automated-Test Verified

| Area | Feature | Verification Proof |
| --- | --- | --- |
| **Shared Film Engine** | 18 calibrated film & CCD profiles (`ccd-01..06`, `film-07..18`) across 8 categories + Zod & JSON Schema Draft-07 validation + Android JSON sync | `@awwcam/film-profiles` (`7/7` tests), `tests/film-parity.test.ts` (`3/3` tests), `scripts/validate-profiles.mjs --check-sync --require-all-categories` |
| **Visual Reference Regression** | Deterministic CPU reference film engine, synthetic test chart, monochrome `\|R-G\|<=2` invariant, halation/bloom specular energy verification, `PSNR > 45 dB` vs baseline PNGs | `@awwcam/image-reference-tests` (`6/6` tests) |
| **Design Tokens Parity** | Shared darkroom color, spacing, radius, motion, and typography tokens synced to CSS variables and Kotlin `DesignTokens.kt` | `tests/film-parity.test.ts`, `scripts/sync-shared-assets.mjs --check` |
| **Backend Auth & Token Security** | `scrypt` password hashing, HS256 JWT (`sub`/`did`/`iat`/`exp`/`jti`), single-flight refresh rotation, reuse-attack family revocation, device revocation, logout | `@awwcam/backend` (`auth.test.ts`, `security.test.ts`), `tests/api-contract.test.ts`, `tests/security-audit.test.ts` |
| **Backend Photos, Uploads & Sync** | Idempotent multipart uploads (`original`+`processed`+`thumbnail`+`editRecipe`+`exif`), EXIF GPS stripping, magic-byte & 50 MP bomb checks, resumable chunked uploads with SHA-256 verification, `409 CONFLICT` optimistic concurrency, albums, custom profiles, settings merge, cursor delta sync, audit logs | `@awwcam/backend` (`13` files / `56` tests), `@awwcam/api-client` (`2` tests), `tests/api-contract.test.ts` (`2` tests), `tests/security-audit.test.ts` (`6` tests) |
| **Android Pure-Kotlin Domain & Sync Logic** | Camera2 HAL capability mapper (`"android-native"`, `LEGACY` vs `LEVEL_3`), Pro control availability resolver (`ProControlResolver`), control preset/layout repository, request-once permission state machine (`PermissionStateMachine`), MFNR/Mertens HDR/H&S computational pixel math, `EditRecipe` & `ExifMetadata` serialization, `film_profiles.json` parser, `SyncDeltaOutcomeResolver` conflict state handling | `apps/android-native` `:app:testDebugUnitTest` (`8` suites / `17` tests), `:app:lintDebug` (`0` errors) |
| **Web & Desktop Studio Logic** | Browser capability probing (`browserCapabilities`), request-once Web permission manager (`webPermissionManager`), IndexedDB v3 repositories, 18-profile Digicam catalog & WebGL2/WebGPU/Canvas2D shader uniform bindings, 3-pane `DesktopStudioWorkspace` UI & keyboard shortcuts, batch edit, EXIF editor, grain/frames, export fallback chain, authenticated sync guard & 10-char password constraint | `@awwcam/web` (`99` test files / `839` tests), `npm run typecheck`, `npm run lint` (`--max-warnings=0`), `vite build` + PWA Workbox |
| **CI/CD & Security Hygiene** | PR CI, security scan, release signing workflows, `bump-version.mjs`, scoped `network_security_config.xml`, zero tracked keystores/keys/`.env`, zero secrets leaked into `apps/web/dist` or `apps/android-native` | `tests/security-audit.test.ts`, `npm run lint`, `.github/workflows/*.yml` |

---

## 2. Built / Compile Verified — Requires Physical Device Hardware Verification

| Platform | Component / Capability | What Is Verified Now | Required Physical Hardware QA |
| --- | --- | --- | --- |
| **Android Native** | CameraX `ProcessCameraProvider` + `Camera2Interop` live binding (`CameraSessionController.kt`) | Compiled cleanly (`:app:assembleDebug`), `0` lint errors (`:app:lintDebug`), capability mapping unit-tested | Live binding, tap-to-focus, AE/AF lock, front/rear switch, and multi-lens switching on physical Pixel (`LEVEL_3`), Galaxy, and `LIMITED`/`LEGACY` phones |
| **Android Native** | Live OpenGL ES 3.0 `GLSurfaceView` (`LiveFilmPreviewView.kt`) + Offscreen `FilmEglRenderer` | Shaders & EGL setup compiled (`:app:assembleDebug`); CPU fallback verified in JVM | Live 60fps `samplerExternalOES` preview, `uTexMatrix` orientation across 0°/90°/180°/270°, focus peaking & zebra overlays, and hardware `EGL14` Pbuffer export on physical GPUs |
| **Android Native** | Camera2 `RAW_SENSOR` + `DngCreator` capture (`DngCaptureSupport.kt`) | Compiled (`:app:assembleDebug`) with `CameraCharacteristics` & `TotalCaptureResult` guards | Capture `.dng` on physical `CAPABILITY_RAW` device, verify CameraX unbind/rebind stability and Lightroom/Snapseed compatibility |
| **Android Native** | Live MFNR / Night Burst / 3-Bracket HDR capture & Video (`CapturePipeline.kt`) | Pure `MultiFrameProcessor` pixel algorithms verified on synthetic buffers (`4` JVM tests) | Motion ghosting, EV bracketing latency, microphone permission toggle + silent MP4 recording (`Movies/Awwcam`), and `MediaStore` persistence (`Pictures/Awwcam`) on real handsets |
| **Android Native** | Runtime OS Permissions & Keystore Token Storage (`PermissionManager.kt`, `AuthTokenStore.kt`) | State transitions verified (`PermissionStateMachineTest`); compiled cleanly | Background permission revocation in Android System Settings (`REVOKED_BY_OS`), `Settings` deep-link recovery, and hardware `AndroidKeyStore` AES-GCM round-trip on API 26–35 |
| **iPhone / iPad PWA** | Safari WebKit `getUserMedia`, Add-to-Home-Screen standalone mode & iOS Share Sheet | `isIosDevice` / `isIosSafari` / `InstallHint` / `savePhotoToDevice` tested under jsdom mocks | Live camera acquisition on physical iOS 17–19 Safari over HTTPS, Home Screen standalone persistence, WebGL2 preview performance, and **Share → Save Image** into Apple Photos |
| **Desktop Studio PWA** | Real USB/built-in webcam tethering, `enumerateDevices` switching & WebGPU progressive adapter | `DesktopStudioWorkspace`, `useCameraStream`, `WebGL2Renderer`, and `WebGPURenderer` tested with mocks | Physical multi-webcam switching, high-res capture latency, real WebGPU vs WebGL2 color parity, and large batch export performance |

---

## 3. QA Defect Remediation Log (All Closed)

1. **Closed — Android Sync Payload `platform` Enum Alignment**: `AwwcamApiService.kt`, `DeviceCapabilityModels.kt`, `CameraCapabilityMapper.kt`, and `CapabilityMapperTest.kt` updated from `"android"` to `"android-native"`.
2. **Closed — Web Registration Password Minimum**: `AuthSyncModal.tsx` and `AuthSyncModal.test.tsx` enforce minimum 10-character passwords matching `RegisterRequestSchema`.
3. **Closed — Web `syncEngine` Unauthenticated Guard**: `syncEngine.ts` pauses queue processing cleanly when `!sharedApiClient.isAuthenticated()` instead of firing unauthenticated `401` calls; verified in `syncEngine.test.ts` and `syncAudit.test.ts`.
4. **Closed — Android `PhotoSyncWorker` Delta Conflict Handling**: `SyncStatus.CONFLICT` and `SyncDeltaOutcomeResolver` handle `conflicts` & `appliedMutations` cleanly (`SyncConflictHandlingTest.kt`).
5. **Closed — Android Transport & API Level Hardening**: Scoped `network_security_config.xml` replaces global `usesCleartextTraffic="true"`, and `CameraCapabilityInspector.kt` guards `ImageFormat.HEIC` at `Build.VERSION_CODES.Q`.
