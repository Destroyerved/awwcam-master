import { useEffect, useState, type FC } from 'react';
import type { ExifMetadata } from '@awwcam/shared-types';
import type { PhotoMetadata } from '../../types/gallery';
import { photoRepository } from '../../storage/photoRepository';
import { useGalleryStore } from '../../stores/galleryStore';

export interface ExifMetadataPanelProps {
  photo: PhotoMetadata | null;
  stripGps: boolean;
  onToggleStripGps: (strip: boolean) => void;
}

export const ExifMetadataPanel: FC<ExifMetadataPanelProps> = ({
  photo,
  stripGps,
  onToggleStripGps,
}) => {
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    const exif = photo?.exifMetadata;
    setTitle(exif?.title ?? '');
    setCaption(exif?.caption ?? '');
    setTagsText((exif?.tags ?? []).join(', '));
    setSavedMsg(null);
  }, [photo?.id, photo?.exifMetadata]);

  if (!photo) {
    return (
      <div className="p-3 border border-white/10 bg-black/40 font-mono text-[9px] text-gray-500 uppercase text-center">
        SELECT A PHOTO TO VIEW OR EDIT EXIF METADATA
      </div>
    );
  }

  const exif: ExifMetadata = photo.exifMetadata ?? {};

  const handleSaveMetadata = async () => {
    setSaving(true);
    setSavedMsg(null);
    const parsedTags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 32);

    const nextExif: ExifMetadata = {
      ...exif,
      title: title.trim() || undefined,
      caption: caption.trim() || undefined,
      tags: parsedTags,
      gpsStripped: stripGps,
    };

    try {
      await photoRepository.updatePhotoMetadata(photo.id, nextExif);
      useGalleryStore.getState().updatePhotoExifInStore(photo.id, nextExif);
      setSavedMsg('Metadata saved to IndexedDB.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="exif-metadata-panel"
      className="p-3 border border-white/10 bg-black/50 space-y-3"
    >
      <div className="flex items-center justify-between border-b border-white/10 pb-2">
        <h4 className="font-mono text-[9.5px] font-bold tracking-widest uppercase text-gray-200">
          EXIF &amp; METADATA EDITOR
        </h4>
        <span className="font-mono text-[8px] text-gray-400">
          {photo.width}×{photo.height}
        </span>
      </div>

      {/* Camera / Exposure Telemetry */}
      <div className="grid grid-cols-2 gap-1.5 font-mono text-[8.5px]">
        <div className="p-1.5 bg-black/40 border border-white/5">
          <div className="text-gray-500 uppercase">Camera</div>
          <div className="text-gray-200 truncate">
            {[exif.make, exif.model].filter(Boolean).join(' ') || photo.digicamProfile || 'Awwcam'}
          </div>
        </div>
        <div className="p-1.5 bg-black/40 border border-white/5">
          <div className="text-gray-500 uppercase">Lens</div>
          <div className="text-gray-200 truncate">{exif.lensModel || 'Fixed / Browser'}</div>
        </div>
        <div className="p-1.5 bg-black/40 border border-white/5">
          <div className="text-gray-500 uppercase">Exposure</div>
          <div className="text-amber-300 truncate">
            {[
              exif.shutterSpeedDisplay,
              exif.apertureFNumber ? `f/${exif.apertureFNumber}` : null,
              exif.iso ? `ISO ${exif.iso}` : null,
            ]
              .filter(Boolean)
              .join(' · ') || 'Auto'}
          </div>
        </div>
        <div className="p-1.5 bg-black/40 border border-white/5">
          <div className="text-gray-500 uppercase">Focal Length</div>
          <div className="text-gray-200 truncate">
            {exif.focalLengthMm ? `${exif.focalLengthMm}mm` : photo.aspectRatio}
          </div>
        </div>
      </div>

      {/* GPS Privacy Strip Toggle */}
      <div className="flex items-center justify-between p-2 border border-white/10 bg-black/40">
        <div>
          <div className="font-mono text-[9px] text-gray-200 font-bold uppercase">
            GPS PRIVACY STRIP
          </div>
          <div className="font-mono text-[8px] text-gray-400">
            {exif.hasGpsData
              ? 'Original contains GPS EXIF — strip before export/sync'
              : 'Strip location & camera EXIF headers on export'}
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={stripGps}
          onClick={() => onToggleStripGps(!stripGps)}
          data-testid="exif-strip-gps-toggle"
          className={`px-2 py-1 font-mono text-[8.5px] uppercase font-bold border cursor-pointer ${
            stripGps
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
              : 'bg-neutral-900 text-gray-400 border-white/10'
          }`}
        >
          {stripGps ? 'STRIP ON' : 'KEEP EXIF'}
        </button>
      </div>

      {/* Editable Title, Caption, Tags */}
      <div className="space-y-2">
        <div className="space-y-1">
          <label className="font-mono text-[8.5px] uppercase text-gray-400">Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Untitled frame..."
            data-testid="exif-title-input"
            className="w-full bg-black border border-white/15 px-2 py-1 font-mono text-[10px] text-white outline-none focus:border-[#E8492A]"
          />
        </div>

        <div className="space-y-1">
          <label className="font-mono text-[8.5px] uppercase text-gray-400">Caption</label>
          <textarea
            rows={2}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Field notes, film stock, lighting..."
            data-testid="exif-caption-input"
            className="w-full bg-black border border-white/15 px-2 py-1 font-mono text-[10px] text-white outline-none focus:border-[#E8492A] resize-none"
          />
        </div>

        <div className="space-y-1">
          <label className="font-mono text-[8.5px] uppercase text-gray-400">
            Tags (comma separated)
          </label>
          <input
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="street, 35mm, dusk"
            data-testid="exif-tags-input"
            className="w-full bg-black border border-white/15 px-2 py-1 font-mono text-[10px] text-white outline-none focus:border-[#E8492A]"
          />
        </div>

        <button
          type="button"
          onClick={() => void handleSaveMetadata()}
          disabled={saving}
          data-testid="exif-save-btn"
          className="w-full py-1.5 bg-white text-black font-mono text-[9.5px] font-bold uppercase tracking-wider hover:bg-gray-200 cursor-pointer disabled:opacity-50"
        >
          {saving ? 'SAVING…' : 'SAVE METADATA'}
        </button>

        {savedMsg && (
          <p className="font-mono text-[9px] text-emerald-300 text-center">{savedMsg}</p>
        )}
      </div>
    </div>
  );
};
