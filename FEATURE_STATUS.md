# Awwcam Feature Verification Status

> Status Legend:
> - **Implemented & Automated-Test Verified**: Implemented in code and covered by passing automated unit, integration, or regression tests.
> - **Built / Compile Verified (Physical Device Pending)**: Compiled and unit-tested against JVM/Web mocks, but real hardware camera/sensor behavior requires physical device verification.
> - **Planned**: Scheduled in active execution stage.

| Area | Feature | Status | Notes |
| --- | --- | --- | --- |
| **Governance** | Repository Audit & Architecture Docs | **Implemented & Automated-Test Verified** | `docs/REPOSITORY_AUDIT.md`, `docs/ARCHITECTURE.md` |
| **Shared Film Engine** | 18 Profiles / 8 Categories + JSON Schema + Reference Regression | **Planned** | Wave 1 (Agent C) |
| **Backend & Sync** | Scrypt Auth, JWT + Refresh Token Rotation, Ownership Checks, Resumable Uploads, Delta Sync, Albums, Audit Log | **Planned** | Wave 1 (Agent D) |
| **Android Native** | CameraX + Camera2 Capability Inspector + Configurable Control Layout + GLES3 Film Engine + MFNR/HDR/DNG + Room/MediaStore/WorkManager + Contextual Permissions | **Planned** | Wave 2 (Agent A) — hardware controls require physical Android device testing |
| **iPhone PWA** | Safari Full-Screen Camera, Capability-Gated Controls, Import/Export, Offline Service Worker | **Planned** | Wave 2 (Agent B) — iOS Safari runtime requires physical iPhone testing |
| **Desktop Studio PWA** | 3-Pane Studio, Drag & Drop, Batch Edit, RGB Histogram, EXIF Viewer/Editor, Export, Keyboard Shortcuts | **Planned** | Wave 2 (Agent B) |
| **CI/CD** | PR CI (`ci.yml`), Signed Release (`android-release.yml`), PWA Deploy, Security Scan | **Planned** | Wave 1 (Agent E) |
| **QA & Security** | Contract, Film Parity & Security Audit Suites | **Planned** | Wave 3 (Agent F) |
