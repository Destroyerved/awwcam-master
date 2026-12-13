import type { ExifMetadata } from '@awwcam/shared-types';
import { DEFAULT_ADJUSTMENT_VALUES } from '../types/filter';
import { photoRepository } from '../storage/photoRepository';
import type { StoredPhotoRecord } from '../storage/db';
import { useGalleryStore, mapStoredRecordToPhotoMetadata } from '../stores/galleryStore';
import { parseExifFromBlob } from './exifParser';
import { formatNumericRatio } from '../capture/formatPresets';

const RAW_EXTENSIONS = new Set([
  'dng',
  'cr2',
  'cr3',
  'nef',
  'nrw',
  'arw',
  'srf',
  'sr2',
  'raf',
  'orf',
  'rw2',
  'pef',
  'srw',
  'raw',
]);

const SUPPORTED_IMAGE_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'bmp',
  'avif',
  'heic',
  'heif',
]);

export interface RejectedImportItem {
  filename: string;
  reason: string;
  isRaw: boolean;
}

export interface ImportPhotosResult {
  imported: StoredPhotoRecord[];
  rejected: RejectedImportItem[];
}

function getFileExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx >= 0 ? filename.slice(idx + 1).toLowerCase() : '';
}

function isRawFilename(filename: string, mimeType: string): boolean {
  const ext = getFileExtension(filename);
  if (RAW_EXTENSIONS.has(ext)) return true;
  const mime = mimeType.toLowerCase();
  return mime.includes('dng') || mime.includes('raw') || mime.includes('x-canon') || mime.includes('x-nikon') || mime.includes('x-sony');
}

async function decodeImageDimensions(file: Blob): Promise<{ width: number; height: number } | null> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      const dims = { width: bitmap.width || 1920, height: bitmap.height || 1080 };
      bitmap.close?.();
      if (dims.width > 0 && dims.height > 0) return dims;
    } catch {
      // Fall back to <img> decoding below
    }
  }

  return new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        resolve(w > 0 && h > 0 ? { width: w, height: h } : null);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    } catch {
      resolve(null);
    }
  });
}

export async function importImageFiles(
  fileList: FileList | File[],
  options: {
    filmProfileId?: string;
    albumId?: string;
  } = {}
): Promise<ImportPhotosResult> {
  const files = Array.from(fileList);
  const imported: StoredPhotoRecord[] = [];
  const rejected: RejectedImportItem[] = [];

  for (const file of files) {
    const ext = getFileExtension(file.name);
    const isRaw = isRawFilename(file.name, file.type);

    if (isRaw) {
      rejected.push({
        filename: file.name,
        isRaw: true,
        reason: `RAW sensor file (.${ext.toUpperCase() || 'RAW'}) cannot be decoded natively in web browsers. Convert to JPEG, PNG, or WebP first (or use the Native Android app for RAW DNG).`,
      });
      continue;
    }

    const isImageMime = file.type.startsWith('image/');
    const isKnownImageExt = SUPPORTED_IMAGE_EXTENSIONS.has(ext);
    if (!isImageMime && !isKnownImageExt) {
      rejected.push({
        filename: file.name,
        isRaw: false,
        reason: 'Unsupported file type. Supported formats: JPEG, PNG, WebP (and browser-decoded HEIF/AVIF).',
      });
      continue;
    }

    const dims = await decodeImageDimensions(file);
    if (!dims) {
      rejected.push({
        filename: file.name,
        isRaw: false,
        reason:
          ext === 'heic' || ext === 'heif'
            ? 'This browser could not decode HEIF/HEIC directly. Convert or share as JPEG/PNG.'
            : 'Browser could not decode image bytes. Ensure it is a valid JPEG, PNG, or WebP file.',
      });
      continue;
    }

    let exifMetadata: ExifMetadata = {};
    if (file.type === 'image/jpeg' || ext === 'jpg' || ext === 'jpeg') {
      exifMetadata = await parseExifFromBlob(file);
    }

    const ratioLabel = formatNumericRatio(dims.width / Math.max(1, dims.height));
    const baseName = file.name.replace(/\.[^.]+$/, '') || `imported-${Date.now()}`;

    const saved = await photoRepository.savePhoto({
      blob: file,
      rawBlob: file,
      timestamp: file.lastModified || Date.now(),
      filterId: 'none',
      filterName: 'IMPORTED',
      adjustments: { ...DEFAULT_ADJUSTMENT_VALUES },
      aspectRatio: ratioLabel,
      aspectRatioLabel: ratioLabel,
      width: dims.width,
      height: dims.height,
      filename: file.name,
      digicamProfile: 'Imported Original',
      filmProfileId: options.filmProfileId ?? 'none',
      photoMode: 'Imported',
      albumIds: options.albumId ? [options.albumId] : undefined,
      exifMetadata: {
        ...exifMetadata,
        title: exifMetadata.title || baseName,
      },
      editRecipe: {
        schemaVersion: 1,
        filmProfileId: options.filmProfileId ?? 'none',
        filmStrength: 1,
        filterId: 'none',
        photoMode: 'none',
        paletteId: 'none',
        aspectRatio: ratioLabel,
        frameStyle: 'none',
        adjustments: { ...DEFAULT_ADJUSTMENT_VALUES },
        mirrorSelfie: false,
      },
    });

    useGalleryStore.getState().addPhoto(mapStoredRecordToPhotoMetadata(saved));
    imported.push(saved);
  }

  return { imported, rejected };
}
