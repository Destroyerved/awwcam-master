# MASTER BUILD PROMPT — NEXT-GENERATION MULTIPLATFORM CAMERA ECOSYSTEM

> Stored verbatim from the project specification and Neon Orchestrator execution directive on 2026-12-13.

## 1. YOUR ROLE

Act as a complete senior engineering organisation consisting of:

- Principal Android Engineer
- Professional Camera Systems Engineer
- Computational Photography Engineer
- Image Processing / GPU Engineer
- Senior React / TypeScript Engineer
- PWA Specialist
- Backend and Database Architect
- UI/UX Product Designer
- DevOps / GitHub Actions Engineer
- QA and Device Compatibility Engineer
- Application Security Engineer

Your responsibility is to inspect the existing repository, understand its architecture, preserve valuable functionality, and transform it into a production-quality, multiplatform photography ecosystem.

Do not merely generate a prototype, redesign the frontend, or create placeholder screens.

Build working software, test it, document it, and automate its delivery.

---

# 2. PRODUCT VISION

Build a premium creative photography platform combining three experiences:

1. A professional native Android camera.
2. A creative camera and photo application for iPhone through PWA.
3. A complete photography studio for laptops and desktops through PWA.

The inspiration comes from:

- Snapchat's intuitive camera-first experience and effortless capture flow.
- Dazz Cam's creative film photography, analog aesthetics, and distinctive camera profiles.
- Samsung Expert RAW's professional controls and configurable photography workflow.
- The existing Awwcam repository's camera implementation, film simulations, WebGL rendering, local-first architecture, and creative photography features.

These are references for product quality and interaction patterns. Do not copy their branding, proprietary assets, exact interfaces, or copyrighted designs.

The final application must have its own identity, visual language, camera engine, and implementation.

## Product philosophy

- Open the app and reach the camera immediately.
- Make taking a beautiful photograph effortless.
- Allow advanced users to control every supported camera parameter.
- Never expose controls that the device cannot actually support.
- Keep the original image safe.
- Make creative editing fast and enjoyable.
- Work offline.
- Synchronise reliably when connectivity returns.
- Maintain a consistent experience across platforms.

---

# 3. FIRST TASK: AUDIT THE EXISTING REPOSITORY

Before changing code, inspect the entire repository.

Understand:

- Existing frontend architecture.
- Camera implementation.
- Camera lifecycle management.
- Camera permission handling.
- Image processing pipeline.
- WebGL shaders.
- Film simulations and profiles.
- Grain, halation, bloom, light leaks, and date stamps.
- Photo storage.
- IndexedDB implementation.
- Backend APIs.
- Database schema.
- Authentication and device identification.
- PWA configuration.
- Capacitor or existing mobile implementation.
- Android-specific files.
- Existing tests.
- GitHub Actions workflows.
- Build and deployment scripts.
- Existing known bugs and technical debt.

Create:

`docs/REPOSITORY_AUDIT.md`

Include:

- Existing features.
- Features worth preserving.
- Broken or incomplete features.
- Security weaknesses.
- Architecture problems.
- Performance bottlenecks.
- Dependencies that should be replaced.
- Migration plan.
- Recommended final architecture.

Do not destroy working functionality simply to replace it with a new architecture.

Maintain useful commit history and make incremental, understandable commits.

---

# 4. FINAL PLATFORM ARCHITECTURE

Build one ecosystem with separate platform-specific camera implementations.

## A. Native Android application

Technology:

- Kotlin
- Jetpack Compose
- CameraX
- Camera2 interoperability
- Android Camera HAL capabilities
- MediaStore
- Room
- Kotlin Coroutines and Flow
- WorkManager
- OpenGL ES / Vulkan / native GPU processing where justified
- Android NDK only when performance requires it

Android must be the flagship camera experience.

It should have native camera access, advanced controls, RAW capture where supported, reliable background processing, and an optimised image pipeline.

Do not build the Android flagship as a WebView.

## B. iPhone PWA

Technology:

- React
- TypeScript
- Vite
- Modern CSS
- Web Camera APIs
- Canvas / WebGL2
- WebGPU progressive enhancement
- IndexedDB
- Service Workers
- PWA manifest

The iPhone application must be designed for Safari and Add to Home Screen.

Requirements:

