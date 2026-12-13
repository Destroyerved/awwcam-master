import { useState, type FC } from 'react';
import type { EditRecipe } from '@awwcam/shared-types';
import type { PhotoMetadata } from '../../types/gallery';
import {
  exportStudioImage,
  type ExportImageFormat,
} from '../../capture/capturePipeline';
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
  const frameSettings = useFrameStore((state) => state.settings);

  if (!photo) {
    return (
      <div className="p-3 border border-white/10 bg-black/40 font-mono text-[9px] text-gray-500 uppercase text-center">
        SELECT A PHOTO TO CONFIGURE EXPORT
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
        setFeedback('Photo binary not available.');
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
          : 'Export cancelled or failed.'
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
      className="p-3 border border-white/10 bg-black/50 space-y-3"
    >
      <div className="border-b border-white/10 pb-2">
        <h4 className="font-mono text-[9.5px] font-bold tracking-widest uppercase text-gray-200">
          STUDIO EXPORT
        </h4>
        <p className="font-mono text-[8.5px] text-gray-400">
          JPEG / PNG / WebP · Resolution cap · GPS {stripGps ? 'stripped' : 'retained'}
        </p>
      </div>

      {/* Format */}
      <div className="space-y-1">
        <span className="font-mono text-[8.5px] uppercase text-gray-400">Format</span>
        <div className="grid grid-cols-3 gap-1">
          {([
            ['image/jpeg', 'JPEG'],
            ['image/png', 'PNG'],
            ['image/webp', 'WEBP'],
          ] as const).map(([fmt, label]) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setFormat(fmt)}
              data-testid={`export-format-${label.toLowerCase()}`}
              className={`py-1 font-mono text-[9px] uppercase border cursor-pointer ${
                format === fmt
                  ? 'bg-white text-black border-white font-bold'
                  : 'bg-black/40 text-gray-400 border-white/10 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Quality */}
      {format !== 'image/png' && (
        <div className="space-y-1">
          <div className="flex items-center justify-between font-mono text-[9px]">
            <span className="text-gray-400 uppercase">Quality</span>
            <span className="text-[#E8492A] font-bold">{Math.round(quality * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={1.0}
            step={0.02}
            value={quality}
            onChange={(e) => setQuality(parseFloat(e.target.value))}
            data-testid="export-quality-slider"
            className="w-full h-1 bg-neutral-800 rounded appearance-none cursor-pointer accent-[#E8492A]"
          />
        </div>
      )}

      {/* Max Edge */}
      <div className="space-y-1">
        <span className="font-mono text-[8.5px] uppercase text-gray-400">Max Edge</span>
        <select
          value={maxEdge}
          onChange={(e) => setMaxEdge(Number(e.target.value))}
          data-testid="export-max-edge-select"
          className="w-full bg-black border border-white/15 px-2 py-1 font-mono text-[9.5px] text-white outline-none"
        >
          <option value={0}>Original Native Resolution</option>
          <option value={4096}>4096px (4K Print)</option>
          <option value={2560}>2560px (Studio QHD)</option>
          <option value={1920}>1920px (HD Web)</option>
          <option value={1280}>1280px (Compact)</option>
        </select>
      </div>

      {/* Edited vs Original + Framed toggle */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setSourceType(sourceType === 'edited' ? 'original' : 'edited')}
          data-testid="export-source-toggle"
          className="py-1.5 px-2 border border-white/15 bg-black/40 font-mono text-[8.5px] uppercase text-gray-200 hover:border-white/30 cursor-pointer"
        >
          SOURCE: <span className="text-amber-300 font-bold">{sourceType}</span>
        </button>
        <button
          type="button"
          onClick={() => setIncludeFrame((v) => !v)}
          data-testid="export-frame-toggle"
          className="py-1.5 px-2 border border-white/15 bg-black/40 font-mono text-[8.5px] uppercase text-gray-200 hover:border-white/30 cursor-pointer"
        >
          FRAME: <span className="text-cyan-300 font-bold">{includeFrame ? 'ON' : 'OFF'}</span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => void handleExport()}
        disabled={isExporting}
        data-testid="export-download-btn"
        className="w-full py-2 bg-[#F5F5F0] text-black font-mono text-[10px] font-black uppercase tracking-widest hover:bg-white cursor-pointer disabled:opacity-50"
      >
        {isExporting ? 'RENDERING EXPORT…' : 'EXPORT IMAGE'}
      </button>

      {feedback && (
        <p data-testid="export-feedback" className="font-mono text-[9px] text-emerald-300">
          {feedback}
        </p>
      )}
    </div>
  );
};
