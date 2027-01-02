import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import type { EditRecipe } from '@awwcam/shared-types';
import { useGalleryStore, mapStoredRecordToPhotoMetadata } from '../../stores/galleryStore';
import { useUIStore } from '../../stores/uiStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { useFilterStore } from '../../stores/filterStore';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';
import { photoRepository } from '../../storage/photoRepository';
import { albumRepository } from '../../storage/albumRepository';
import { useCameraStream } from '../../hooks/useCameraStream';
import { useStudioShortcuts } from '../../hooks/useStudioShortcuts';
import { captureFrame } from '../../capture/capturePipeline';
import { frameName, redevelopPhoto, stampOfPhoto } from '../../capture/redevelopPhoto';
import { withCameraPaper } from '../../frames/cameraPaper';
import { DEFAULT_FRAME_SETTINGS } from '../../frames/frameRegistry';
import { DATE_STAMP_AMBER } from '../../utils/dateStamp';
import { getFilterById } from '../../filters/registry';
import { getTintById, getPaletteById } from '../../filters/tints';
import { applyAdjustments } from '../../filters/applyAdjustments';
import { DEFAULT_ADJUSTMENT_VALUES } from '../../types/filter';
import type { HistogramData } from '../../utils/histogram';
import { webPermissionManager } from '../../permissions/webPermissionManager';
import { DragDropImportZone } from './DragDropImportZone';
import { HistogramPanel } from './HistogramPanel';
import { FilmSimulationPanel } from './FilmSimulationPanel';
import { BatchEditPanel } from './BatchEditPanel';
import { ExifMetadataPanel } from './ExifMetadataPanel';
import { ExportControlsPanel } from './ExportControlsPanel';
import { lookTitle } from '../../digicams/looks';
import { StudioStageCanvas, type StudioZoomMode } from './StudioStageCanvas';
import { ShortcutCheatsheetModal } from './ShortcutCheatsheetModal';
import { CapabilityDiagnosticsModal } from '../diagnostics/CapabilityDiagnosticsModal';
import { AuthSyncModal } from '../auth/AuthSyncModal';
import { isCloudSyncEnabled } from '../../services/api/syncConfig';

type InspectorTab = 'film' | 'batch' | 'exif' | 'export';

const DEFAULT_CROP: NonNullable<EditRecipe['crop']> = {
  x: 0,
  y: 0,
  width: 1,
  height: 1,
  rotationDegrees: 0,
};

const CROP_PRESETS: ReadonlyArray<{ label: string; ratio: number | null }> = [
  { label: 'Full', ratio: null },
  { label: '1:1', ratio: 1 },
  { label: '4:3', ratio: 4 / 3 },
  { label: '3:2', ratio: 3 / 2 },
  { label: '16:9', ratio: 16 / 9 },
  { label: '4:5', ratio: 4 / 5 },
  { label: '2.39:1', ratio: 2.39 },
];