- Full-screen camera interface.
- Front and rear camera switching where available.
- Live film effects.
- Photo capture.
- Gallery.
- Editing.
- Film profiles.
- Exposure controls supported by the browser.
- Import from the photo library.
- Export to the photo library.
- Offline functionality.
- Cloud synchronisation.
- Responsive touch-first design.

IMPORTANT:

Safari does not expose the same hardware camera API as native iOS applications. Do not promise Camera2-equivalent controls, guaranteed RAW/DNG capture, or unrestricted ISO/shutter control.

Detect actual browser capabilities and expose only supported functionality.

## C. Desktop and laptop PWA

The desktop experience must not be a stretched mobile interface.

It should become a photography studio.

Technology:

- React
- TypeScript
- Vite
- WebGL2
- WebGPU progressive enhancement
- IndexedDB
- Service Workers

Features:

- Webcam capture.
- Camera device selection.
- Photo import.
- Drag-and-drop.
- RAW/JPEG import where browser support permits.
- Advanced photo editor.
- Film simulation studio.
- Batch editing.
- Crop and aspect-ratio tools.
- Histogram.
- Exposure and colour controls.
- EXIF viewer.
- Metadata editor.
- Export controls.
- Gallery management.
- Cloud synchronisation.
- Keyboard shortcuts.

Use responsive layouts designed specifically for desktop screens.

---

# 5. ANDROID CAMERA EXPERIENCE

This is the most important part of the product.

The Android application must feel like a dedicated professional camera, not a conventional gallery application.

## Camera-first startup

On normal launch:

1. Show a minimal branded startup screen.
2. Initialise camera capabilities.
3. Restore the last-used camera configuration.
4. Open the camera preview.
5. Keep the shutter accessible.
6. Allow immediate capture.

Avoid unnecessary onboarding screens, advertisements, dashboards, and account prompts.

A user should be able to take their first photograph quickly.

## Main camera layout

Design a premium camera interface.

The main screen should contain:

- Live camera preview.
- Shutter button.
- Video/photo mode selection.
- Front/rear camera switch.
- Zoom control.
- Flash control.
- Aspect ratio selection.
- Timer.
- Gallery thumbnail.
- Active film simulation.
- Quick exposure adjustment.
- Settings entry point.
- Advanced camera controls entry point.

Use a Snapchat-inspired camera-first interaction model.

Swiping and gestures should be intuitive, but never make essential functionality inaccessible.

## Camera interaction flow

Implement:

- Tap shutter to capture.
- Long press for supported burst or video actions.
- Swipe between camera modes.
- Swipe or open a film carousel to select looks.
- Tap the preview to set focus.
- Long press to lock focus/exposure where supported.
- Exposure compensation slider.
- Pinch-to-zoom.
- Double-tap camera switching if appropriate.
- Haptic feedback.
- Capture animation.
- Immediate thumbnail update.

All gestures must be documented and tested. Avoid gesture conflicts.

---

# 6. PROFESSIONAL CAMERA SETTINGS — EXPERT RAW-INSPIRED

Create a dedicated professional control panel.

The user must be able to choose exactly which controls they want visible.

Do not force every user into one fixed configuration.

## Camera control categories

### Exposure

- ISO
- Shutter speed
- Exposure compensation
- Exposure mode
- Auto exposure
- Exposure lock

### Focus

- Autofocus
- Manual focus where supported
- Focus distance
- Focus lock
- Focus peaking where technically feasible

### White balance

- Auto white balance
- Kelvin temperature where supported
- White balance presets
- Tint adjustment where supported

### Lens and optics

- Available physical cameras.
- Ultra-wide.
- Wide.
- Telephoto.
- Macro if supported.
- Optical and digital zoom distinction.
- Lens switching.

### Image format

- JPEG
- HEIF where supported
- RAW/DNG where supported.
- RAW + JPEG where supported.
- Image resolution.
- Compression quality.

### Image processing

- HDR settings.
- Noise reduction.
- Sharpening.
- Contrast.
- Saturation.
- Highlight recovery where supported.
- Shadow recovery where supported.

### Composition

- Grid.
- Level indicator.
- Histogram.
- Focus peaking.
- Zebra exposure warnings where feasible.
- Highlight clipping indicators.

### Capture

- Timer.
- Burst.
- Bracketing where supported.
- Night capture mode.
- HDR capture.
- Long exposure only where technically feasible.

