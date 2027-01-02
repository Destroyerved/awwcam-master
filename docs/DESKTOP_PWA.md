# Desktop Photography Studio PWA (`apps/web` — Desktop Experience)

When running on desktop viewports (`viewportWidth >= 1024` and not iOS/iPadOS, resolved by `usePlatformExperience.ts`), Awwcam unlocks a **3-pane Desktop Photography Studio** (`DesktopStudioWorkspace.tsx`) alongside full-screen **Camera** and **Darkroom Gallery** modes.

---

## 1. 3-Pane Photography Studio Architecture

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ TOP BAR: AWWCAM STUDIO │ [CAMERA | STUDIO | GALLERY] │ B/A Wipe │ Crop │ Zoom │ FAV │ SAVE RECIPE │ DIAG │ SYNC │ ?
├──────────────────┬─────────────────────────────────────────┬─────────────────┤
│ LEFT RAIL (288px)│ CENTER STAGE (flex-1)                   │ RIGHT INSPECTOR │
│                  │                                         │  (320–384px)    │
│ • Webcam Tether  │ • WebGL2 / Canvas2D StudioStageCanvas   │ • Live RGB +    │
│   & Device Select│ • Live Webcam or High-Res Photo Preview │   Luma Histogram│
│ • Drag & Drop    │ • Before/After Split Comparison Slider  │ • Zebra Toggle  │
│   Import Zone    │ • Zebra Overexposure Overlay            │ • Tabs:         │
│ • Albums & Rolls │ • Interactive Crop Boundary Preview     │   - FILM        │
│ • Multi-Select   │                                         │   - BATCH (N)   │
│   Filmstrip      │ ── Bottom Micro-Bar: Dimensions +       │   - EXIF        │
│                  │    Straighten (-15°..+15°) ──────────── │   - EXPORT      │
└──────────────────┴─────────────────────────────────────────┴─────────────────┘
```

### Mode Switcher (`uiStore.ts`)
- **CAMERA (`C`)**: Fullscreen live viewfinder with webcam/USB capture, sidebar panels, and hardware track controls.
- **STUDIO (`E`)**: The 3-pane workspace (`DesktopStudioWorkspace`).
- **GALLERY (`G`)**: Full darkroom library view with `"Open in Studio"` deep-link on any photo.

---

## 2. Webcam & Device Selector

- Located in the Left Rail (`WEBCAM TETHER` dock).
- Clicking **ENABLE CAM** invokes `webPermissionManager.markExplained()` and acquires a stream via `useCameraStream({ enabled, contextualPrePrompt: true })`.
- Enumerates all `videoinput` devices (`navigator.mediaDevices.enumerateDevices()`) into a `<select>` dropdown (`switchDevice(deviceId)`), cleanly stopping prior tracks before switching cameras to avoid hardware lock leaks.
- Pressing `Space` or clicking **CAPTURE TO FILMSTRIP (SPACE)** captures the live frame at maximum stream resolution (`captureFrame()`), preserves both `blob` and `rawBlob`, persists to IndexedDB, and loads it directly onto the Studio Stage.

---

## 3. Drag-and-Drop Photo Import

`DragDropImportZone.tsx` + `photoImporter.ts`:
- Accepts dragged files or multi-file selection via **BROWSE LIBRARY**.
- Decodes **JPEG, PNG, WebP** (and browser-supported AVIF/HEIF), extracts JPEG EXIF telemetry (`parseExifFromBlob`), and attaches imported images directly to the currently active album filter if one is selected.
- Detects camera RAW files (`.dng`, `.cr2`, `.cr3`, `.nef`, `.arw`, `.raf`, etc.) and surfaces clear conversion guidance rather than failing silently.

---

## 4. Live Histogram, Zebra Clipping & Before/After Stage

- **Real-Time Histogram (`HistogramPanel.tsx`)**:
  - Samples the rendered stage canvas (`computeHistogramFromCanvas`) into 256 bins for **Red, Green, Blue, and Rec.709 Luminance**.
  - Displays **RGB** overlay or **LUMA** channel modes, plus live `SHADOW CLIP %`, `AVG`, and `HI CLIP %` metrics.
- **Zebra Overexposure Overlay (`StudioStageCanvas.tsx`)**:
  - Toggling **ZEBRA** overlays diagonal Awwcam-orange stripes over pixels with `max(R, G, B) >= 248`.
- **Before / After Wipe (`B`)**:
  - Compares the pristine `rawBlob` against the live graded canvas JPEG render via `BeforeAfterSlider`.
- **Zoom Controls**: Instant stage magnification toggles (`FIT`, `100%`, `200%`).

---

## 5. Film Simulation Panel & Custom Variations

`FilmSimulationPanel.tsx`:
- Has two shelves: the **26 looks** in 8 categories (`DigicamCollectionList`) and the **30 cameras** (`CameraPicker`), each with a favorites filter, and **Custom Film Stock Creator** (`createCustomProfileVariation()`).
- Provides real-time non-destructive sliders for:
  - **Look Overlay** (Mono/Classic/Noir/Soft/Faded/etc.), **Exposure (`-1.0..+1.0 EV`)**, **Contrast (`-50..+50`)**, **Highlights**, **Shadows**, **Blacks**, **Whites**, **Film Bloom (`0..100%`)**, **Vignette (`0..100%`)**, and **Color Treatment** (`none` / `monochrome` / `duotone`).
- Clicking **SAVE RECIPE** re-renders from `rawBlob` (`redevelopPhoto`, which also puts the date and the paper or frame back), updates `EditRecipe` (including `crop`), and writes back to IndexedDB without overwriting the pristine original.

---

## 6. Batch Editing

`BatchEditPanel.tsx`:
- Select multiple filmstrip thumbnails via per-card checkboxes (or `ALL` / `NONE`).
- Applies the currently active **Film Stock**, **Look Overlay**, **Film Strength**, **Color Treatment**, and **Adjustment Overrides** across all selected photos sequentially, rendering from each photo's `rawBlob` so edits remain non-destructive.
- Displays a live progress bar (`PROCESSING i / total`) and updates both IndexedDB and `galleryStore`.

---

## 7. Crop, Aspect Ratio & Straightening

- Top toolbar provides instant normalized crop ratio presets: **`FULL`**, **`1:1`**, **`4:3`**, **`3:2`**, **`16:9`**, **`4:5`**, **`2.39:1`**.
- Stage displays a dimmed-surround crop boundary (`studio-crop-overlay`) stored in `EditRecipe.crop` (`{ x, y, width, height, rotationDegrees }`).
- Bottom stage micro-bar provides a **STRAIGHTEN** slider (`-15°` to `+15°` in `0.5°` steps).

---

## 8. EXIF Viewer/Editor & Privacy Stripping

`ExifMetadataPanel.tsx`:
- Displays extracted camera telemetry (`Camera`, `Lens`, `Exposure` shutter/aperture/ISO, `Focal Length`).
- Allows editing **Title**, **Caption**, and comma-separated **Tags** (up to 32 tags), saved to IndexedDB.
- Includes the **GPS PRIVACY STRIP** switch (`stripGps` default `true`), controlling whether GPS/EXIF headers are stripped on export.

---

## 9. Studio Export Options

`ExportControlsPanel.tsx` + `exportStudioImage()`:
- **Format**: `JPEG`, `PNG`, or `WEBP`.
- **Quality Slider**: `50%`–`100%` (for lossy JPEG/WebP).
- **Max Edge Resolution Cap**: Original Native, `4096px` (4K Print), `2560px` (Studio QHD), `1920px` (HD Web), or `1280px` (Compact).
- **Source**: `edited` (renders current recipe + crop) vs `original` (`rawBlob`).
- **Frame**: Optional photographic frame compositing (`includeFrame`).
- Exports via `savePhotoToDevice()` (`<a download>` on desktop browsers).

---

## 10. Keyboard Shortcuts

Implemented in `apps/web/src/hooks/useStudioShortcuts.ts` and documented in `ShortcutCheatsheetModal.tsx` (automatically ignored inside `<input>`, `<textarea>`, `<select>`, and `contentEditable` elements except `Esc`):

| Key | Action | Context |
| --- | --- | --- |
| `Space` | Capture shutter frame | Camera / Studio Live Webcam |
| `C` | Switch to Camera view | Global Desktop |
| `E` | Switch to Studio Editor | Global Desktop |
| `G` | Toggle Darkroom Gallery | Global Desktop |
| `F` | Toggle Favorite on active photo | Studio / Gallery |
| `B` | Toggle Before / After wipe comparison | Studio / Review |
| `1` – `9` | Quick-select Film / CCD Profile 1–9 | Camera / Studio |
| `?` | Show or hide Keyboard Shortcuts modal | Global Desktop |
| `Esc` | Close active sidebar, drawer, or modal | Global |
