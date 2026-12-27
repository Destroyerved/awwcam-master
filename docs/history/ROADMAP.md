# Awwcam Ecosystem Roadmap

## Milestone Overview

| Stage | Scope | Status |
| --- | --- | --- |
| **Stage 0** | Public CI repository (`Destroyerved/awwcam-master`), collaborator target (`harsheellhu/Awwcam`), master prompt archive ([`docs/MASTER_BUILD_PROMPT.md`](docs/MASTER_BUILD_PROMPT.md)) | **Completed** |
| **Stage 1** | Repository audit, monorepo restructure (`apps/`, `packages/`), shared TypeScript/Zod contracts, design tokens, API client | **Completed** |
| **Stage 2** | Shared Film Engine (18 profiles / 8 categories + deterministic visual regression), Security-Hardened Auth/Sync Backend, GitHub Actions CI/CD | **Completed** |
| **Stage 3** | Native Kotlin/Compose/CameraX/Camera2 Android Camera + iPhone Touch PWA + Desktop 3-Pane Photography Studio | **Completed** |
| **Stage 4** | Advanced Computational Photography (MFNR, HDR bracketing, RAW/DNG), Configurable Expert RAW Control Panel, Desktop Batch Editing & EXIF | **Completed** |
| **Stage 5** | Cross-Platform API Contract Tests, Film/Design Token Parity Tests, Security Audit Suite, QA Remediation, Complete Ecosystem Documentation | **Completed** |
| **Stage 6** | Full Quality Gates, Remote GitHub Actions CI Verification, Dual Push (`awwcam-master` & `harsheellhu/Awwcam`) | **Completed / Active Release Verification** |

---

## Post-2.0.0 Physical Hardware & Evolution Track

1. **Physical Device Hardware Verification Matrix** ([`docs/DEVICE_COMPATIBILITY.md`](docs/DEVICE_COMPATIBILITY.md)):
   - Pixel (`LEVEL_3` / `RAW_SENSOR` `DngCreator` + OES GLES3 orientation + HDR/MFNR).
   - Samsung Galaxy multi-camera (`ULTRA_WIDE` / `WIDE` / `TELEPHOTO` physical switching + optical zoom stops).
   - Entry-level `LEGACY` / `LIMITED` Android handsets (honest `AUTO` control locking + CPU reference fallback).
   - Physical iPhone/iPad Safari (iOS 17/18/19) Add-to-Home-Screen fullscreen PWA, offline mode, and Web Share to Apple Photos.
2. **Future Enhancements**:
   - Optional Vulkan compute filter pipeline for high-megapixel RAW sensors on Android.
   - Upgrade `zod` v3 → v4 across workspaces once breaking schema migrations are scheduled.