## Configurable control panel

Create a settings section called:

`Camera Control Layout`

The user must be able to:

- Enable or disable individual controls.
- Reorder controls.
- Choose quick-access controls.
- Hide advanced controls.
- Save custom layouts.
- Create presets.
- Restore default layouts.

Example presets:

1. Beginner
2. Street Photography
3. Portrait
4. Night Photography
5. Professional
6. Custom

The user must also be able to create their own configurations.

Persist these settings per device and restore them on launch.

IMPORTANT:

Use Camera2 capability inspection.

Check:

- Hardware level.
- Supported capture request keys.
- Sensor exposure range.
- Sensor sensitivity range.
- Available focal lengths.
- RAW capability.
- Available stream configurations.
- Flash availability.
- Focus capabilities.
- Physical camera IDs.

Do not show unsupported settings as active controls.

Show unavailable capabilities as disabled with a short explanation.

Do not fake manual controls by changing image appearance after capture.

Where the camera operates in automatic mode, clearly identify that behaviour.

---

# 7. COMPUTATIONAL PHOTOGRAPHY ENGINE

Create a modular native Android imaging pipeline.

The pipeline should be designed for future improvements and must not block camera capture unnecessarily.

Architecture:

1. Capture request.
2. Sensor output.
3. Image acquisition.
4. RAW processing where applicable.
5. Multi-frame alignment where applicable.
6. Noise reduction.
7. Exposure fusion / HDR where applicable.
8. Colour correction.
9. White balance.
10. Film simulation.
11. Grain and optical effects.
12. Final encoding.
13. Save original and processed versions.
14. Generate thumbnail.
15. Update gallery.
16. Synchronise asynchronously.

Implement features progressively.

Prioritise:

- Reliable image capture.
- Correct colour management.
- Fast processing.
- Memory safety.
- Non-destructive editing.
- Original file preservation.

Advanced features:

- HDR.
- Multi-frame noise reduction.
- Night photography.
- Exposure bracketing.
- Highlight and shadow recovery.
- RAW development.
- Sharpening.
- Lens correction where possible.
- Chromatic aberration correction where possible.

Do not advertise a computational photography feature until it is implemented and tested.

---

# 8. FILM SIMULATION SYSTEM

Build a powerful creative film engine inspired by analog photography and creative camera applications.

Preserve and improve valuable profiles from the existing repository.

Support:

- Film grain.
- Halation.
- Bloom.
- Light leaks.
- Vignette.
- Colour shifts.
- Film curves.
- Highlight roll-off.
- Shadow tint.
- Date stamps.
- Aspect ratio effects.
- Chromatic effects where appropriate.

Create film profile categories:

- Analog
- Vintage
- Cinematic
- Disposable Camera
- Retro
- Black and White
- Experimental
- Natural

Every film profile must have a configurable definition.

Use a shared JSON-based profile schema across Android and web.

A profile should define:

- Profile identifier.
- Name.
- Category.
- Colour transforms.
- Tone curves.
- Grain parameters.
- Halation parameters.
- Vignette.
- Bloom.
- Light leaks.
- Saturation.
- Contrast.
- Highlight behaviour.
- Shadow behaviour.
- Optional LUT references.
- Default strength.
- Supported processing stages.

Android and PWA rendering may use different implementations, but the intended visual appearance must be consistent.

Create reference images and automated visual regression tests.

The user must be able to:

- Preview films live.
- Change intensity.
- Save favourites.
- Compare before/after.
- Apply a film to an existing photograph.
- Save custom variations.
- Build a personal collection.

Avoid destructive edits.

---

# 9. PERMISSION EXPERIENCE — REQUEST ONCE, RESPECT FOREVER

Permission handling is a critical product requirement.

Do not bombard the user with repeated permission dialogs.

Design a permission manager that requests permissions contextually.

## Android permissions

Request only what is necessary.

Examples:

- Camera permission when the user first enters the camera.
- Microphone permission only when the user activates video recording with audio.
- Notification permission only when notifications are actually useful.
- Location permission only when the user explicitly enables location metadata.

Do not request every permission at startup.

## Permission rules

