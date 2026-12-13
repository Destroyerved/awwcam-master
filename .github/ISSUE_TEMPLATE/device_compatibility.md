---
name: Device Compatibility Report
about: Report Camera2 HAL, Safari Web API, or WebGL2/WebGPU behavior on a physical device
title: '[Device] '
labels: ['compatibility']
assignees: []
---

## Device & Runtime Details
- **Manufacturer & Model:** (e.g., Samsung Galaxy S24 Ultra, Pixel 7a, iPhone 14)
- **OS / Browser Version:** (e.g., Android 14 / API 34, iOS 18.1 Safari)
- **Awwcam Platform & Version:** (Native Android APK / iOS Home Screen PWA / Desktop PWA)

## Hardware & Capability Detection
- **Camera2 Hardware Level (Android):** (`LEGACY` / `LIMITED` / `FULL` / `LEVEL_3` / `Unknown`)
- **Browser Graphics Backend (Web):** (`WebGL2` / `WebGPU` / `Canvas2D fallback`)
- **Physical Lenses Detected:** (Ultra-wide / Wide / Telephoto / Macro / Front)

## Feature Matrix Observed
- [ ] Live viewfinder preview renders smoothly without flicker or aspect distortion
- [ ] Front / rear camera switching works reliably
- [ ] Tap-to-focus / AE-AF lock works as reported
- [ ] RAW / DNG or HEIF capture matches reported capability (Android)
- [ ] Film shader parity matches expected colors, grain, halation, and bloom
- [ ] Export / Save to MediaStore (`Pictures/Awwcam`) or iOS Photos succeeds
- [ ] Permission flow respects denials without looping dialogs

## Capability Report Output
Paste the exported Capability Report JSON/text from Settings → Capability Report (redact any personal paths if needed):
```text

```

## Notes & Visual Comparison
Describe any unexpected clipping, color shift, orientation mismatch, or sensor constraint.
