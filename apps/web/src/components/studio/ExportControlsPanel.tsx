import { useEffect, useState, type FC } from 'react';
import type { EditRecipe } from '@awwcam/shared-types';
import type { PhotoMetadata } from '../../types/gallery';
import {
  exportStudioImage,
  type ExportImageFormat,
} from '../../capture/capturePipeline';
import { savedFrame } from '../../frames/cameraPaper';
import { frameAfterEdit, stampOfPhoto } from '../../capture/redevelopPhoto';
import { photoRepository } from '../../storage/photoRepository';
import { useDigicamStore } from '../../stores/digicamStore';
import { useFilterStore } from '../../stores/filterStore';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';
import { useFrameStore } from '../../stores/frameStore';
import { getFilterById } from '../../filters/registry';
import { getTintById, getPaletteById } from '../../filters/tints';
import { applyAdjustments } from '../../filters/applyAdjustments';
import { savePhotoToDevice } from '../../utils/fileSaver';

export interface ExportControlsPanelProps {
  photo: PhotoMetadata | null;
  stripGps: boolean;
  crop?: EditRecipe['crop'];
}

export const ExportControlsPanel: FC<ExportControlsPanelProps> = ({
  photo,
  stripGps,
  crop,
}) => {
  const [format, setFormat] = useState<ExportImageFormat>('image/jpeg');
  const [quality, setQuality] = useState(0.92);
  const [maxEdge, setMaxEdge] = useState<number>(0);
  const [sourceType, setSourceType] = useState<'edited' | 'original'>('edited');
  const [includeFrame, setIncludeFrame] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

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
  const pickedFrame = useFrameStore((state) => state.settings);
  const cameraPaper = useDigicamStore((state) => state.cameraPaper);

  // A photo that is on paper or in a frame keeps it, unless you switch it off
  const isFramed = Boolean(photo) && savedFrame(photo?.frameStyle).frameId !== 'none';
  useEffect(() => setIncludeFrame(isFramed), [photo?.id, isFramed]);

  if (!photo) {
    return (
      <div className="p-3 border border-white/10 bg-black/40 text-xs text-gray-500 text-center rounded-xl">
        Pick a photo to export it
      </div>
    );
  }

  const handleExport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setFeedback(null);

    try {
      const record = await photoRepository.getPhoto(photo.id);
      const sourceBlob = record?.blob || photo.fullBlob || photo.thumbnailBlob;
      if (!sourceBlob) {
        setFeedback('This photo could not be opened.');
        return;
      }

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

      // Your own frame if you picked one, or else what belongs on this photo
      const frameSettings =
        pickedFrame.frameId !== 'none' ? pickedFrame : frameAfterEdit(photo, activeDigicam, cameraPaper);

      const exported = await exportStudioImage({
        sourceBlob,
        rawBlob: record?.rawBlob || photo.rawBlob,
        sourceType,
        format,
        quality,
        maxEdge,
        includeFrame,
        stripGps,
        width: record?.width || photo.width,
        height: record?.height || photo.height,
        toneParams,
        photoModeId: activePhotoModeId,
        digicamId: activeDigicamId,
        digicamSettings,
        digicamProfileOverride:
          activeDigicam?.id === activeDigicamId ? activeDigicam : undefined,
        frameSettings,
        activeDigicamName: activeDigicam.name,
        crop,
        stampedAt: stampOfPhoto(photo),
      });

      const baseName = (record?.filename || `awwcam-${photo.id}`)
        .replace(/\.[^.]+$/, '')
        .slice(0, 80);
      const suffix = sourceType === 'original' ? '_original' : includeFrame ? '_framed' : '_studio';
      const outFilename = `${baseName}${suffix}.${exported.extension}`;

      const saveRes = await savePhotoToDevice({
        blob: exported.blob,
        filename: outFilename,
        title: outFilename,
      });

      setFeedback(
        saveRes.success
          ? `Exported ${outFilename} (${exported.width}×${exported.height})`
          : 'Not saved. Try it again.'
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      data-testid="export-controls-panel"
      className="p-3 border border-white/10 bg-black/50 space-y-3 rounded-xl"
    >
      <div className="border-b border-white/10 pb-2">
        <h4 className="text-xs font-bold text-gray-200">
          Export
        </h4>
        <p className="text-xs text-gray-400">
          {stripGps ? 'Without your location' : 'With your location, if the photo has it'}
        </p>
      </div>

      {/* Format */}
      <div className="space-y-1">
        <span className="text-xs text-gray-400">Format</span>
        <div className="grid grid-cols-3 gap-1">
          {([
            ['image/jpeg', 'JPEG'],
            ['image/png', 'PNG'],
            ['image/webp', 'WebP'],
          ] as const).map(([fmt, label]) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setFormat(fmt)}
              data-testid={`export-format-${label.toLowerCase()}`}
              className={`py-1 text-xs border cursor-pointer ${
 format === fmt
 ? 'bg-blush text-ink border-blush font-bold'
 : 'bg-black/40 text-gray-400 border-white/10 hover:text-white'
 } rounded-xl`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Quality */}
      {format !== 'image/png' && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-gray-400">Quality</span>
            <span className="text-blush font-bold">{Math.round(quality * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={1.0}
            step={0.02}
            value={quality}
            onChange={(e) => setQuality(parseFloat(e.target.value))}
            data-testid="export-quality-slider"
            className="w-full cursor-pointer h-7"
          />
        </div>
      )}

      {/* Size */}
      <div className="space-y-1">
        <span className="text-xs text-gray-400">Size</span>
        <select
          value={maxEdge}
          onChange={(e) => setMaxEdge(Number(e.target.value))}
          data-testid="export-max-edge-select"
          className="w-full bg-black border border-white/15 px-2 py-1 text-xs text-white outline-none rounded-xl"
        >
          <option value={0}>Full size</option>
          <option value={4096}>4096 px, for prints</option>
          <option value={2560}>2560 px, for big screens</option>
          <option value={1920}>1920 px, for posting</option>
          <option value={1280}>1280 px, small file</option>
        </select>
      </div>

      {/* Edited vs Original + Framed toggle */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setSourceType(sourceType === 'edited' ? 'original' : 'edited')}
          data-testid="export-source-toggle"
          className="py-1.5 px-2 border border-white/15 bg-black/40 text-xs text-gray-200 hover:border-white/30 cursor-pointer rounded-xl"
        >
          Photo: <span className="text-blush font-bold">{sourceType === 'edited' ? 'Edited' : 'Original'}</span>
        </button>
        <button
          type="button"
          onClick={() => setIncludeFrame((v) => !v)}
          data-testid="export-frame-toggle"
          className="py-1.5 px-2 border border-white/15 bg-black/40 text-xs text-gray-200 hover:border-white/30 cursor-pointer rounded-xl"
        >
          Frame: <span className="text-blush font-bold">{includeFrame ? 'On' : 'Off'}</span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => void handleExport()}
        disabled={isExporting}
        data-testid="export-download-btn"
        className="w-full cursor-pointer rounded-full bg-accent-deep py-2.5 text-sm font-bold text-white hover:brightness-110 disabled:opacity-50"
      >
        {isExporting ? 'Exporting…' : 'Export photo'}
      </button>

      {feedback && (
        <p data-testid="export-feedback" className="text-xs text-emerald-300">
          {feedback}
        </p>
      )}
    </div>
  );
};