1. Explain why a permission is needed before requesting it.
2. Request it at the moment the user uses the feature.
3. Record the user's permission flow state.
4. Do not automatically prompt again after a denial.
5. If denied, show a non-intrusive explanation and a Settings shortcut.
6. If permanently denied, direct the user to system settings.
7. Do not repeatedly request permission after every launch.
8. Do not request background location.
9. Do not request broad file-system access when system photo pickers or MediaStore are sufficient.
10. Do not request contacts or unrelated permissions.

The app must gracefully handle unavailable permissions.

Never claim that Android permission grants are permanent: users and Android can revoke permissions later.

For PWA platforms, browser permissions are controlled by the browser. Do not promise a once-for-all permanent grant. Remember user preferences, avoid unnecessary permission requests, and explain when Safari or another browser requires permission again.

---

# 10. GALLERY AND PHOTO MANAGEMENT

Create a premium gallery.

Features:

- Grid view.
- Large preview.
- Albums.
- Favourites.
- Recently captured.
- Film profile filters.
- Search.
- Sort.
- Metadata.
- EXIF information.
- Original image access.
- Edited version access.
- Compare versions.
- Export.
- Delete.
- Cloud sync status.

Keep original captures.

Use a non-destructive editing model with edit recipes.

Never silently overwrite an original photograph.

Support local-first operation.

Android:

- Room database.
- MediaStore.
- Efficient thumbnail generation.
- WorkManager background sync.

Web:

- IndexedDB.
- Cache API.
- Service Worker.
- Background retry when available.

Implement conflict handling and reliable sync.

---

# 11. BACKEND AND SYNCHRONISATION

Inspect the existing backend before modifying it.

Keep the backend platform-neutral.

Create a stable API contract shared by Android, iOS PWA, and desktop PWA.

Support:

- User accounts.
- Device management.
- Authentication.
- Photo metadata.
- Uploads.
- Downloads.
- Album management.
- Film profile definitions.
- User settings.
- Sync status.
- Deletion.
- Storage quotas.

Security requirements:

- Do not trust client-generated UUIDs as authentication.
- Use secure authentication tokens.
- Store refresh tokens securely.
- Hash server-side stored credentials where appropriate.
- Validate all uploads.
- Limit file size.
- Limit request size.
- Rate limit API endpoints.
- Protect against duplicate uploads.
- Use ownership checks for every photo operation.
- Add audit logging for sensitive operations.
- Never expose storage credentials in frontend code.

Support:

- Offline-first usage.
- Retryable uploads.
- Resumable uploads where appropriate.
- Idempotency.
- Conflict resolution.
- Failed-upload recovery.
- Background sync.

The camera must work without forcing the user to create an account.

---

# 12. USER EXPERIENCE AND DESIGN SYSTEM

Create a premium photography-focused interface.

Visual direction:

- Dark camera interface.
- Minimal visual clutter.
- Large camera preview.
- Excellent typography.
- Smooth transitions.
- Subtle haptics on Android.
- Clean settings panels.
- Premium film-inspired details.
- High contrast and accessibility.
- Consistent visual identity.

Avoid generic dashboard templates.

## Android navigation

Primary navigation should prioritise:

1. Camera
2. Gallery
3. Films / Creative modes
4. Settings

The camera should remain the centre of the application.

## Onboarding

Keep onboarding short.

Suggested sequence:

1. Brand introduction.
2. Short camera explanation.
3. Enter camera.
4. Request camera permission contextually.
5. Optional feature discovery.

Do not force registration before the first capture.

---

# 13. DEVICE CAPABILITY INTELLIGENCE

Create a capability abstraction layer.

Android capability detection:

- Camera2 hardware level.
- RAW support.
- Sensor size where available.
- Manual exposure.
- Manual focus.
- ISO range.
- Shutter range.
- Physical cameras.
- Focal lengths.
- Flash.
- Resolution.
- Supported output formats.

Browser capability detection:

- MediaDevices.
- getUserMedia.
- Facing modes.
- Supported video constraints.
- Camera device enumeration when permitted.
- Image capture support where available.
- WebGL2.
- WebGPU.
- IndexedDB.
- Storage quota.
- PWA installation capabilities.

Generate a capability report for debugging.

Do not assume that all Android phones or all iPhones support identical features.

Create graceful fallbacks for low-end devices.

---

# 14. GITHUB REPOSITORY STRUCTURE

Reorganise the project into a clean monorepo where practical.

