# Awwcam

**A multiplatform creative film & digicam photography ecosystem — native Android camera, touch-first iPhone/iPad Safari PWA, 3-pane Desktop Photography Studio, unified 18-stock film engine, and optional zero-trust cloud sync.**

> **Local-first by default:** Camera preview, film rendering, and photo storage run 100% on-device. No account is required, no telemetry is collected, and optional GPS metadata is stripped on upload/export by default.

---

## Download & Releases

- **Native Android APK & Releases Page:** [GitHub Releases (`Latest`)](https://github.com/Destroyerved/awwcam-master/releases/latest) — download the native Android APK, self-hosted PWA zip, and `SHA256SUMS.txt`.
- **Live iPhone, iPad & Desktop Studio PWA:** [https://destroyerved.github.io/awwcam-master/](https://destroyerved.github.io/awwcam-master/) — open in Safari (**Share → Add to Home Screen**) or a desktop browser (**Install**).

---

## Platform Experiences

### 1. Native Android Camera (`apps/android-native`)
- **Kotlin + Jetpack Compose + CameraX + Camera2 Interop + OpenGL ES 3.0** (`minSdk 26`, `targetSdk 35`).
- **Camera-first startup**: Launches straight into a fullscreen live GLES3 film viewfinder with tap-to-focus, long-press AE/AF lock, double-tap front/rear flip, pinch-to-zoom, vertical EV drag, and horizontal capture-mode swipe.
- **Expert RAW Configurable Control Panel**: 31 controls across 8 categories with 5 built-in presets (`Beginner`, `Street`, `Portrait`, `Night`, `Professional`) plus custom saved presets, per-device layout persistence, and honest Camera2 HAL (`LEGACY`, `LIMITED`, `FULL`, `LEVEL_3`) capability gating.
- **Computational Photography**: 4-frame Night/MFNR burst alignment with Laplacian anchor selection & ghost rejection, 3-bracket Mertens HDR exposure fusion, local highlight/shadow recovery, and hardware `RAW_SENSOR` Adobe DNG capture via `DngCreator`.
- **On-Device Darkroom**: Room database + `MediaStore` export (`Pictures/Awwcam`, `Movies/Awwcam`), non-destructive re-editing, Before/After split slider, EXIF inspector, and optional WorkManager background sync.
- 📖 Read more: [`docs/ANDROID_CAMERA.md`](docs/ANDROID_CAMERA.md)

### 2. iPhone & iPad Safari / PWA (`apps/web` — `ios-pwa`)
- Install directly via **Safari → Share → Add to Home Screen** (no Apple Developer certificate or App Store needed).
- Touch-first fullscreen viewfinder (`100dvh` with safe-area padding), horizontal swipe profile switcher, filtered Web video recording (up to 3 minutes with video-track validation & MP4→WebM fallback), hardware/digital zoom presets + pinch-to-zoom + lens picker, calibrated tap-to-focus, optional LED torch flash on capture, settings sheet, optional instant-save, idle-fade clean view, offline Service Worker, and IndexedDB v3 storage.
- **Honest Web API boundaries**: Never fabricates fake RAW DNG or manual ISO/shutter controls unsupported by iOS WebKit; supports Photo Library import and full-resolution Web Share **Save Image / Save Video** export to Apple Photos.
- 📖 Read more: [`docs/IOS_PWA.md`](docs/IOS_PWA.md)

### 3. Desktop Photography Studio PWA (`apps/web` — `desktop-studio`)
- Activates automatically on desktop viewports (`>= 1024px`) with **`CAMERA (C)`**, **`STUDIO (E)`**, and **`GALLERY (G)`** workspace modes.
- **3-Pane Darkroom**: Left Rail (Webcam tether + device switcher, Drag-and-Drop import, Albums & multi-select Filmstrip), Center Stage (WebGL2/Canvas2D engine, Before/After wipe `B`, crop presets + straighten, `FIT`/`100%`/`200%` zoom, Zebra clipping), Right Inspector (live 256-bin RGB/Luma histogram, 18 film stocks + custom variations, Batch Edit, EXIF viewer/editor with GPS privacy toggle, JPEG/PNG/WebP export).
- 📖 Read more: [`docs/DESKTOP_PWA.md`](docs/DESKTOP_PWA.md)

### 4. Unified Film Engine (`packages/film-profiles`, `packages/image-reference-tests`)
- **18 calibrated profiles across 8 categories** (`retro`, `analog`, `vintage`, `cinematic`, `disposable`, `black-and-white`, `experimental`, `natural`) — preserving all 6 original CCD digicams (`ccd-01..06`) and 6 original film stocks (`film-07..12`) alongside 6 new curated stocks (`film-13..18`).
- Single JSON truth (`packages/film-profiles/data/profiles.json`) validated with Zod + JSON Schema Draft-07 and synchronized directly to Android (`apps/android-native/app/src/main/assets/film_profiles.json`).
- Deterministic synthetic test-chart visual regression (`PSNR > 45 dB`, `0` RMS diff across baseline PNGs).

### 5. Optional Cloud Sync Backend (`apps/backend`, `packages/api-client`)
- Express + Node `node:sqlite` + Sharp + Local/S3 storage.
- `scrypt` password hashing, HS256 JWTs (`15m`), opaque SHA-256 refresh token rotation with **reuse-attack family revocation**, strict `user_id` ownership checks, magic-byte & 50 MP decompression-bomb validation, resumable chunked uploads, optimistic concurrency (`409 CONFLICT`), cursor delta sync, and structured security audit logs.
- 📖 Read more: [`docs/API.md`](docs/API.md) · [`docs/SECURITY.md`](docs/SECURITY.md)

---

## Quick Start (Development)

Requires **Node.js >= 22.13.0** (for built-in `node:sqlite`). Android builds require **JDK 21** and the **Android SDK (`ANDROID_HOME`)**.

```bash
npm ci
npm run build:packages
npm run dev:web          # Web/PWA + Desktop Studio at http://localhost:5173
```

To run the optional sync backend locally:

```bash
cp apps/backend/.env.example apps/backend/.env
npm run dev:backend      # Sync API at http://localhost:3000
```

> Tip: On webcam-free machines, click **Use Demo Sensor** or visit `http://localhost:5173/?sensor=demo`.

### Deploying the PWA & Cutting GitHub Releases
- **GitHub Pages (Automatic & Free)**: Every push to `main` deploys the PWA automatically via [`.github/workflows/pwa-deploy.yml`](.github/workflows/pwa-deploy.yml) (`https://destroyerved.github.io/awwcam-master/`).
- **Netlify / Cloudflare Pages / Vercel (Custom Domain)**: Build command `npm run build:web`, publish directory `apps/web/dist` (set `NETLIFY_AUTH_TOKEN` + `NETLIFY_SITE_ID` for automatic Netlify deploys).
- **GitHub Releases**: Push a version tag matching `package.json` (`git tag -a v2.0.0 -m "Release v2.0.0" && git push public v2.0.0`) to publish APK + PWA web zip + `SHA256SUMS.txt` on GitHub Releases ([`docs/RELEASE.md`](docs/RELEASE.md)).

---

## Monorepo Layout

```text
apps/
  android-native/        Native Kotlin + Jetpack Compose + CameraX/Camera2 + GLES3 app
  web/                   React + Vite PWA (iPhone Touch PWA + Desktop 3-Pane Studio)
  backend/               Optional Express + node:sqlite + Sharp sync & storage server
packages/
  shared-types/          Canonical Zod schemas & TypeScript contracts
  film-profiles/         18 film/CCD profiles, 8 categories, JSON Schema & Zod validator
  design-tokens/         Darkroom design tokens -> CSS variables & Kotlin DesignTokens.kt
  api-client/            Cross-platform Fetch client with single-flight JWT refresh
  image-reference-tests/ Deterministic film pipeline reference engine & PNG fixtures
tests/                   Cross-platform API contract, parity, and security audit suites
scripts/                 Asset sync, profile validation, Gradle wrapper, version bumper
docs/                    Architecture, platform guides, API spec, security, QA & release docs
```

---

## Quality Gates & Commands

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Builds shared packages and typechecks Web, Backend, and Reference Tests |
| `npm run lint` | Runs ESLint across workspaces & scripts (`--max-warnings=0`) |
| `node scripts/validate-profiles.mjs --check-sync --require-all-categories` | Validates all 18 profiles, 8 categories, and byte-parity with Android assets |
| `node scripts/sync-shared-assets.mjs --check` | Verifies Android `film_profiles.json` and `DesignTokens.kt` are in sync |
| `npm run test:packages` | Runs `@awwcam/film-profiles`, `@awwcam/image-reference-tests`, and `@awwcam/api-client` |
| `npm run test:backend` | Runs Express/SQLite auth, security, upload, album, sync, and audit suites |
| `npm run test:web` | Runs Web/PWA & Desktop Studio unit and integration tests |
| `npm run test:contracts` | Runs cross-platform HTTP contract, parity, and security audit suites (`tests/`) |
| `npm run android:test` | Runs native Android JVM unit tests (`:app:testDebugUnitTest`) |
| `npm run android:lint` | Runs Android Lint (`:app:lintDebug`) |
| `npm run android:debug` | Assembles debug APK (`apps/android-native/app/build/outputs/apk/debug/app-debug.apk`) |

---

## Documentation Index

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Monorepo architecture and single-source-of-truth design
- [`docs/ANDROID_CAMERA.md`](docs/ANDROID_CAMERA.md) — Native Android CameraX/Camera2, Expert RAW controls, computational imaging & GLES3
- [`docs/IOS_PWA.md`](docs/IOS_PWA.md) — iPhone/iPad Safari PWA architecture, WebKit boundaries & Photos export
- [`docs/DESKTOP_PWA.md`](docs/DESKTOP_PWA.md) — 3-pane Desktop Photography Studio, batch editing, histogram, EXIF & shortcuts
- [`docs/PERMISSIONS.md`](docs/PERMISSIONS.md) — Request-once contextual permission state machines across Android & Web
- [`docs/API.md`](docs/API.md) — REST API specification, JWT rotation, resumable uploads & delta sync
- [`docs/SECURITY.md`](docs/SECURITY.md) — Threat model, cryptography, upload hardening, EXIF privacy & audit logs
- [`docs/DEVICE_COMPATIBILITY.md`](docs/DEVICE_COMPATIBILITY.md) — Camera2 HAL tiers, Safari constraints & physical device QA checklist
- [`docs/RELEASE.md`](docs/RELEASE.md) — Versioning, GitHub Actions CI/CD, Android signing & PWA deployment
- [`FEATURE_STATUS.md`](FEATURE_STATUS.md) — Verification matrix separating automated-test proof vs physical-hardware pending checks
- [`ROADMAP.md`](ROADMAP.md) — Milestone progress and post-release hardening plan
- [`docs/INTEGRATION_STATUS.md`](docs/INTEGRATION_STATUS.md) — Cross-module integration checkpoints
