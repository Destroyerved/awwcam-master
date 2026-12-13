# Awwcam Security Architecture & Threat Model

Awwcam is designed as a **local-first photography system** with an **optional, zero-trust cloud sync backend**. Security controls span cryptographic identity, upload validation, privacy metadata sanitization, storage isolation, and release signing hygiene.

---

## 1. Threat Model & Trust Boundaries

| Asset / Boundary | Threat | Mitigation |
| --- | --- | --- |
| **User Credentials** | Credential stuffing / database dump exposure | Passwords hashed with Node `scrypt` (`N=16384, r=8, p=1`, 16-byte random salt, 64-byte derived key) and verified via `crypto.timingSafeEqual` (`apps/backend/src/utils/crypto.ts`). Minimum 10-character password enforced by Zod (`RegisterRequestSchema`). |
| **Session & Spoofed Identity** | `X-Client-ID` header spoofing, stolen refresh tokens, revoked devices | `requireAuth` rejects `X-Client-ID`-only requests (`401`). Access JWTs (`HS256`, 15-min TTL) bind `sub` (user) + `did` (device). Refresh tokens stored only as SHA-256 digests (`refresh_tokens.token_hash`). Replay of a rotated refresh token triggers family-wide revocation (`REFRESH_TOKEN_REUSE_DETECTED`). |
| **Cross-User Access (IDOR)** | Enumerating photo/album/device/upload IDs or guessing storage paths | Every repository query filters by `AND user_id = ?`. Storage object routes enforce prefix `users/${userId}/` (`403 FORBIDDEN`), block `chunks/`, and neutralize `..` / `%2e%2e` path traversal (`LocalStorageProvider.resolveSafePath`). |
| **Malicious Uploads & XSS** | Disguised SVG/HTML/JS/PDF payloads, polyglot scripts | `validateAndInspectImage()` checks forbidden MIME types, verifies JPEG (`FF D8 FF`), PNG (`89 50 4E 47 0D 0A 1A 0A`), or WebP (`RIFF....WEBP`) magic bytes, decodes via Sharp (`failOn: 'error'`), rejects animated multi-page payloads, and cross-checks decoded format against magic bytes. |
| **Decompression Bombs / DoS** | High-resolution pixel bombs, oversized payloads, slowloris | Sharp `limitInputPixels = 50,000,000` (50 MP), single-dimension cap `12,000 px`, `MAX_UPLOAD_MB = 25` MB, Multer limits (`files: 5, fields: 30`), `requestTimeoutMiddleware` (`30s`), and sliding-window rate limiters. |
| **Location / EXIF Privacy Leaks** | Accidental GPS coordinate disclosure on cloud sync/export | `stripGps` defaults to `true` on backend uploads (`sanitizeImageBuffer()` re-encodes via Sharp stripping EXIF GPS headers), Web Studio export (`stripGps: true`), and Android `UserCameraPreferences.stripGpsOnUpload = true`. Geotagging on Android is opt-in and off by default. |
| **Production Secrets & Keystores** | Committed `.env`, private keys, or release keystores in git | Production `NODE_ENV=production` refuses startup without `JWT_SECRET >= 32` chars. CI `security.yml` and `tests/security-audit.test.ts` fail if `.keystore`, `.jks`, `.p12`, `.pem`, `.key`, `.env`, or secret symbols exist in git or built client artifacts. |

---

## 2. Cryptographic & Token Hygiene

- **Backend Token Signing (`apps/backend/src/utils/crypto.ts`)**:
  - `JWT_SECRET`: Required `>= 32` characters in `NODE_ENV=production` (`env.ts` `superRefine` throws on startup otherwise). In dev/test, a per-process ephemeral 256-bit CSPRNG secret is generated if omitted.
  - Refresh Tokens: 32-byte `randomBytes` opaque tokens (`base64url`), hashed via `sha256Hex` before storage.
- **Native Android Token Storage (`AuthTokenStore.kt`)**:
  - Persists `StoredAuthSession` encrypted with **AES-256-GCM** using a hardware-backed **Android Keystore** key (`awwcam_auth_session_key_v1`, `KeyProperties.PURPOSE_ENCRYPT or DECRYPT`, `BLOCK_MODE_GCM`, `ENCRYPTION_PADDING_NONE`) inside `MODE_PRIVATE` `SharedPreferences`.
  - *(Fallback note: if a test/emulator environment lacks Keystore AES-GCM support, `AuthTokenStore` falls back to base64 obfuscation and logs no token plaintext.)*