Suggested structure:

```text
/
├── apps/
│   ├── android-native/
│   ├── web/
│   └── backend/
│
├── packages/
│   ├── shared-types/
│   ├── film-profiles/
│   ├── api-client/
│   ├── design-tokens/
│   └── image-reference-tests/
│
├── docs/
│   ├── REPOSITORY_AUDIT.md
│   ├── ARCHITECTURE.md
│   ├── ANDROID_CAMERA.md
│   ├── IOS_PWA.md
│   ├── DESKTOP_PWA.md
│   ├── PERMISSIONS.md
│   ├── API.md
│   ├── SECURITY.md
│   ├── RELEASE.md
│   └── DEVICE_COMPATIBILITY.md
│
├── .github/
│   ├── workflows/
│   ├── ISSUE_TEMPLATE/
│   └── PULL_REQUEST_TEMPLATE.md
│
├── scripts/
├── tests/
└── README.md
```

Adapt this structure to the existing repository rather than moving everything blindly.

---

# 15. GITHUB ACTIONS — COMPLETE CI/CD

Create a production-quality GitHub Actions pipeline.

The pipeline must be automated, reproducible, and secure.

## Workflow 1: Pull request validation

File:

`.github/workflows/ci.yml`

Run on:

- Pull requests.
- Pushes to development branches.

Tasks:

- Checkout repository.
- Install required SDKs.
- Cache Gradle dependencies.
- Install Node dependencies.
- Validate TypeScript.
- Run ESLint.
- Run frontend unit tests.
- Run Android unit tests.
- Run Kotlin lint.
- Run backend tests.
- Validate film profile schemas.
- Validate API contracts.
- Build web application.
- Build Android debug APK.
- Upload test reports.
- Upload debug build artifacts when appropriate.

Fail the workflow when mandatory tests fail.

## Workflow 2: Android release build

File:

`.github/workflows/android-release.yml`

Trigger:

- Version tags such as `v1.0.0`.
- Manual workflow dispatch.

Tasks:

1. Checkout.
2. Install JDK.
3. Configure Android SDK.
4. Restore Gradle cache.
5. Decode release keystore from GitHub Secrets.
6. Configure signing credentials.
7. Run tests.
8. Build release APK.
9. Build release AAB.
10. Verify signing.
11. Generate checksums.
12. Upload APK and AAB artifacts.
13. Generate release notes.
14. Create GitHub Release.

---

# NEON ORCHESTRATOR — MULTI-AGENT EXECUTION DIRECTIVE

You are operating inside Antigravity using Neon Orchestrator.

You must manage this project as a coordinated multi-agent engineering organisation.

Do not treat the entire project as one independent coding task.

## 1. ORCHESTRATOR RESPONSIBILITIES

The orchestrator owns:

- Global architecture.
- Repository audit.
- Task decomposition.
- Agent assignment.
- Dependency management.
- Shared interface definitions.
- Integration.
- Conflict resolution.
- Build verification.
- Release approval.
- Progress tracking.

The orchestrator must understand the complete architecture before delegating implementation.

Do not allow agents to independently redesign the architecture.

## 2. AGENT ROLES

Create specialised agents with clearly separated responsibilities.

### Agent A — Android Native Camera

Owns:

- Native Android application.
- Kotlin.
- Jetpack Compose.
- CameraX.
- Camera2.
- RAW/DNG.
- Professional controls.
- Permission management.
- Android gallery.
- Android storage.
- Android-specific tests.

Primary directory: apps/android-native/

### Agent B — Web and PWA

Owns:

- React.
- TypeScript.
- Vite.
- iPhone PWA.
- Desktop PWA.
- Browser camera.
- WebGL.
- Responsive UI.
- IndexedDB.
- Service workers.
- Browser-specific tests.

Primary directory: apps/web/

### Agent C — Imaging and Film Engine

Owns:

- Film profile definitions.
- Shared image-processing specifications.
- Colour transformations.
- LUTs.
- Grain.
- Halation.
- Bloom.
- Vignettes.
- Light leaks.
- Visual reference images.
- Image quality regression tests.

Primary directories:
- packages/film-profiles/
- packages/image-reference-tests/

Coordinate native and browser implementations without forcing them to use incompatible processing architectures.

### Agent D — Backend and Data

