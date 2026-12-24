# Awwcam Release Engineering & CI/CD Guide

Awwcam ships coordinated releases across **Native Android (`.apk` + `.aab`)**, **Web/iOS/Desktop PWA (`awwcam-web-<version>.zip` + Netlify)**, and the **Sync Backend** from a single monorepo version.

---

## 1. Monorepo Versioning (`scripts/bump-version.mjs`)

Use `scripts/bump-version.mjs` to synchronize semantic versions (`MAJOR.MINOR.PATCH`, with `MINOR <= 99` and `PATCH <= 99`) across the entire monorepo:

```bash
node scripts/bump-version.mjs 2.1.0 --dry-run
node scripts/bump-version.mjs 2.1.0
```

What this updates:
- `package.json`, `apps/web/package.json`, `apps/backend/package.json`
- `package-lock.json` workspace entries
- Android dynamic linkage: `apps/android-native/app/build.gradle.kts` reads `version` directly from root `../../package.json` (`readRootPackageVersion()`) and computes a collision-free integer `versionCode = major * 10000 + minor * 100 + patch` (e.g., `2.0.0` → `20000`, `2.1.0` → `20100`).

---

## 2. Shared Asset Synchronization

Before building or cutting a release, verify canonical film profiles and design tokens are synchronized to Android:

```bash
node scripts/sync-shared-assets.mjs
node scripts/validate-profiles.mjs --check-sync --require-all-categories
```

- `packages/film-profiles/data/profiles.json` → `apps/android-native/app/src/main/assets/film_profiles.json`
- `packages/design-tokens/tokens.json` → `apps/android-native/app/src/main/java/app/awwcam/nativecamera/ui/theme/DesignTokens.kt`

---

## 3. GitHub Actions Workflows (`.github/workflows/`)

| Workflow | Trigger | Responsibilities |
| --- | --- | --- |
| **`ci.yml`** | Push (`main`, `develop`, `feat/**`), PR, Manual | 1) `web-and-packages`: builds shared packages, validates profile sync, runs root `typecheck` & `lint`, runs package + web tests, builds PWA dist.<br>2) `backend-and-contracts`: builds backend, runs backend tests + `npm run test:contracts`.<br>3) `android`: syncs assets, runs `:app:testDebugUnitTest :app:lintDebug :app:assembleDebug` on JDK 21 + Android SDK, uploads `app-debug.apk`. |
| **`security.yml`** | Push/PR (`main`, `develop`), Weekly cron, Manual | 1) `secret-hygiene`: fails if any `.keystore`, `.jks`, `.p12`, `.pem`, `.key`, `.env`, `keystore.properties`, `local.properties`, or `google-services.json` is tracked.<br>2) `dependency-audit`: runs `npm audit --omit=dev`, summarizes high/critical advisories, fails on critical vulnerabilities.<br>3) `security-tests`: runs backend security suite & `npm run test:contracts`. |
| **`android-release.yml`** | Tag push `v*` or Manual dispatch | 1) Verifies tag `v<version>` matches `package.json`, `apps/web/package.json`, and `apps/backend/package.json`.<br>2) Runs all package, web, backend, and contract tests, builds `awwcam-web-<version>.zip`.<br>3) When all 4 `ANDROID_KEYSTORE_*` secrets exist, decodes keystore, runs `:app:testDebugUnitTest :app:assembleRelease :app:bundleRelease`, verifies via `apksigner verify --verbose`, and publishes signed `Awwcam-<version>.apk` + `Awwcam-<version>.aab` + `awwcam-web-<version>.zip` + `SHA256SUMS.txt`.<br>4) When signing secrets are unset, builds an ephemeral debug preview APK (`Awwcam-<version>-debug.apk`) and publishes a `--prerelease` GitHub Release alongside `awwcam-web-<version>.zip` and `SHA256SUMS.txt`. |
| **`pwa-deploy.yml`** | Push to `main`, Manual | 1) **`deploy-pages`**: Zero-config HTTPS deployment to **GitHub Pages** (`https://<owner>.github.io/<repo>/`) using `VITE_BASE_PATH="/<repo>/"`.<br>2) **`deploy-netlify`**: Optional custom-domain Netlify deploy when `NETLIFY_AUTH_TOKEN` and `NETLIFY_SITE_ID` secrets are configured. |

---

## 4. GitHub Repository Secrets Setup

