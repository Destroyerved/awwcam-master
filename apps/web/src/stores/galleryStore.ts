import { create } from 'zustand';
import type { ExifMetadata } from '@awwcam/shared-types';
import { PhotoMetadata } from '../types/gallery';
import { LocalPhotoSyncStatus, type StoredAlbumRecord, type StoredPhotoRecord } from '../storage/db';

export function mapStoredRecordToPhotoMetadata(
  r: Omit<StoredPhotoRecord, 'blob'> & { blob?: Blob }
): PhotoMetadata {
  return {
    id: r.id,
    uploadId: r.uploadId,
    serverId: r.serverId,
    syncStatus: r.syncStatus || 'LOCAL',
    syncError: r.syncError,
    timestamp: r.timestamp,
    width: r.width,
    height: r.height,
    aspectRatio: r.aspectRatio,
    filterId: r.filterId,
    adjustmentOverrides: r.adjustments,
    mimeType: r.blob?.type || 'image/jpeg',
    fileSize: r.blob?.size ?? 0,
    thumbnailBlob: r.thumbnailBlob,
    ...(r.blob ? { fullBlob: r.blob } : {}),
    rawBlob: r.rawBlob,
    aspectRatioLabel: r.aspectRatioLabel,
    frameStyle: r.frameStyle,
    grainPreset: r.grainPreset,
    grainDensity: r.grainDensity,
    digicamProfile: r.digicamProfile,
    photoMode: r.photoMode,
    filterName: r.filterName,
    filmProfileId: r.filmProfileId,
    isFavorite: r.isFavorite ?? false,
    albumIds: r.albumIds ?? [],
    editRecipe: r.editRecipe,
    exifMetadata: r.exifMetadata,
    version: r.version ?? 1,
    ...(r.colorTreatmentType && r.colorTreatmentType !== 'none'
      ? {
          colorTreatmentType: r.colorTreatmentType,
          ...(r.colorTreatmentType === 'monochrome'
            ? {
                monochromeColor: r.monochromeColor,
                monochromeStrength: r.monochromeStrength,
              }
            : {
                duotoneShadowColor: r.duotoneShadowColor,
                duotoneHighlightColor: r.duotoneHighlightColor,
                duotoneStrength: r.duotoneStrength,
                duotoneMidpoint: r.duotoneMidpoint,
              }),
        }
      : {}),
  };
}

export interface GalleryState {
  photoMetadataList: PhotoMetadata[];
  albums: StoredAlbumRecord[];
  loading: boolean;
  selectedPhotoId: string | null;
  error: string | null;

  // Actions
  setPhotoMetadataList: (list: PhotoMetadata[]) => void;
  setAlbums: (albums: StoredAlbumRecord[]) => void;
  addPhoto: (photo: PhotoMetadata) => void;
  updatePhoto: (id: string, patch: Partial<PhotoMetadata>) => void;
  updatePhotoSyncStatus: (id: string, syncStatus: LocalPhotoSyncStatus, serverId?: string) => void;
  togglePhotoFavoriteInStore: (id: string, isFavorite?: boolean) => void;
  updatePhotoExifInStore: (id: string, exifMetadata: ExifMetadata) => void;
  removePhoto: (id: string) => void;
  setSelectedPhotoId: (id: string | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  clearGallery: () => void;
}

const initialState = {
  photoMetadataList: [] as PhotoMetadata[],
  albums: [] as StoredAlbumRecord[],
  loading: false,
  selectedPhotoId: null as string | null,
  error: null as string | null,
};

export const useGalleryStore = create<GalleryState>((set) => ({
  ...initialState,

  setPhotoMetadataList: (photoMetadataList) => set({ photoMetadataList }),
  setAlbums: (albums) => set({ albums }),
  addPhoto: (photo) =>
    set((state) => ({
      photoMetadataList: [photo, ...state.photoMetadataList.filter((p) => p.id !== photo.id)],
    })),
  updatePhoto: (id, patch) =>
    set((state) => ({
      photoMetadataList: state.photoMetadataList.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    })),
  updatePhotoSyncStatus: (id, syncStatus, serverId) =>
    set((state) => ({
      photoMetadataList: state.photoMetadataList.map((item) =>
        item.id === id
          ? {
              ...item,
              syncStatus,
              serverId: serverId ?? item.serverId,
            }
          : item
      ),
    })),
  togglePhotoFavoriteInStore: (id, isFavorite) =>
    set((state) => ({
      photoMetadataList: state.photoMetadataList.map((item) =>
        item.id === id
          ? { ...item, isFavorite: isFavorite !== undefined ? isFavorite : !item.isFavorite }
          : item
      ),
    })),
  updatePhotoExifInStore: (id, exifMetadata) =>
    set((state) => ({
      photoMetadataList: state.photoMetadataList.map((item) =>
        item.id === id
          ? { ...item, exifMetadata: { ...item.exifMetadata, ...exifMetadata } }
          : item
      ),
    })),
  removePhoto: (id) =>
    set((state) => ({
      photoMetadataList: state.photoMetadataList.filter((item) => item.id !== id),
      selectedPhotoId: state.selectedPhotoId === id ? null : state.selectedPhotoId,
    })),
  setSelectedPhotoId: (selectedPhotoId) => set({ selectedPhotoId }),
  setLoading: (loading) => set({ loading }),
  setError: (error) => set({ error }),
  clearGallery: () => set(initialState),
}));
