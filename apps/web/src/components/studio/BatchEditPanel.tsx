import { useState, type FC } from 'react';
import { useDigicamStore } from '../../stores/digicamStore';
import { useFilterStore } from '../../stores/filterStore';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';
import { useGalleryStore, mapStoredRecordToPhotoMetadata } from '../../stores/galleryStore';
import { getFilterById } from '../../filters/registry';
import { getTintById, getPaletteById } from '../../filters/tints';
import { applyAdjustments } from '../../filters/applyAdjustments';
import { redevelopPhoto } from '../../capture/redevelopPhoto';
import { lookTitle } from '../../digicams/looks';
import { photoRepository } from '../../storage/photoRepository';

export interface BatchEditPanelProps {
  selectedPhotoIds: string[];
  onClearSelection: () => void;
  onBatchComplete?: (updatedCount: number) => void;
}

export const BatchEditPanel: FC<BatchEditPanelProps> = ({
  selectedPhotoIds,
  onClearSelection,
  onBatchComplete,
}) => {
  const { activeDigicamId, activeDigicam, digicamSettings, cameraPaper } = useDigicamStore();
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

  const [isApplying, setIsApplying] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleBatchApply = async () => {
    if (selectedPhotoIds.length === 0 || isApplying) return;
    setIsApplying(true);
    setProgress({ done: 0, total: selectedPhotoIds.length });
    setMessage(null);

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

    let updatedCount = 0;

    for (let i = 0; i < selectedPhotoIds.length; i++) {
      const id = selectedPhotoIds[i];
      try {
        const record = await photoRepository.getPhoto(id);
        const sourceBlob = record?.rawBlob || record?.blob;
        if (!record || !sourceBlob) continue;

        let source: ImageBitmap | HTMLImageElement;
        let cleanup: () => void = () => {};
        const safeBlob =
          sourceBlob instanceof Blob
            ? sourceBlob
            : new Blob([sourceBlob as BlobPart], {
                type: (sourceBlob as { type?: string }).type || 'image/jpeg',
              });

        if (typeof createImageBitmap === 'function') {
          try {
            const bm = await createImageBitmap(safeBlob);
            source = bm;
            cleanup = () => bm.close?.();
          } catch {
            const url = URL.createObjectURL(safeBlob);
            source = await new Promise<HTMLImageElement>((resolve, reject) => {
              const img = new Image();
              img.onload = () => {
                URL.revokeObjectURL(url);
                resolve(img);
              };
              img.onerror = (e) => {
                URL.revokeObjectURL(url);
                reject(e);
              };
              img.src = url;
            });
          }
        } else {
          const url = URL.createObjectURL(safeBlob);
          source = await new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
              URL.revokeObjectURL(url);
              resolve(img);
            };
            img.onerror = (e) => {
              URL.revokeObjectURL(url);
              reject(e);
            };
            img.src = url;
          });
        }

        try {
          const developed = await redevelopPhoto(source, record, {
            toneParams,
            photoModeId: activePhotoModeId,
            profile: activeDigicam,
            settings: digicamSettings,
            cameraPaper,
          });

          const updated = await photoRepository.updatePhotoRecipe(id, {
            blob: developed.blob,
            width: developed.width,
            height: developed.height,
            frameStyle: developed.frameStyle,
            filterId: activeFilterId,
            filterName: activeFilter.label,
            digicamProfile: activeDigicam.name,
            filmProfileId: activeDigicamId,
            adjustments: { ...adjustmentOverrides },
            editRecipe: {
              schemaVersion: 1,
              filmProfileId: activeDigicamId,
              filmStrength: digicamSettings.filmStrength ?? activeDigicam.defaultStrength ?? 1,
              filterId: activeFilterId,
              photoMode: activePhotoModeId,
              paletteId: activePaletteId,
              aspectRatio: record.aspectRatio,
              frameStyle: developed.frameId,
              ...(record.editRecipe?.dateStamp ? { dateStamp: record.editRecipe.dateStamp } : {}),
              adjustments: { ...adjustmentOverrides },
              mirrorSelfie: false,
            },
          });

          if (updated) {
            useGalleryStore
              .getState()
              .updatePhoto(id, mapStoredRecordToPhotoMetadata(updated));
            updatedCount++;
          }
        } finally {
          cleanup();
        }
      } catch (err) {
        console.warn('[BatchEditPanel] Failed processing photo', id, err);
      }
      setProgress({ done: i + 1, total: selectedPhotoIds.length });
    }

    setIsApplying(false);
    setMessage(`Changed ${updatedCount} ${updatedCount === 1 ? 'photo' : 'photos'}.`);
    onBatchComplete?.(updatedCount);
  };

  return (
    <div
      data-testid="batch-edit-panel"
      className="p-3 border border-white/10 bg-black/50 space-y-3 rounded-xl"
    >
      <div className="flex items-center justify-between border-b border-white/10 pb-2">
        <div>
          <h4 className="text-xs font-bold text-gray-200">
            Edit several photos
          </h4>
          <p className="text-xs text-gray-400">
            Your originals are always kept
          </p>
        </div>
        <span className="text-xs font-bold text-accent">
          {selectedPhotoIds.length} selected
        </span>
      </div>

      <div className="p-2 border border-white/5 bg-black/40 text-xs text-gray-300 space-y-1 rounded-xl">
        <div>
          <span className="text-gray-500">Look:</span>{' '}
          <span className="text-white font-bold">{lookTitle(activeDigicam.name)}</span>
        </div>
        <div>
          <span className="text-gray-500">Filter:</span>{' '}
          <span className="text-gray-200">{getFilterById(activeFilterId).label}</span>
          {' · '}
          <span className="text-gray-500">Strength:</span>{' '}
          <span className="text-blush">
            {Math.round((digicamSettings.filmStrength ?? activeDigicam.defaultStrength ?? 1) * 100)}%
          </span>
        </div>
      </div>

      {progress && isApplying && (
        <div className="space-y-1">
          <div className="w-full h-1.5 bg-neutral-900 overflow-hidden">
            <div
              className="h-full bg-accent transition-all"
              style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }}
            />
          </div>
          <p className="text-xs text-gray-400">
            {progress.done} of {progress.total}
          </p>
        </div>
      )}

      {message && (
        <p data-testid="batch-edit-status" className="text-xs text-emerald-300">
          {message}
        </p>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void handleBatchApply()}
          disabled={selectedPhotoIds.length === 0 || isApplying}
          data-testid="batch-apply-btn"
          className="flex-1 cursor-pointer rounded-full bg-accent-deep py-2.5 text-sm font-bold text-white hover:brightness-110 disabled:opacity-40"
        >
          {isApplying ? 'Applying…' : `Apply to ${selectedPhotoIds.length} ${selectedPhotoIds.length === 1 ? 'photo' : 'photos'}`}
        </button>

        {selectedPhotoIds.length > 0 && (
          <button
            type="button"
            onClick={onClearSelection}
            disabled={isApplying}
            className="px-2.5 py-2 border border-white/15 text-xs text-gray-300 hover:text-white cursor-pointer rounded-xl"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
};