- **Web Client Token Storage (`packages/api-client/src/tokenStorage.ts`)**:
  - Uses `BrowserTokenStorage` only when cloud sync is explicitly configured (`VITE_API_URL` set) and user signs in; local-only builds never transmit credentials or photos.

---

## 3. HTTP Security Headers & Cache Policy

Applied globally in `apps/backend/src/middleware/securityHeaders.ts` and `cachePolicy.ts`:
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `X-XSS-Protection: 0` (avoids legacy XSS auditor side-channels)
- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Resource-Policy: same-origin`
- `Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' http://localhost:* ws://localhost:*;`
- **Cache Control**:
  - JSON API endpoints: `Cache-Control: private, no-store, no-cache, must-revalidate`
  - Authenticated photo binaries: `Cache-Control: private, max-age=86400`

---

## 4. Audit Logging (`apps/backend/src/services/audit.service.ts`)

Security-relevant actions are recorded in the `audit_logs` table with `user_id`, `device_id`, `action`, `resource_type`, `resource_id`, `ip_address`, `metadata_json`, and `created_at`:
- `AUTH_REGISTER`, `AUTH_REGISTER_DUPLICATE`, `AUTH_LOGIN_SUCCESS`, `AUTH_LOGIN_FAILED`, `AUTH_TOKEN_REFRESHED`, `AUTH_REFRESH_INVALID`, `AUTH_REFRESH_EXPIRED`, `AUTH_REFRESH_DEVICE_REVOKED`, `REFRESH_TOKEN_REUSE_DETECTED` (`severity: CRITICAL`), `AUTH_LOGOUT`
- `DEVICE_REGISTERED`, `DEVICE_UPDATED`, `DEVICE_REVOKED`
- `PHOTO_UPLOADED`, `PHOTO_UPDATED`, `PHOTO_DELETED`
- `RESUMABLE_UPLOAD_INIT`, `RESUMABLE_UPLOAD_CHECKSUM_MISMATCH`, `RESUMABLE_UPLOAD_COMPLETED`
- `ALBUM_CREATED`, `ALBUM_UPDATED`, `ALBUM_DELETED`
- `FILM_PROFILE_CREATED`, `FILM_PROFILE_UPDATED`, `FILM_PROFILE_DELETED`
- `SETTINGS_UPDATED`, `SYNC_DELTA`

---

## 5. Android Release Signing & Network Transport Hygiene

- **Zero Committed Keystores**: `apps/android-native/app/build.gradle.kts` reads signing credentials strictly from `AWWCAM_KEYSTORE_*` / `AWWCAM_KEY_*` environment variables or gitignored `apps/android-native/keystore.properties`. Release workflows fail fast if any of the 4 GitHub Secrets are missing — never falling back to a committed debug or sideload keystore.
- **Scoped Network Transport Security (`network_security_config.xml`)**: `apps/android-native/app/src/main/AndroidManifest.xml` binds `android:networkSecurityConfig="@xml/network_security_config"`, which sets `<base-config cleartextTrafficPermitted="false" />` globally and restricts cleartext HTTP strictly to local emulator/loopback development hosts (`localhost`, `127.0.0.1`, `10.0.2.2`). Production sync backends require `https://`.

---

## 6. Dependency Audit Status (`npm audit --omit=dev`)

- **Critical advisories**: `0`
- **High advisories**: `1` transitive/direct constraint on `zod <4.6.6` (`GHSA-mrhx-c7xc-m3w5`: *"Zod can exhaust memory while validating oversized constrained collections"*, fix requires major upgrade to `zod@4.6.7`).
- **Compensating Controls**: All backend Zod collection schemas specify tight `.max(...)` bounds (e.g. `mutations.max(200)`, `clientPhotoIds.max(1000)`, `tags.max(32)`), Express caps JSON payloads (`MAX_UPLOAD_MB + 5` MB), Multer caps parts (`files: 5, fields: 30`), and rate limiters bound request velocity.