export const DesktopStudioWorkspace: FC = () => {
  const {
    photoMetadataList,
    setPhotoMetadataList,
    albums,
    setAlbums,
    addPhoto,
    togglePhotoFavoriteInStore,
    updatePhoto,
  } = useGalleryStore();
  const {
    desktopWorkspaceMode,
    setDesktopWorkspaceMode,
    studioSelectedPhotoId,
    setStudioSelectedPhotoId,
    isShortcutHelpOpen,
    setShortcutHelpOpen,
    toggleShortcutHelp,
    isDiagnosticsOpen,
    setDiagnosticsOpen,
    isAuthModalOpen,
    setAuthModalOpen,
  } = useUIStore();
  const { activeDigicamId, activeDigicam, digicamSettings, setActiveDigicamId, cameraPaper } =
    useDigicamStore();
  const {
    activeFilterId,
    activePhotoModeId,
    activeTintId,
    activePaletteId,
    tintIntensity,
    paletteStrength,
    customTint,
    customPalette,
    adjustmentOverrides,
  } = useFilterStore();
  const { activeColorTreatment, monochromeSettings, duotoneSettings } =
    useColorTreatmentStore();

  const [isLiveWebcamEnabled, setIsLiveWebcamEnabled] = useState(false);
  const {
    stream: webcamStream,
    status: webcamStatus,
    devices: webcamDevices,
    activeDeviceId,
    retry: retryWebcam,
    switchDevice,
    stopStream,
  } = useCameraStream({
    enabled: isLiveWebcamEnabled,
    contextualPrePrompt: true,
  });

  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('film');
  const [activeAlbumFilter, setActiveAlbumFilter] = useState<'all' | 'favorites' | string>('all');
  const [selectedFilmstripIds, setSelectedFilmstripIds] = useState<string[]>([]);
  const [newAlbumName, setNewAlbumName] = useState('');
  const [showBeforeAfter, setShowBeforeAfter] = useState(false);
  const [showZebraClipping, setShowZebraClipping] = useState(false);
  const [zoomMode, setZoomMode] = useState<StudioZoomMode>('fit');
  const [crop, setCrop] = useState<NonNullable<EditRecipe['crop']>>(DEFAULT_CROP);
  const [stripGps, setStripGps] = useState(true);
  const [histogram, setHistogram] = useState<HistogramData | null>(null);
  const [activePhotoBlobs, setActivePhotoBlobs] = useState<{
    blob: Blob | null;
    rawBlob: Blob | null;
  }>({ blob: null, rawBlob: null });
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});
  const [studioStatusMsg, setStudioStatusMsg] = useState<string | null>(null);
  const [renderTick, setRenderTick] = useState(0);

  const liveCaptureVideoRef = useRef<HTMLVideoElement>(null);

  // Hydrate library & albums on Studio mount
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      photoRepository.getAllPhotoMetadata(),
      albumRepository.listAlbums().catch(() => []),
    ]).then(([records, albumRecords]) => {
      if (cancelled) return;
      const mapped = records.map((r) => mapStoredRecordToPhotoMetadata(r));
      setPhotoMetadataList(mapped);
      setAlbums(albumRecords);
      if (!studioSelectedPhotoId && mapped.length > 0) {
        setStudioSelectedPhotoId(mapped[0].id);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Attach webcam stream to hidden video for spacebar/button capture
  useEffect(() => {
    const vid = liveCaptureVideoRef.current;
    if (!vid) return;
    if (webcamStream) {
      vid.srcObject = webcamStream;
      void vid.play?.().catch(() => {});
    } else {
      vid.srcObject = null;
    }
  }, [webcamStream]);

  // Manage filmstrip thumbnail Object URLs cleanly
  useEffect(() => {
    const nextUrls: Record<string, string> = {};
    for (const p of photoMetadataList) {
      const b = p.thumbnailBlob || p.fullBlob;
      if (b) {
        try {
          const safe =
            b instanceof Blob
              ? b
              : new Blob([b as BlobPart], { type: (b as { type?: string }).type || 'image/jpeg' });
          nextUrls[p.id] = URL.createObjectURL(safe);
        } catch {
          // Ignore invalid blob
        }
      }
    }
    setThumbUrls(nextUrls);
    return () => {
      Object.values(nextUrls).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [photoMetadataList]);

  const activePhoto = useMemo(() => {
    return (
      photoMetadataList.find((p) => p.id === studioSelectedPhotoId) ||
      photoMetadataList[0] ||
      null
    );
  }, [photoMetadataList, studioSelectedPhotoId]);

  // Load full binary blobs for active photo
  useEffect(() => {
    if (!activePhoto?.id) {
      setActivePhotoBlobs({ blob: null, rawBlob: null });
      return;
    }
    let cancelled = false;
    photoRepository.getPhoto(activePhoto.id).then((record) => {
      if (cancelled) return;
      if (record) {
        setActivePhotoBlobs({
          blob: record.blob,
          rawBlob: record.rawBlob ?? record.blob,
        });
        if (record.editRecipe?.crop) {
          setCrop(record.editRecipe.crop);
        } else {
          setCrop(DEFAULT_CROP);
        }
      } else {
        setActivePhotoBlobs({
          blob: activePhoto.fullBlob || activePhoto.thumbnailBlob || null,
          rawBlob: activePhoto.rawBlob || activePhoto.fullBlob || null,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activePhoto?.id]);

  const visibleFilmstrip = useMemo(() => {
    if (activeAlbumFilter === 'all') return photoMetadataList;
    if (activeAlbumFilter === 'favorites') {
      return photoMetadataList.filter((p) => p.isFavorite);
    }
    const album = albums.find((a) => a.id === activeAlbumFilter);
    return photoMetadataList.filter(
      (p) => p.albumIds?.includes(activeAlbumFilter) || album?.photoIds.includes(p.id)
    );
  }, [photoMetadataList, activeAlbumFilter, albums]);

  const notifyStatus = (msg: string) => {
    setStudioStatusMsg(msg);
    setTimeout(() => setStudioStatusMsg(null), 2500);
  };

  const handleToggleFavoriteActive = async () => {
    if (!activePhoto) return;
    const nextFav = await photoRepository.toggleFavorite(activePhoto.id);
    togglePhotoFavoriteInStore(activePhoto.id, nextFav);
    notifyStatus(nextFav ? 'Added to favorites' : 'Removed from favorites');
  };

  const handleWebcamCapture = async () => {
    const vid = liveCaptureVideoRef.current;
    if (!vid || !webcamStream || webcamStatus !== 'ready') return;

    const activeFilter = getFilterById(activeFilterId);
    const activeTone = getTintById(activeTintId, customTint);
    const activePalette = getPaletteById(activePaletteId, customPalette);
    const toneParams = applyAdjustments(
      activeFilter,
      adjustmentOverrides,
      activeTone,
      tintIntensity,
      activePalette,
      paletteStrength,
      {
        type: activeColorTreatment,
        monochrome: monochromeSettings,
        duotone: duotoneSettings,
      }
    );

    const captured = await captureFrame(
      vid,
      '4:3',
      toneParams,
      undefined,
      activePhotoModeId,
      undefined,
      false,
      activeDigicamId,
      digicamSettings,
      undefined,
      'maximum',
      withCameraPaper(DEFAULT_FRAME_SETTINGS, activeDigicam, cameraPaper),
      activeDigicam.name,
      activeDigicam?.id === activeDigicamId ? activeDigicam : undefined
    );

    const saved = await photoRepository.savePhoto({
      blob: captured.framedBlob ?? captured.blob,
      rawBlob: captured.rawBlob,
      filterId: activeFilterId,
      filterName: activeFilter.label,
      adjustments: { ...DEFAULT_ADJUSTMENT_VALUES, ...adjustmentOverrides },
      aspectRatio: '4:3',
      width: captured.framedWidth ?? captured.width,
      height: captured.framedHeight ?? captured.height,
      filename: captured.filename,
      frameStyle: frameName(captured.frameId ?? 'none'),
      digicamProfile: activeDigicam.name,
      filmProfileId: activeDigicam.id,
      photoMode: activePhotoModeId,
      editRecipe: {
        schemaVersion: 1,
        filmProfileId: activeDigicam.id,
        filmStrength: digicamSettings.filmStrength ?? activeDigicam.defaultStrength ?? 1,
        filterId: activeFilterId,
        photoMode: activePhotoModeId,
        paletteId: activePaletteId,
        aspectRatio: '4:3',
        frameStyle: captured.frameId ?? 'none',
        adjustments: { ...adjustmentOverrides },
        mirrorSelfie: false,
        ...(captured.stampedAt
          ? { dateStamp: { enabled: true, format: 'date_only' as const, color: activeDigicam.camera?.stampColor ?? DATE_STAMP_AMBER } }
          : {}),
      },
    });

    addPhoto(mapStoredRecordToPhotoMetadata(saved));
    setStudioSelectedPhotoId(saved.id);
    setIsLiveWebcamEnabled(false);
    stopStream();
    notifyStatus('Photo taken');
  };

  const handleSaveRecipeToPhoto = async () => {
    if (!activePhoto) return;
    const sourceBlob = activePhotoBlobs.rawBlob || activePhotoBlobs.blob;
    if (!sourceBlob) return;

    const activeFilter = getFilterById(activeFilterId);
    const activeTone = getTintById(activeTintId, customTint);
    const activePalette = getPaletteById(activePaletteId, customPalette);
    const toneParams = applyAdjustments(
      activeFilter,
      adjustmentOverrides,
      activeTone,
      tintIntensity,
      activePalette,
      paletteStrength,
      {
        type: activeColorTreatment,
        monochrome: monochromeSettings,
        duotone: duotoneSettings,
      }
    );

    const safeSource =
      sourceBlob instanceof Blob
        ? sourceBlob
        : new Blob([sourceBlob as BlobPart], {
            type: (sourceBlob as { type?: string }).type || 'image/jpeg',
          });
    const url = URL.createObjectURL(safeSource);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = url;
      });
      const developed = await redevelopPhoto(img, activePhoto, {
        toneParams,
        photoModeId: activePhotoModeId,
        profile: activeDigicam,
        settings: digicamSettings,
        cameraPaper,
      });

      const updated = await photoRepository.updatePhotoRecipe(activePhoto.id, {
        blob: developed.blob,
        width: developed.width,
        height: developed.height,
        frameStyle: developed.frameStyle,
        filterId: activeFilterId,
        filterName: activeFilter.label,
        digicamProfile: activeDigicam.name,
        filmProfileId: activeDigicam.id,
        adjustments: { ...adjustmentOverrides },
        editRecipe: {
          schemaVersion: 1,
          filmProfileId: activeDigicam.id,
          filmStrength: digicamSettings.filmStrength ?? activeDigicam.defaultStrength ?? 1,
          filterId: activeFilterId,
          photoMode: activePhotoModeId,
          paletteId: activePaletteId,
          aspectRatio: activePhoto.aspectRatio,
          frameStyle: developed.frameId,
          ...(activePhoto.editRecipe?.dateStamp ? { dateStamp: activePhoto.editRecipe.dateStamp } : {}),
          adjustments: { ...adjustmentOverrides },
          crop,
          mirrorSelfie: false,
        },
      });
      if (updated) {
        updatePhoto(activePhoto.id, mapStoredRecordToPhotoMetadata(updated));
        setActivePhotoBlobs({ blob: updated.blob, rawBlob: updated.rawBlob ?? updated.blob });
        notifyStatus('Saved. You can still change it later.');
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const applyCropPreset = (targetRatio: number | null) => {
    if (!targetRatio || !activePhoto) {
      setCrop(DEFAULT_CROP);
      return;
    }
    const photoRatio = activePhoto.width / Math.max(1, activePhoto.height);
    if (photoRatio > targetRatio) {
      const w = targetRatio / photoRatio;
      setCrop({
        x: (1 - w) / 2,
        y: 0,
        width: w,
        height: 1,
        rotationDegrees: crop.rotationDegrees,
      });
    } else {
      const h = photoRatio / targetRatio;
      setCrop({
        x: 0,
        y: (1 - h) / 2,
        width: 1,
        height: h,
        rotationDegrees: crop.rotationDegrees,
      });
    }
  };

  const handleCreateAlbum = async () => {
    const trimmed = newAlbumName.trim();
    if (!trimmed) return;
    const created = await albumRepository.createAlbum({
      name: trimmed,
      photoIds: selectedFilmstripIds,
    });
    setAlbums([created, ...albums]);
    setNewAlbumName('');
    setActiveAlbumFilter(created.id);
    notifyStatus(`Album "${created.name}" created`);
  };

  const handleAssignToAlbum = async (albumId: string) => {
    if (!albumId || selectedFilmstripIds.length === 0) return;
    const updated = await albumRepository.addPhotosToAlbum(albumId, selectedFilmstripIds);
    if (updated) {
      setAlbums(albums.map((a) => (a.id === albumId ? updated : a)));
      notifyStatus(`Added ${selectedFilmstripIds.length} photo(s) to ${updated.name}`);
    }
  };

  const toggleSelectFilmstrip = (id: string) => {
    setSelectedFilmstripIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Global Studio Shortcuts
  useStudioShortcuts({
    enabled: desktopWorkspaceMode === 'studio',
    onCapture: () => {
      if (isLiveWebcamEnabled && webcamStatus === 'ready') {
        void handleWebcamCapture();
      }
    },
    onModeCamera: () => setDesktopWorkspaceMode('camera'),
    onModeStudio: () => setDesktopWorkspaceMode('studio'),
    onModeGallery: () => setDesktopWorkspaceMode('gallery'),
    onToggleFavorite: () => void handleToggleFavoriteActive(),
    onToggleBeforeAfter: () => setShowBeforeAfter((v) => !v),
    onSelectProfileByIndex: (id) => setActiveDigicamId(id),
    onToggleHelp: toggleShortcutHelp,
    onEscape: () => {
      if (isShortcutHelpOpen) setShortcutHelpOpen(false);
      else if (isDiagnosticsOpen) setDiagnosticsOpen(false);
      else if (isAuthModalOpen) setAuthModalOpen(false);
    },
  });

  return (
    <div
      data-testid="desktop-studio-workspace"
      className="fixed inset-0 z-20 bg-background text-foreground flex flex-col overflow-hidden select-none"
    >
      <video ref={liveCaptureVideoRef} muted playsInline className="hidden" />

      {/* ── TOP STUDIO WORKSPACE BAR ── */}
      <header className="h-12 border-b border-white/10 bg-background px-4 flex items-center justify-between shrink-0 gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-bold">awwcam</span>
          </div>

          {/* Mode Switcher: CAMERA | STUDIO | GALLERY */}
          <div
            role="tablist"
            aria-label="Desktop Workspace Mode"
            className="flex items-center rounded-full bg-gray-900 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={false}
              data-testid="mode-switch-camera"
              onClick={() => setDesktopWorkspaceMode('camera')}
              className="px-2.5 py-1 text-xs text-gray-400 hover:text-white cursor-pointer"
            >
              Camera
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={true}
              data-testid="mode-switch-studio"
              onClick={() => setDesktopWorkspaceMode('studio')}
              className="px-2.5 py-1 rounded-full bg-blush text-xs font-bold text-ink cursor-pointer"
            >
              Studio
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={false}
              data-testid="mode-switch-gallery"
              onClick={() => setDesktopWorkspaceMode('gallery')}
              className="px-2.5 py-1 text-xs text-gray-400 hover:text-white cursor-pointer"
            >
              Gallery
            </button>
          </div>
        </div>

        {/* Center Stage Quick Toolbar */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowBeforeAfter((v) => !v)}
            data-testid="studio-before-after-btn"
            aria-pressed={showBeforeAfter}
            className={`px-2.5 py-1 text-xs border cursor-pointer ${
 showBeforeAfter
 ? 'bg-blush text-ink border-blush font-bold'
 : 'border-white/15 text-gray-300 hover:text-white'
 } rounded-xl`}
          >
            Before and after
          </button>

          {/* Crop Presets */}
          <div className="flex items-center rounded-full bg-gray-900 px-1">
            {CROP_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyCropPreset(preset.ratio)}
                className="px-1.5 py-1 text-xs text-gray-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Zoom Toggle */}
          <div className="flex items-center rounded-full bg-gray-900 px-1">
            {(['fit', '100', '200'] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoomMode(z)}
                data-testid={`studio-zoom-${z}`}
                className={`px-2 py-1 text-xs cursor-pointer ${
 zoomMode === z ? 'bg-blush text-ink font-bold' : 'text-gray-400 hover:text-white'
 }`}
              >
                {z === 'fit' ? 'Fit' : `${z}%`}
              </button>
            ))}
          </div>

          {activePhoto && !isLiveWebcamEnabled && (
            <>
              <button
                type="button"
                onClick={() => void handleToggleFavoriteActive()}
                data-testid="studio-favorite-btn"
                className={`px-2 py-1 text-xs border cursor-pointer ${
 activePhoto.isFavorite
 ? 'bg-accent/20 border-accent text-blush font-bold'
 : 'border-white/15 text-gray-300 hover:text-white'
 } rounded-xl`}
              >
                {activePhoto.isFavorite ? '★ Fave' : '☆ Fave'}
              </button>
              <button
                type="button"
                onClick={() => void handleSaveRecipeToPhoto()}
                data-testid="studio-save-recipe-btn"
                className="cursor-pointer rounded-full bg-accent-deep px-3 py-1.5 text-xs font-bold text-white hover:brightness-110"
              >
                Save edit
              </button>
            </>
          )}
        </div>

        {/* Right System Actions */}
        <div className="flex items-center gap-1.5">
          {studioStatusMsg && (
            <span className="text-xs text-emerald-300 px-2">{studioStatusMsg}</span>
          )}
          <button
            type="button"
            onClick={() => setDiagnosticsOpen(true)}
            data-testid="studio-diagnostics-btn"
            className="px-2 py-1 border border-white/15 text-xs text-gray-300 hover:text-white cursor-pointer rounded-xl"
          >
            Device check
          </button>
          {isCloudSyncEnabled() && (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              data-testid="studio-auth-btn"
              className="px-2 py-1 border border-white/15 text-xs text-gray-300 hover:text-white cursor-pointer rounded-xl"
            >
              Sync
            </button>
          )}
          <button
            type="button"
            onClick={toggleShortcutHelp}
            data-testid="studio-shortcuts-btn"
            aria-label="Keyboard Shortcuts Help"
            className="w-7 h-7 flex items-center justify-center border border-white/15 text-xs text-gray-300 hover:text-white cursor-pointer"
          >
            ?
          </button>
        </div>
      </header>

      {/* ── 3-PANE STUDIO BODY ── */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* ── PANE 1: LEFT RAIL (Webcam Dock + Import + Albums + Filmstrip) ── */}
        <aside
          data-testid="studio-left-rail"
          className="w-72 border-r border-white/10 bg-background flex flex-col hide-scrollbar min-h-0 shrink-0 space-y-4 overflow-y-auto p-3"
        >
          {/* Webcam Live Capture Dock */}
          <div className="p-2.5 border border-white/10 bg-black/50 space-y-2 rounded-xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-300">
                Webcam
              </span>
              <button
                type="button"
                onClick={() => {
                  if (isLiveWebcamEnabled) {
                    setIsLiveWebcamEnabled(false);
                    stopStream();
                  } else {
                    webPermissionManager.markExplained();
                    setIsLiveWebcamEnabled(true);
                  }
                }}
                data-testid="studio-webcam-toggle-btn"
                className={`px-2 py-0.5 text-xs border cursor-pointer ${
 isLiveWebcamEnabled
 ? 'bg-accent-deep text-white border-accent-deep font-bold'
 : 'border-white/15 text-gray-300 hover:text-white'
 } rounded-xl`}
              >
                {isLiveWebcamEnabled ? 'Turn off' : 'Turn on'}
              </button>
            </div>

            {!isLiveWebcamEnabled ? (
              <p className="text-xs text-gray-500 leading-snug">
                Take photos here, with the space bar.
              </p>
            ) : webcamStatus === 'ready' ? (
              <div className="space-y-2">
                {webcamDevices.length > 0 && (
                  <select
                    value={activeDeviceId || ''}
                    onChange={(e) => void switchDevice(e.target.value)}
                    aria-label="Select webcam device"
                    className="w-full bg-black border border-white/15 px-2 py-1 text-xs text-white outline-none rounded-xl"
                  >
                    {webcamDevices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => void handleWebcamCapture()}
                  data-testid="studio-webcam-capture-btn"
                  className="w-full py-1.5 bg-foreground text-black text-xs font-bold hover:bg-white cursor-pointer"
                >
                  Take photo (Space)
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <p className="text-xs text-blush">
                  {webcamStatus === 'denied'
                    ? webPermissionManager.getGuidanceText('denied')
                    : 'Waiting for webcam permission…'}
                </p>
                {webcamStatus !== 'requesting' && (
                  <button
                    type="button"
                    onClick={retryWebcam}
                    className="px-2 py-1 border border-white/15 text-xs text-white cursor-pointer rounded-xl"
                  >
                    Allow camera
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Drag & Drop Photo Importer */}
          <DragDropImportZone
            activeAlbumId={
              activeAlbumFilter !== 'all' && activeAlbumFilter !== 'favorites'
                ? activeAlbumFilter
                : null
            }
            filmProfileId={activeDigicamId}
            onImported={(res) => {
              if (res.imported.length > 0) {
                setStudioSelectedPhotoId(res.imported[0].id);
                setIsLiveWebcamEnabled(false);
              }
            }}
          />

          {/* Albums Sidebar */}
          <div className="space-y-2 border-t border-white/10 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-300">
                Albums
              </span>
              <span className="text-xs text-gray-500">{albums.length}</span>
            </div>

            <div className="space-y-1">
              {[
                { id: 'all', label: `All photos (${photoMetadataList.length})` },
                {
                  id: 'favorites',
                  label: `★ Favorites (${photoMetadataList.filter((p) => p.isFavorite).length})`,
                },
                ...albums.map((a) => ({
                  id: a.id,
                  label: `${a.name} (${a.photoIds.length})`,
                })),
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveAlbumFilter(item.id)}
                  className={`w-full px-2 py-1 text-left text-xs border truncate cursor-pointer ${
 activeAlbumFilter === item.id
 ? 'bg-white/15 border-white/30 text-white font-bold'
 : 'bg-black/30 border-white/5 text-gray-400 hover:text-white'
 } rounded-xl`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <input
                type="text"
                value={newAlbumName}
                onChange={(e) => setNewAlbumName(e.target.value)}
                placeholder="New album..."
                className="flex-1 min-w-0 bg-black border border-white/15 px-2 py-1 text-xs text-white outline-none rounded-xl"
              />
              <button
                type="button"
                onClick={() => void handleCreateAlbum()}
                className="px-2 py-1 bg-white/10 hover:bg-white/20 border border-white/15 text-xs text-white cursor-pointer rounded-xl"
              >
                +
              </button>
            </div>

            {selectedFilmstripIds.length > 0 && albums.length > 0 && (
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) {
                    void handleAssignToAlbum(e.target.value);
                    e.target.value = '';
                  }
                }}
                aria-label="Add selected photos to album"
                className="w-full bg-black border border-accent px-2 py-1 text-xs text-blush outline-none rounded-xl"
              >
                <option value="">+ Add {selectedFilmstripIds.length} selected to album…</option>
                {albums.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Filmstrip with Multi-Select Checkboxes */}
          <div className="space-y-2 border-t border-white/10 pt-3 flex-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-300">
                Photos ({visibleFilmstrip.length})
              </span>
              <div className="flex items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSelectedFilmstripIds(visibleFilmstrip.map((p) => p.id))}
                  className="text-gray-400 hover:text-white cursor-pointer"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedFilmstripIds([])}
                  className="text-gray-500 hover:text-white cursor-pointer"
                >
                  None
                </button>
              </div>
            </div>

            <div data-testid="studio-filmstrip" className="grid grid-cols-2 gap-1.5">
              {visibleFilmstrip.map((photo) => {
                const isActive = activePhoto?.id === photo.id && !isLiveWebcamEnabled;
                const isChecked = selectedFilmstripIds.includes(photo.id);
                return (
                  <div
                    key={photo.id}
                    className={`relative overflow-hidden rounded-xl border-2 bg-neutral-900 ${
 isActive ? 'border-accent' : 'border-transparent'
 }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setIsLiveWebcamEnabled(false);
                        setStudioSelectedPhotoId(photo.id);
                      }}
                      data-testid={`studio-filmstrip-item-${photo.id}`}
                      className="block aspect-square w-full cursor-pointer rounded-none"
                    >
                      {thumbUrls[photo.id] ? (
                        <img
                          src={thumbUrls[photo.id]}
                          alt={photo.exifMetadata?.title || photo.id}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[11px] text-gray-500">
                          {photo.aspectRatio}
                        </div>
                      )}
                    </button>

                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleSelectFilmstrip(photo.id)}
                      aria-label={`Select ${photo.id} for batch edit`}
                      data-testid={`studio-batch-checkbox-${photo.id}`}
                      className="absolute top-1 left-1 w-3.5 h-3.5 cursor-pointer"
                    />
                    {photo.isFavorite && (
                      <span className="absolute top-1 right-1 text-xs text-blush pointer-events-none">
                        ★
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* ── PANE 2: CENTER STAGE ── */}
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden bg-background">
          <div className="flex-1 min-h-0">
            <StudioStageCanvas
              sourceBlob={activePhotoBlobs.blob}
              rawBlob={activePhotoBlobs.rawBlob}
              stampedAt={activePhoto ? stampOfPhoto(activePhoto) : undefined}
              liveStream={webcamStream}
              isLivePreview={isLiveWebcamEnabled && webcamStatus === 'ready'}
              showBeforeAfter={showBeforeAfter}
              showZebraClipping={showZebraClipping}
              zoomMode={zoomMode}
              crop={crop}
              onHistogramChange={setHistogram}
              onRenderTick={renderTick}
            />
          </div>

          {/* Crop Rotation Micro-Bar */}
          <div className="h-9 border-t border-white/10 bg-background px-4 flex items-center justify-between text-xs text-gray-400 shrink-0">
            <div>
              {activePhoto
                ? [activePhoto.exifMetadata?.title, `${activePhoto.width}×${activePhoto.height}`, lookTitle(activePhoto.digicamProfile || activeDigicam.name)].filter(Boolean).join(' · ')
                : 'No photo yet'}
            </div>
            <div className="flex items-center gap-2">
              <span className="">Straighten</span>
              <input
                type="range"
                min={-15}
                max={15}
                step={0.5}
                value={crop.rotationDegrees}
                onChange={(e) =>
                  setCrop((prev) => ({
                    ...prev,
                    rotationDegrees: parseFloat(e.target.value),
                  }))
                }
                aria-label="Straighten rotation degrees"
                className="w-28 cursor-pointer h-7"
              />
              <span className="text-blush tabular-nums w-10 text-right">
                {crop.rotationDegrees > 0 ? `+${crop.rotationDegrees}°` : `${crop.rotationDegrees}°`}
              </span>
            </div>
          </div>
        </main>

        {/* ── PANE 3: RIGHT INSPECTOR ── */}
        <aside
          data-testid="studio-right-inspector"
          className="w-80 xl:w-96 border-l border-white/10 bg-background flex flex-col min-h-0 shrink-0"
        >
          {/* Real-time RGB + Luminance Histogram */}
          <div className="p-3 border-b border-white/10 shrink-0">
            <HistogramPanel
              histogram={histogram}
              showZebraClipping={showZebraClipping}
              onToggleZebraClipping={() => setShowZebraClipping((v) => !v)}
            />
          </div>

          {/* Inspector Section Tabs */}
          <div
            role="tablist"
            aria-label="Studio Inspector Tabs"
            className="grid shrink-0 grid-cols-4 border-b border-white/10"
          >
            {([
              ['film', 'Look'],
              ['batch', selectedFilmstripIds.length ? `Several (${selectedFilmstripIds.length})` : 'Several'],
              ['exif', 'Info'],
              ['export', 'Export'],
            ] as const).map(([tabId, label]) => (
              <button
                key={tabId}
                type="button"
                role="tab"
                aria-selected={inspectorTab === tabId}
                data-testid={`studio-tab-${tabId}`}
                onClick={() => setInspectorTab(tabId)}
                className={`cursor-pointer rounded-none border-b-2 py-2.5 text-sm ${
 inspectorTab === tabId
 ? 'border-accent text-white font-bold bg-white/5'
 : 'border-transparent text-gray-400 hover:text-white'
 }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-4 hide-scrollbar">
            {inspectorTab === 'film' && (
              <FilmSimulationPanel onRecipeChanged={() => setRenderTick((t) => t + 1)} />
            )}

            {inspectorTab === 'batch' && (
              <BatchEditPanel
                selectedPhotoIds={selectedFilmstripIds}
                onClearSelection={() => setSelectedFilmstripIds([])}
                onBatchComplete={(count) => notifyStatus(`Changed ${count} ${count === 1 ? 'photo' : 'photos'}`)}
              />
            )}

            {inspectorTab === 'exif' && (
              <ExifMetadataPanel
                photo={activePhoto}
                stripGps={stripGps}
                onToggleStripGps={setStripGps}
              />
            )}

            {inspectorTab === 'export' && (
              <ExportControlsPanel
                photo={activePhoto}
                stripGps={stripGps}
                crop={crop}
              />
            )}
          </div>
        </aside>
      </div>

      <ShortcutCheatsheetModal
        isOpen={isShortcutHelpOpen}
        onClose={() => setShortcutHelpOpen(false)}
      />
      <CapabilityDiagnosticsModal
        isOpen={isDiagnosticsOpen}
        onClose={() => setDiagnosticsOpen(false)}
        stream={webcamStream}
      />
      <AuthSyncModal isOpen={isAuthModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
};
