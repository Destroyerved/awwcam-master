# Agent Ownership & Integration Governance

Every engineering role operates with strict directory boundaries to prevent conflicting edits and maintain architectural consistency across Android, Web/PWA, Imaging, Backend, DevOps, and QA.

---

## 1. Directory Ownership Matrix

| Role | Primary Owned Directories | Shared Files (Orchestrator Approval Required) |
| --- | --- | --- |
| **Orchestrator** | Root `/`, `package.json`, `ROADMAP.md`, `FEATURE_STATUS.md`, `packages/shared-types/`, `packages/design-tokens/`, `packages/api-client/`, `docs/REPOSITORY_AUDIT.md`, `docs/ARCHITECTURE.md`, `docs/AGENT_OWNERSHIP.md`, `docs/INTEGRATION_STATUS.md` | All cross-workspace contracts, root workspace config, git commits & remote pushes |
| **Agent A — Android Native Camera** | `apps/android-native/**` | Consumes generated `app/src/main/assets/film_profiles.json` and `DesignTokens.kt` (must NOT hand-edit generated token/profile source truth) |
| **Agent B — Web & PWA** | `apps/web/**` | Consumes `@awwcam/shared-types`, `@awwcam/film-profiles`, `@awwcam/api-client`, `@awwcam/design-tokens` |
| **Agent C — Imaging & Film Engine** | `packages/film-profiles/**`, `packages/image-reference-tests/**` | Coordinates shader math changes with Agent A (GLES3) & Agent B (WebGL2/WebGPU) via Orchestrator |
| **Agent D — Backend & Data** | `apps/backend/**` | Implements HTTP contracts matching `@awwcam/shared-types` and `@awwcam/api-client` |
| **Agent E — DevOps & GitHub Automation** | `.github/**`, `scripts/**` | Root CI/CD, signing automation, asset sync & schema validation scripts |
| **Agent F — QA & Security** | `tests/**`, `docs/ANDROID_CAMERA.md`, `docs/IOS_PWA.md`, `docs/DESKTOP_PWA.md`, `docs/PERMISSIONS.md`, `docs/API.md`, `docs/SECURITY.md`, `docs/RELEASE.md`, `docs/DEVICE_COMPATIBILITY.md`, `README.md` | Independent verification against all apps & packages; files defect reports to Orchestrator rather than bypassing failing checks |

---

## 2. Shared Interface Change Protocol

1. **Before modifying any shared contract** (`packages/shared-types`, `packages/film-profiles/schema`, `packages/design-tokens/tokens.json`, `packages/api-client`, or REST endpoint signatures):
   - Propose the schema/interface change to the Orchestrator.
   - Orchestrator updates the canonical package and propagates generated assets (`node scripts/sync-shared-assets.mjs`).
   - Dependent agents re-run their test suites against the updated contract.
2. **Never silently deviate** from:
   - Film JSON field names or ranges.
   - REST request/response envelopes (`{ data }` / `{ error: { code, message } }`).
   - JWT claims (`sub`, `did`, `iat`, `exp`, `jti`) or `409 CONFLICT` versioning semantics.
3. **Never fake hardware capabilities**: If Android HAL or Safari Web APIs do not support a control, report the capability accurately as unavailable/automatic.

---

## 3. Integration Checkpoints

| Checkpoint | Gate Owner | Entry Criteria | Verification Exit Criteria |
| --- | --- | --- | --- |
| **CP1 — Contracts & Audit** | Orchestrator | Audit complete; monorepo restructured; `shared-types`, `design-tokens`, `api-client`, `film-profiles` stub created | `npm install` succeeds, workspace TS resolves cleanly |
| **CP2 — Engine, Backend & CI/CD** | Orchestrator | Wave 1 (Agents C, D, E) complete | Film schema + visual regression tests pass; backend auth/sync/security tests pass; `sync-shared-assets.mjs` generates valid Android JSON & `DesignTokens.kt` |
| **CP3 — Flagship Apps** | Orchestrator | Wave 2 (Agents A, B) complete | `apps/web` (`typecheck`, `lint`, `test`, `build`) green; `apps/android-native` (`testDebugUnitTest`, `assembleDebug`) green |
| **CP4 — Full Integration & QA** | Agent F + Orchestrator | Wave 3 (Agent F) complete | `tests/` contract, parity, and security audit tests pass; all 10 `docs/*.md` complete; security scan clean; CI passes on `Destroyerved/awwcam-master` and pushes to `harsheellhu/Awwcam` |
