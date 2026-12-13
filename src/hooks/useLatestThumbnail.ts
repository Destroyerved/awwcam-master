import { useEffect, useState } from 'react';
import { useGalleryStore } from '../stores/galleryStore';
import { photoRepository } from '../storage';

/**
 * Object URL for the newest photo's thumbnail, for the shortcut next to the shutter. Uses the
 * gallery list once it is loaded (it updates the moment a shot is saved); before that, reads the
 * newest thumbnail from storage so the last photo shows right after launch.
 */
export function useLatestThumbnail(): { id: string; url: string } | null {
  const latest = useGalleryStore((state) => state.photoMetadataList[0] ?? null);
  const [stored, setStored] = useState<{ id: string; blob: Blob } | null>(null);

  useEffect(() => {
    if (latest) return;
    let cancelled = false;
    photoRepository
      .getAllPhotoMetadata()
      .then((records) => {
        const newest = records.reduce<(typeof records)[number] | null>(
          (best, r) => (!best || r.timestamp > best.timestamp ? r : best),
          null
        );
        if (!cancelled && newest?.thumbnailBlob) setStored({ id: newest.id, blob: newest.thumbnailBlob });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [latest]);

  const source = latest?.thumbnailBlob
    ? { id: latest.id, blob: latest.thumbnailBlob }
    : latest?.fullBlob
      ? { id: latest.id, blob: latest.fullBlob }
      : !latest
        ? stored
        : null;

  const [thumb, setThumb] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => {
    if (!source) {
      setThumb(null);
      return;
    }
    const url = URL.createObjectURL(source.blob);
    setThumb({ id: source.id, url });
    return () => URL.revokeObjectURL(url);
    // Recreate only when the photo or its blob changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source?.id, source?.blob]);

  return thumb;
}
