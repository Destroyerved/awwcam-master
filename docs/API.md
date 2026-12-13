# Awwcam REST API Specification (`apps/backend`)

The Awwcam Sync & Storage backend (`@awwcam/backend`) is an Express + Node `node:sqlite` + Sharp + Local/S3 REST API defined by the shared Zod contracts in `@awwcam/shared-types` and consumed by `@awwcam/api-client`, `apps/web`, and `apps/android-native`.

---

## 1. Conventions, Envelopes & Headers

- **Base URL**: `/api`
- **Success Envelope**: `{ "data": <T>, "meta": ... }` (except `GET /api/photos`, which returns `{ items, page, limit, total, hasMore }`)
- **Error Envelope**:
  ```json
  {
    "error": {
      "code": "CONFLICT",
      "message": "Version conflict on photo ...",
      "details": { "clientBaseVersion": 1, "serverVersion": 2, "serverRecord": { } },
      "requestId": "uuid-or-header"
    },
    "serverRecord": { }
  }
  ```
- **Request Correlation**: `X-Request-ID` is accepted or auto-generated per request and echoed in both response headers and error bodies.
- **Authentication**: `Authorization: Bearer <HS256_JWT>`. Client-supplied `X-Client-ID` headers are **never** accepted as authentication.

---

## 2. Authentication, Refresh Rotation & Reuse Detection

| Method | Path | Auth | Rate Limiter | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | `authRateLimiter` (60/min) | Registers user (`scrypt` hash), creates initial device (`platform`: `'android-native' \| 'ios-pwa' \| 'desktop-pwa'`), issues access JWT (`900s`) + opaque refresh token (`30d`) |
| `POST` | `/api/auth/login` | Public | `authRateLimiter` (60/min) | Verifies email + password, creates or touches device (`deviceId`), issues session tokens |
| `POST` | `/api/auth/refresh` | Public | `authRateLimiter` (60/min) | Atomically rotates refresh token inside SQLite transaction |
| `POST` | `/api/auth/logout` | Bearer JWT | `defaultRateLimiter` (120/min) | Revokes current device family or all user devices (`{ "allDevices": true }`) |
| `GET` | `/api/auth/me` | Bearer JWT | `defaultRateLimiter` (120/min) | Returns authenticated `UserProfile` |

### JWT Claims
```json
{
  "sub": "<userId>",
  "did": "<deviceId>",
  "iat": 1730000000,
  "exp": 1730000900,
  "jti": "<uuid>"
}
```
Every authenticated request validates both the user row (`users`) and active device session (`devices.revoked_at IS NULL`). Revoking a device via `DELETE /api/devices/:id` immediately invalidates its access and refresh tokens.

### Refresh Token Rotation & Reuse-Attack Detection
- Refresh tokens are 32-byte CSPRNG opaque strings stored **only** as SHA-256 hashes in `refresh_tokens` with a `family_id`.
- On `POST /api/auth/refresh`, the token row is checked atomically:
  - If valid and unused, it is marked `revoked_at = now` + `replaced_by_id = newTokenId`, and a new token in the same `family_id` is issued.
  - **Reuse Detection**: If a previously rotated/revoked token is replayed, the server **revokes the entire `family_id`**, logs a `CRITICAL` `REFRESH_TOKEN_REUSE_DETECTED` audit event, and returns `401 UNAUTHORIZED`.

---

## 3. Devices (`/api/devices`)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/devices` | Lists all devices belonging to the user |
| `POST` | `/api/devices` | Registers a new device with optional `capabilitiesJson` (`DeviceCapabilityReport`) |
| `PATCH` | `/api/devices/:id` | Updates `deviceName`, `appVersion`, `osVersion`, `capabilitiesJson` |
| `DELETE` | `/api/devices/:id` | Revokes device session and all refresh tokens for that device |

---

## 4. Photos & Storage (`/api/photos`, `/api/storage`)

| Method | Path | Rate Limiter | Description |
| --- | --- | --- | --- |
| `POST` | `/api/photos` | `uploadRateLimiter` (30/min) | Idempotent multipart upload (`processed`/`file`/`image`, optional `original` + `thumbnail`, `editRecipe`, `exif`, `stripGps`, `Idempotency-Key` / `uploadId`) |
| `GET` | `/api/photos` | `listRateLimiter` (60/min) | Paginated/filtered list (`page`, `limit <= 50`, `albumId`, `filmProfileId`, `favorite`, `q`, `sort`) |
| `GET` | `/api/photos/:id` | `defaultRateLimiter` | Fetches single `SharedPhotoMetadata` (ownership checked) |
| `PATCH` | `/api/photos/:id` | `defaultRateLimiter` | Optimistic-concurrency update requiring `baseVersion`; returns `409 CONFLICT` with `serverRecord` on stale version |
| `GET` | `/api/photos/:id/file` | `defaultRateLimiter` | Streams processed image (`Cache-Control: private, max-age=86400`; `/image` alias supported) |
| `GET` | `/api/photos/:id/original` | `defaultRateLimiter` | Streams unedited original image (`Cache-Control: private, max-age=86400`) |
| `GET` | `/api/photos/:id/thumbnail` | `defaultRateLimiter` | Streams thumbnail (falls back to processed image if thumbnail missing) |
| `DELETE` | `/api/photos/:id` | `deleteRateLimiter` (30/min) | Soft-deletes photo record and deletes stored binary objects |
| `GET` | `/api/photos/stats` | `defaultRateLimiter` | Storage & photo count quota summary |
| `POST` | `/api/photos/sync` | `defaultRateLimiter` | Manifest reconciliation (`clientPhotoIds`, max 1000) |
| `GET` | `/api/storage/quota` | `defaultRateLimiter` | Returns `{ photoCount, maxPhotos, usedBytes, maxStorageBytes, remainingBytes }` |
| `GET` | `/api/storage/:key(*)` | `defaultRateLimiter` | Direct object stream strictly restricted to `users/${userId}/...` (blocks `chunks/` and foreign keys with `403 FORBIDDEN`) |

