import { create } from 'zustand';
import { PhotoMetadata } from '../types/gallery';

export interface GalleryState {
  photoMetadataList: PhotoMetadata[];
  loading: boolean;
  selectedPhotoId: string | null;
  error: string | null;

  // Actions
  setPhotoMetadataList: (list: PhotoMetadata[]) => void;
  addPhoto: (photo: PhotoMetadata) => void;
  removePhoto: (id: string) => void;
  setSelectedPhotoId: (id: string | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  clearGallery: () => void;
}

const initialState = {
  photoMetadataList: [],
  loading: false,
  selectedPhotoId: null,
  error: null,
};

export const useGalleryStore = create<GalleryState>((set) => ({
  ...initialState,

  setPhotoMetadataList: (photoMetadataList) => set({ photoMetadataList }),
  addPhoto: (photo) =>
    set((state) => ({
      photoMetadataList: [photo, ...state.photoMetadataList],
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
