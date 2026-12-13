# Contextual & Request-Once Permissions Architecture

Across both **Native Android** (`PermissionStateMachine.kt`, `PermissionManager.kt`) and **Web / Safari PWA** (`webPermissionManager.ts`, `PermissionGate.tsx`), Awwcam follows one strict policy:

> **Explain why first, request once in context, never trap the user in a prompt loop, and degrade gracefully if denied or revoked by the OS.**

---

## 1. Permission Inventory & Trigger Points

| Platform | Permission | Context / Trigger | Required for App Launch? | Fallback When Denied / Revoked |
| --- | --- | --- | --- | --- |
| **Android** | `CAMERA` | Entering Camera screen for the first time | **No** | Shows placeholder with `Open Settings`; Gallery, Editor & Settings remain fully usable |
| **Android** | `RECORD_AUDIO` | Starting Video recording for the first time | **No** | Records silent MP4 video (`Movies/Awwcam`) without audio |
| **Android** | `ACCESS_FINE_LOCATION` / `COARSE` | Toggling **"Geotag New Local Photos"** ON in Settings | **No** | Photos save normally without GPS coordinates |
| **Android** | `POST_NOTIFICATIONS` (API 33+) | Enabling optional cloud sync notifications | **No** | Background WorkManager sync runs silently |
| **Web / Safari** | Browser `camera` (`getUserMedia`) | Opening Camera view or clicking **ENABLE CAM** in Studio | **No** | Shows `PermissionGate` with **Use Demo Sensor** (`/?sensor=demo`) and **Import Photo Library** |

---

## 2. State Machine (`PermissionStateMachine.kt` & `webPermissionManager.ts`)

```text
                     ┌────────────────────┐
                     │   NOT_REQUESTED    │
                     └─────────┬──────────┘
                               │ Contextual entry
                               ▼
                   ┌───────────────────────┐
       ┌───────────┤ ShowPrePromptRationale │
       │ "Not Now" └───────────┬───────────┘
       │                       │ "Continue" (marks hasPromptedBefore = true)
       ▼                       ▼
┌─────────────┐       ┌─────────────────┐
│  Dismissed  │       │ Single OS Prompt│
│ (No loop!)  │       └────┬───────┬────┘
└─────────────┘            │       │
               Granted     │       │ Denied
              ┌────────────┘       └────────────┐
              ▼                                 ▼
     ┌─────────────────┐               ┌────────────────────┐
     │     GRANTED     │               │ DENIED /           │
     └────────┬────────┘               │ PERMANENTLY_DENIED │
              │                        └─────────┬──────────┘
              │ OS revocation in Settings        │ User explicitly taps
              ▼                                  │ "Open Settings" / "Try Again"
     ┌─────────────────┐                         │
     │  REVOKED_BY_OS  │─────────────────────────┘
     └─────────────────┘
```

### Key Invariants (Verified by Unit Tests)
1. **Native Android (`PermissionStateMachineTest.kt`)**:
   - `onContextualTrigger(record)` returns `ShowPrePromptRationale` **only** when `!hasPromptedBefore && !rationaleDismissedByUser && !wasGrantedBefore`.
   - After denial, permanent denial, dismissal, or OS revocation, `onContextualTrigger(record)` returns `ShowSettingsGuidance` — **never** automatically re-triggering `ActivityCompat.requestPermissions`.
   - `syncWithOsState()` compares persisted state against `ContextCompat.checkSelfPermission()` on every `onResume()` (`MainActivity.onResume()`) to detect **one-time permission expiry** or **Settings revocation** (`REVOKED_BY_OS`).
2. **Web & iOS Safari (`webPermissionManager.test.ts`)**:
   - `webPermissionManager.shouldAutoRequestCamera()` probes `navigator.permissions.query({ name: 'camera' })` when supported (catching errors cleanly on Safari/Firefox where `camera` permission queries throw).
   - If browser state is `'denied'`, `'prompt'` after previously `'granted'` (revoked), or local storage records `'denied'`/`'revoked'`, `allowAutoRequest` returns `false` so page reloads never spam `getUserMedia()`.
   - `isSafariManaged` detects iOS Safari/WebKit and switches guidance copy to Safari-specific instructions (*"Safari manages permissions per session or site — tap Try Again or check Settings → Safari → Camera"*).

---

## 3. Android Scoped Storage & Legacy Compatibility

- Declared in `AndroidManifest.xml`:
  - `WRITE_EXTERNAL_STORAGE` is strictly bounded with `android:maxSdkVersion="28"` (Android 9 Pie and below).
  - Android 10+ (`API 29+`) writes to `Pictures/Awwcam` and `Movies/Awwcam` via `MediaStore` (`IS_PENDING` atomic commit) with **no storage permission prompt required**.
- `FileProvider` (`${applicationId}.fileprovider`) exposes read-only temporary URIs for sharing photos without broad filesystem access.

---

## 4. Denial & OS Revocation Recovery UX

- **Android Camera Placeholder**: Displays status-specific explanation and an **App Settings** button launching `Settings.ACTION_APPLICATION_DETAILS_SETTINGS` for `app.awwcam.nativecamera`.
- **Android Settings Permissions Dashboard**: Displays live status badges (`GRANTED`, `DENIED`, `PERMANENTLY_DENIED`, `REVOKED_BY_OS`, `NOT_REQUESTED`) for all 4 permissions with one-tap **App Settings** links.
- **Web Permission Gate**: Offers three clear recovery paths:
  1. **Try Again** (explicit manual re-prompt / retry).
  2. **Use Demo Sensor** (synthetic 1080p animated test camera stream for webcams-free desktops or blocked browsers).
  3. **Import Photo Library** (load local JPEG/PNG/WebP/HEIF files directly into Darkroom & Gallery).