---

## 5. Resumable Chunked Uploads (`/api/uploads`)

Used for large multi-megabyte captures and flaky mobile networks:

1. **`POST /api/uploads/init`** (`ResumableUploadInit`):
   - Validates `totalBytes <= MAX_UPLOAD_MB * 1024 * 1024`, chunk geometry (`totalChunks == ceil(totalBytes / chunkSizeBytes)`), and user quota.
   - If `uploadId` already exists for the same user and is still pending/unexpired, returns existing `receivedChunks` so clients resume without re-uploading completed chunks. Cross-user `uploadId` collisions return `409 CONFLICT`.
2. **`PUT /api/uploads/:uploadId/chunks/:index`**:
   - Accepts `application/octet-stream` (`limit: 15mb`).
   - Strictly validates exact chunk byte size (`chunkSizeBytes` for `0..N-2`, exact remainder for final chunk `N-1`) and session expiration (`410 UPLOAD_EXPIRED`).
3. **`POST /api/uploads/:uploadId/complete`** (`ResumableUploadComplete`):
   - Reassembles chunks, verifies total byte length and **SHA-256 digest** (`sha256`), validates image magic bytes + Sharp pixel limits, creates the photo record (`201`), and cleans up temporary chunk objects.

---

## 6. Albums, Custom Film Profiles & User Settings

- **Albums (`/api/albums`)**:
  - `GET /api/albums`, `POST /api/albums`, `PATCH /api/albums/:id` (optimistic `baseVersion` -> `409`), `DELETE /api/albums/:id`
  - `POST /api/albums/:id/photos` (`{ photoId }`) & `DELETE /api/albums/:id/photos/:photoId` (strictly verifies both album and photo belong to `req.auth.userId`).
- **Film Profiles (`/api/film-profiles`)**:
  - `GET /api/film-profiles` returns `{ systemProfiles: FILM_PROFILES (18), customProfiles: [...] }`.
  - `POST`, `PATCH /:id`, `DELETE /:id` manage per-user custom profiles. Attempting to mutate/delete a system profile ID returns `403 FORBIDDEN`.
- **User Settings (`/api/settings`)**:
  - `GET /api/settings` returns synced preferences (`defaultFilmProfileId`, `stripGpsOnUpload`, `perDeviceControlLayouts`, `customControlPresets`, `version`).
  - `PUT /api/settings` merges `perDeviceControlLayouts` and `customControlPresets` by key (preserving other devices' layouts) with optimistic `baseVersion` conflict detection (`409 CONFLICT`).

---

## 7. Cursor-Based Delta Sync (`POST /api/sync/delta`)

Accepts `{ sinceCursor, deviceId, mutations: [...] }` (up to 200 mutations per batch):
- Applies valid `photo` and `album` `upsert` / `delete` mutations when `baseVersion` matches the server row.
- Any version mismatch or missing/deleted target is recorded in `conflicts[]` with `{ entityType, entityId, clientBaseVersion, serverVersion, reason, serverRecord }` without aborting valid mutations in the same batch.
- Returns `{ nextCursor, photos, deletedPhotoIds, albums, deletedAlbumIds, settings, appliedMutations, conflicts }`.

---

## 8. Audit & Maintenance Endpoints

- `GET /api/audit`: Lists the authenticated user's own security and activity audit events (`limit <= 200`, optional `action` filter).
- `GET /api/audit/admin`, `GET /api/audit/maintenance/audit`, `POST /api/audit/maintenance/cleanup` (and `/api/photos/maintenance/*`): Protected strictly by constant-time `X-Admin-Key` (`ADMIN_API_KEY`) comparison; disabled (`403 FORBIDDEN`) when `ADMIN_API_KEY` is unset.
- `GET /api/health`: Unauthenticated health check (`{ status: "ok", timestamp, uptimeSeconds, storage, database }`).

---

## 9. Error Codes, Rate Limits & Quotas

### Standard Error Codes (`apps/backend/src/types/api.ts`)
`INVALID_REQUEST` (400), `INVALID_IMAGE` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` / `PHOTO_NOT_FOUND` (404), `CONFLICT` (409), `UPLOAD_EXPIRED` (410), `PHOTO_TOO_LARGE` (413), `QUOTA_EXCEEDED` (429), `RATE_LIMITED` (429), `STORAGE_ERROR` (500), `DATABASE_ERROR` (500), `INTERNAL_ERROR` (500).

### Default Rate Limits & Quotas (`apps/backend/src/config/env.ts`)
- **Sliding Window**: `RATE_LIMIT_WINDOW_MS = 60000` (returns `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`)
  - General API: `120 / min`
  - Auth endpoints (`/register`, `/login`, `/refresh`): `60 / min`
  - Photo list (`/api/photos` GET): `60 / min`
  - Photo upload (`/api/photos` POST, `/api/uploads/init`, `/complete`): `30 / min`
  - Photo delete: `30 / min`
- **Upload & Quota Bounds**:
  - `MAX_UPLOAD_MB = 25` MB per upload
  - `MAX_IMAGE_PIXELS = 50,000,000` (50 MP decompression bomb ceiling)
  - `MAX_IMAGE_DIMENSION = 12,000` px max width or height
  - `MAX_PHOTOS_PER_CLIENT = 500` photos
  - `MAX_STORAGE_MB_PER_CLIENT = 250` MB per user account
