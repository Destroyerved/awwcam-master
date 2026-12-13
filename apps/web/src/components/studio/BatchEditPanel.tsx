import { useState, type FC } from 'react';
import { useDigicamStore } from '../../stores/digicamStore';
import { useFilterStore } from '../../stores/filterStore';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';
import { useGalleryStore, mapStoredRecordToPhotoMetadata } from '../../stores/galleryStore';
import { getFilterById } from '../../filters/registry';
import { getTintById, getPaletteById } from '../../filters/tints';
import { applyAdjustments } from '../../filters/applyAdjustments';
import { reprocessFrame } from '../../capture/capturePipeline';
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
  const { activeDigicamId, activeDigicam, digicamSettings } = useDigicamStore();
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
          const newBlob = await reprocessFrame(
            source,
            record.width || 1920,
            record.height || 1080,
            toneParams,
            activePhotoModeId,
            undefined,
            activeDigicamId,
            digicamSettings,
            activeDigicam?.id === activeDigicamId ? activeDigicam : undefined
          );

          const updated = await photoRepository.updatePhotoRecipe(id, {
            blob: newBlob,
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
              frameStyle: record.frameStyle || 'none',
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
    setMessage(`Applied ${activeDigicam.name} + current recipe to ${updatedCount} photo(s).`);
    onBatchComplete?.(updatedCount);
  };

  return (
    <div
      data-testid="batch-edit-panel"
      className="p-3 border border-white/10 bg-black/50 space-y-3"
    >
      <div className="flex items-center justify-between border-b border-white/10 pb-2">
        <div>
          <h4 className="font-mono text-[9.5px] font-bold tracking-widest uppercase text-gray-200">
            BATCH RECIPE APPLY
          </h4>
          <p className="font-mono text-[8.5px] text-gray-400">
            Non-destructive: raw originals stay preserved
          </p>
        </div>
        <span className="font-mono text-[10px] font-bold text-[#E8492A]">
          {selectedPhotoIds.length} SELECTED
        </span>
      </div>

      <div className="p-2 border border-white/5 bg-black/40 font-mono text-[9px] text-gray-300 space-y-1">
        <div>
          <span className="text-gray-500">ACTIVE STOCK:</span>{' '}
          <span className="text-white font-bold">{activeDigicam.name}</span>
        </div>
        <div>
          <span className="text-gray-500">LOOK:</span>{' '}
          <span className="text-gray-200 uppercase">{activeFilterId}</span>
          {' · '}
          <span className="text-gray-500">STRENGTH:</span>{' '}
          <span className="text-amber-300">
            {Math.round((digicamSettings.filmStrength ?? activeDigicam.defaultStrength ?? 1) * 100)}%
          </span>
        </div>
      </div>

      {progress && isApplying && (
        <div className="space-y-1">
          <div className="w-full h-1.5 bg-neutral-900 overflow-hidden">
            <div
              className="h-full bg-[#E8492A] transition-all"
              style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }}
            />
          </div>
          <p className="font-mono text-[8.5px] text-gray-400 uppercase">
            PROCESSING {progress.done} / {progress.total}…
          </p>
        </div>
      )}

      {message && (
        <p data-testid="batch-edit-status" className="font-mono text-[9px] text-emerald-300">
          {message}
        </p>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void handleBatchApply()}
          disabled={selectedPhotoIds.length === 0 || isApplying}
          data-testid="batch-apply-btn"
          className="flex-1 py-2 bg-[#E8492A] hover:bg-[#f05638] text-white font-mono text-[9.5px] font-bold uppercase tracking-wider cursor-pointer disabled:opacity-40"
        >
          {isApplying ? 'APPLYING RECIPE…' : `APPLY TO ${selectedPhotoIds.length} PHOTO(S)`}
        </button>

        {selectedPhotoIds.length > 0 && (
          <button
            type="button"
            onClick={onClearSelection}
            disabled={isApplying}
            className="px-2.5 py-2 border border-white/15 font-mono text-[9px] uppercase text-gray-300 hover:text-white cursor-pointer"
          >
            CLEAR
          </button>
        )}
      </div>
    </div>
  );
};
