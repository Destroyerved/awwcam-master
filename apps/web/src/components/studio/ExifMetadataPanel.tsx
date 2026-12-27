import { useEffect, useState, type FC } from 'react';
import type { ExifMetadata } from '@awwcam/shared-types';
import type { PhotoMetadata } from '../../types/gallery';
import { lookTitle } from '../../digicams/looks';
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
      <div className="p-3 border border-white/10 bg-black/40 text-xs text-gray-500 text-center rounded-xl">
        Pick a photo to see its details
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
      setSavedMsg('Saved');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="exif-metadata-panel"
      className="p-3 border border-white/10 bg-black/50 space-y-3 rounded-xl"
    >
      <div className="flex items-center justify-between border-b border-white/10 pb-2">
        <h4 className="text-xs font-bold text-gray-200">
          About this photo
        </h4>
        <span className="text-[11px] text-gray-400">
          {photo.width}×{photo.height}
        </span>
      </div>

      {/* Camera / Exposure Telemetry */}
      <div className="grid grid-cols-2 gap-1.5 text-xs">
        <div className="p-1.5 bg-black/40 border border-white/5 rounded-xl">
          <div className="text-gray-500">Camera</div>
          <div className="text-gray-200 truncate">
            {[exif.make, exif.model].filter(Boolean).join(' ') || (photo.digicamProfile ? lookTitle(photo.digicamProfile) : 'Awwcam')}
          </div>
        </div>
        <div className="p-1.5 bg-black/40 border border-white/5 rounded-xl">
          <div className="text-gray-500">Lens</div>
          <div className="text-gray-200 truncate">{exif.lensModel || 'Built in'}</div>
        </div>
        <div className="p-1.5 bg-black/40 border border-white/5 rounded-xl">
          <div className="text-gray-500">Exposure</div>
          <div className="text-blush truncate">
            {[
              exif.shutterSpeedDisplay,
              exif.apertureFNumber ? `f/${exif.apertureFNumber}` : null,
              exif.iso ? `ISO ${exif.iso}` : null,
            ]
              .filter(Boolean)
              .join(' · ') || 'Auto'}
          </div>
        </div>
        <div className="p-1.5 bg-black/40 border border-white/5 rounded-xl">
          <div className="text-gray-500">Zoom</div>
          <div className="text-gray-200 truncate">
            {exif.focalLengthMm ? `${exif.focalLengthMm}mm` : photo.aspectRatio}
          </div>
        </div>
      </div>

      {/* GPS Privacy Strip Toggle */}
      <div className="flex items-center justify-between p-2 border border-white/10 bg-black/40 rounded-xl">
        <div>
          <div className="text-xs text-gray-200 font-bold">
            Hide my location
          </div>
          <div className="text-[11px] text-gray-400">
            {exif.hasGpsData
              ? 'This photo knows where it was taken'
              : 'Removes place and camera details when you export'}
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={stripGps}
          onClick={() => onToggleStripGps(!stripGps)}
          data-testid="exif-strip-gps-toggle"
          className={`px-2 py-1 text-xs font-bold border cursor-pointer ${
 stripGps
 ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
 : 'bg-neutral-900 text-gray-400 border-white/10'
 } rounded-xl`}
        >
          {stripGps ? 'On' : 'Off'}
        </button>
      </div>

      {/* Editable Title, Caption, Tags */}
      <div className="space-y-2">
        <div className="space-y-1">
          <label className="text-xs text-gray-400">Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Give it a name"
            data-testid="exif-title-input"
            className="w-full border border-transparent bg-gray-900 px-3 py-2 text-sm text-white outline-none focus:border-accent rounded-xl"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs text-gray-400">Caption</label>
          <textarea
            rows={2}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Say something about it"
            data-testid="exif-caption-input"
            className="w-full border border-transparent bg-gray-900 px-3 py-2 text-sm text-white outline-none focus:border-accent resize-none rounded-xl"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs text-gray-400">
            Tags, with commas between them
          </label>
          <input
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="friends, beach, party"
            data-testid="exif-tags-input"
            className="w-full border border-transparent bg-gray-900 px-3 py-2 text-sm text-white outline-none focus:border-accent rounded-xl"
          />
        </div>

        <button
          type="button"
          onClick={() => void handleSaveMetadata()}
          disabled={saving}
          data-testid="exif-save-btn"
          className="w-full cursor-pointer rounded-full bg-accent-deep py-2.5 text-sm font-bold text-white hover:brightness-110 disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>

        {savedMsg && (
          <p className="text-xs text-emerald-300 text-center">{savedMsg}</p>
        )}
      </div>
    </div>
  );
};
