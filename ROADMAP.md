# Awwcam Ecosystem Roadmap

## Milestone Overview

| Stage | Scope | Status |
| --- | --- | --- |
| **Stage 0** | Public CI repository (`Destroyerved/awwcam-master`), collaborator target (`harsheellhu/Awwcam`), master prompt archive (`docs/MASTER_BUILD_PROMPT.md`) | **Completed** |
| **Stage 1** | Repository audit, monorepo restructure (`apps/`, `packages/`), shared TypeScript/Zod contracts, design tokens, API client | **Completed** |
| **Stage 2** | Shared Film Engine (18 profiles / 8 categories + visual regression), Security-Hardened Auth/Sync Backend, GitHub Actions CI/CD | **Completed** |
| **Stage 3** | Native Kotlin/Compose/CameraX/Camera2 Android Camera + iPhone Touch PWA + Desktop 3-Pane Photography Studio | **In Progress** |
| **Stage 4** | Advanced Computational Photography (MFNR, HDR bracketing, RAW/DNG), Configurable Expert RAW Control Panel, Desktop Batch Editing & EXIF | **In Progress** |
| **Stage 5** | Cross-Platform API Contract Tests, Film Visual Parity Tests, Security Audit, Complete Ecosystem Documentation | **Planned** |
| **Stage 6** | Full Quality Gates, Remote GitHub Actions CI Verification, Dual Push (`awwcam-master` & `harsheellhu/Awwcam`) | **Planned** |

## Post-1.0 Hardware & Field Validation Track
- Physical device calibration matrix across Pixel (LEVEL_3/RAW), Samsung Galaxy (physical telephoto/ultra-wide HAL switching), and mid-range `LIMITED` Android devices.
- Physical iPhone Safari iOS 17/18/19 Add-to-Home-Screen camera & Web Share verification.
- Optional Vulkan GPU compute filter backend benchmarked against OpenGL ES 3.0 on high-megapixel RAW sensors.