### Android Release Signing (`android-release.yml`)
When the 4 signing secrets are unset, tagging `v*` still publishes a `--prerelease` containing `Awwcam-<version>-debug.apk` and `awwcam-web-<version>.zip`. Each of those debug APKs is signed with a different temporary key, so Android will not install one over another.

For signed APKs that update in place, run this once (needs JDK 21 and the GitHub CLI):

```bash
node scripts/setup-android-signing.mjs
```

It creates `awwcam-release.jks` in `Documents/Awwcam-signing-key`, outside the repository, and saves the 4 secrets below. You choose the password. Keep a private backup of the key and the password: without them, installed apps can no longer be updated.

The signed app is `app.awwcam.nativecamera`, not `app.awwcam.nativecamera.debug`, so it installs next to a debug APK instead of replacing it.

To do it by hand instead:

```bash
keytool -genkeypair -v -keystore awwcam-release.jks -alias awwcam \
  -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 awwcam-release.jks   # macOS: base64 -i awwcam-release.jks
```

Configure all 4 GitHub Repository Secrets:
1. `ANDROID_KEYSTORE_BASE64` — base64-encoded `.jks` keystore
2. `ANDROID_KEYSTORE_PASSWORD` — keystore password
3. `ANDROID_KEY_ALIAS` — key alias (e.g., `awwcam`)
4. `ANDROID_KEY_PASSWORD` — key password

> Never commit `awwcam-release.jks` or `keystore.properties`. The release workflow verifies `apksigner verify --verbose` and deletes the temporary decoded keystore in an `if: always()` cleanup step.

### Optional PWA Deployment Secrets & Variables
- **GitHub Pages (Default, Free, Zero Secrets)**: Enable **Settings → Pages → Source: GitHub Actions**. `pwa-deploy.yml` builds automatically with `VITE_BASE_PATH="/<repo>/"` (live at `https://destroyerved.github.io/awwcam-master/`).
- **Alternative Free Hosts (`VITE_BASE_PATH=/`)**:
  - **Netlify**: Add `NETLIFY_AUTH_TOKEN` and `NETLIFY_SITE_ID` secrets (`apps/web/netlify.toml` preconfigured).
  - **Cloudflare Pages / Vercel**: Build command `npm run build:web`, publish directory `apps/web/dist`.
- **Optional Cloud Sync Variables**: `VITE_API_URL`, `VITE_ENABLE_SYNC`

---

## 5. PWA Hosting Requirements (`apps/web/dist`)

Whether hosted on GitHub Pages, Netlify, Cloudflare Pages, Vercel, Nginx, or S3+CloudFront:
- **HTTPS Mandatory**: Browsers block `navigator.mediaDevices.getUserMedia` and Service Workers on non-HTTPS origins (except `localhost`).
- **SPA Fallback**: Route unknown paths to `index.html` (status `200`, or `404.html` copy on GitHub Pages).
- **Service Worker Caching**: Serve `sw.js` and `manifest.webmanifest` with `Cache-Control: no-cache, no-store, must-revalidate` so PWA updates surface immediately via `UpdateToast`.
- **Permissions Policy**: Ensure `Permissions-Policy: camera=(self)` is allowed.

---

## 6. Release Verification Checklist

- [ ] Bump version cleanly: `node scripts/bump-version.mjs <X.Y.Z>`
- [ ] Sync and validate shared assets: `node scripts/sync-shared-assets.mjs && node scripts/validate-profiles.mjs --check-sync --require-all-categories`
- [ ] Run full local verification:
  - `npm run typecheck`
  - `npm run lint`
  - `npm test` (packages + backend + web + contracts)
  - `npm run android:test && npm run android:lint && npm run android:debug`
- [ ] Verify clean git secret scan (`git ls-files` has zero `.jks`/`.keystore`/`.env` files)
- [ ] Commit, tag, and push:
  ```bash
  git commit -am "Release X.Y.Z"
  git tag vX.Y.Z
  git push origin main vX.Y.Z
  ```
- [ ] Confirm `android-release.yml` passes `apksigner verify --verbose` and publishes `Awwcam-X.Y.Z.apk`, `Awwcam-X.Y.Z.aab`, `awwcam-web-X.Y.Z.zip`, and `SHA256SUMS.txt`.
- [ ] Verify download integrity: `sha256sum -c SHA256SUMS.txt`.