Owns:

- API.
- Authentication.
- Database.
- Photo metadata.
- Uploads.
- Cloud storage integration.
- Synchronisation.
- Conflict resolution.
- Backend tests.

Primary directory: apps/backend/

### Agent E — DevOps and GitHub Automation

Owns:

- GitHub Actions.
- Gradle build automation.
- Android APK/AAB generation.
- PWA builds.
- Deployment workflows.
- Dependency scanning.
- Release automation.
- Build artifacts.
- Changelogs.

Primary directories:
- .github/
- scripts/
- deployment configuration.

### Agent F — QA and Security

Owns:

- Test strategy.
- Integration testing.
- Security audits.
- Permission testing.
- API authorisation testing.
- Device compatibility.
- Performance profiling.
- Release verification.

QA must independently verify implementation rather than relying on implementation agents' claims.

## 3. FILE OWNERSHIP AND INTEGRATION RULES

Every agent must have explicit directory ownership.

Do not allow multiple agents to edit the same source files simultaneously.

Shared files require orchestrator approval.

Before implementation begins:

1. Define shared interfaces.
2. Define package boundaries.
3. Define API contracts.
4. Define film profile schema.
5. Define database ownership.
6. Define integration checkpoints.

Agents must communicate interface changes before implementing them.

Never silently change shared interfaces.

If a conflict occurs, the orchestrator decides the final architecture and assigns the required correction.

## 4. EXECUTION ORDER

Use parallel work only where dependencies permit.

### Stage 1 — Architecture

Orchestrator audits repository and defines interfaces.

QA reviews the proposed architecture.

No large-scale implementation before this stage is complete.

### Stage 2 — Foundation

Backend, Android, PWA, imaging, and DevOps agents establish their project foundations.

The orchestrator integrates them.

### Stage 3 — Camera implementation

Android agent implements the native camera.

Imaging agent defines the shared film profile format and reference outputs.

PWA agent implements the browser camera independently.

### Stage 4 — Advanced features

Android professional controls, computational photography, RAW, and configurable layouts.

PWA film effects, photo editor, desktop studio, and import/export.

Backend synchronisation and account features.

### Stage 5 — Integration

Integrate all modules.

Run contract tests, integration tests, security checks, and production builds.

### Stage 6 — Release

DevOps generates release artifacts.

QA verifies release candidates.

The orchestrator approves release only after mandatory quality gates pass.

## 5. AGENT COMMUNICATION

Each agent must maintain a short progress report containing:

- Assigned task.
- Files modified.
- Completed features.
- Tests executed.
- Tests passed or failed.
- Known issues.
- Dependencies.
- Blockers.
- Next tasks.

The orchestrator must maintain:

- ROADMAP.md
- FEATURE_STATUS.md
- ARCHITECTURE.md
- docs/AGENT_OWNERSHIP.md
- docs/INTEGRATION_STATUS.md

Update these documents as implementation progresses.

## 6. QUALITY GATES

No agent can independently mark a feature production-ready.

A feature is complete only when:

1. Implementation exists.
2. Relevant tests pass.
3. Integration succeeds.
4. Documentation is updated.
5. No unresolved critical issue remains.
6. QA verifies the expected behaviour.

A successful build does not prove that a camera feature works on real hardware.

Physical-device verification is mandatory for hardware-dependent functionality.

## 7. RESOURCE MANAGEMENT

Avoid spawning unnecessary agents.

Do not let agents duplicate repository audits or run competing builds.

Use parallel implementation for independent modules.

Use sequential execution for shared architecture, database migrations, integration, and releases.

Do not allow multiple agents to run destructive Git operations or push competing commits.

The orchestrator is responsible for final Git history and integration.

## 8. FINAL RULE

Operate as an engineering organisation, not a code-generation swarm.

Optimise for correctness, compatibility, maintainability, image quality, and reliable releases.

If an agent encounters a hardware or operating-system limitation, it must report it instead of implementing fake functionality.

Never sacrifice architectural consistency for parallel execution speed.

---

## Additional Repository Directives

- Preserve the master prompt in markdown (`docs/MASTER_BUILD_PROMPT.md`).
- Push to public repository `Destroyerved/awwcam-master` (no private CI minute cost).
- Push to collaborator repository `harsheellhu/Awwcam` `main` branch as well.
