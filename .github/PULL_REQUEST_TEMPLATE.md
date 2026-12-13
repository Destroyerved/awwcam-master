## Summary
<!-- Describe what changed and why. Link any related issues or architectural checkpoints. -->

## Affected Workspaces
- [ ] `apps/android-native` (Native Kotlin / Jetpack Compose / CameraX + Camera2)
- [ ] `apps/web` (iPhone PWA & Desktop Photography Studio)
- [ ] `apps/backend` (Platform-neutral Sync API & SQLite/S3 storage)
- [ ] `packages/*` (`shared-types`, `film-profiles`, `design-tokens`, `api-client`, `image-reference-tests`)
- [ ] `.github/` & `scripts/` (CI/CD, automation, asset sync)
- [ ] `tests/` & `docs/` (QA, contract/security suites, documentation)

## Shared Contract & Asset Sync
- [ ] Ran `node scripts/sync-shared-assets.mjs` if `profiles.json` or `tokens.json` changed
- [ ] Ran `node scripts/validate-profiles.mjs --check-sync`
- [ ] Did not hand-edit generated `film_profiles.json` or `DesignTokens.kt`
- [ ] Preserved shared REST envelope (`{ data }` / `{ error: { code, message } }`) and `409 CONFLICT` versioning semantics

## Verification Checklist
- [ ] `npm run build:packages`
- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `npm run test:packages`
- [ ] `npm --workspace @awwcam/web run test && npm --workspace @awwcam/web run build`
- [ ] `npm --workspace @awwcam/backend run test`
- [ ] `npm run test:contracts`
- [ ] Android: `./gradlew :app:testDebugUnitTest :app:lintDebug :app:assembleDebug --no-daemon` (if Android changed)

## Security & Capability Integrity
- [ ] No keystores, `.jks`, `.p12`, `.pem`, or `.env` secrets committed
- [ ] No hardware capabilities are faked when unsupported by Camera2 HAL or browser `MediaTrackCapabilities`
- [ ] Original image captures remain non-destructively preserved
