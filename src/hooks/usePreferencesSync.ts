import { useEffect, useRef } from 'react';
import { preferencesRepository } from '../storage/preferencesRepository';
import { useFilterStore } from '../stores/filterStore';
import { useCaptureStore } from '../stores/captureStore';
import { useUIStore } from '../stores/uiStore';
import { useCameraStore } from '../stores/cameraStore';

export function usePreferencesSync() {
  const isInitializedRef = useRef(false);

  const activeFilterId = useFilterStore((state) => state.activeFilterId);
  const activeTintId = useFilterStore((state) => state.activeTintId);
  const customTint = useFilterStore((state) => state.customTint);
  const aspectRatio = useCaptureStore((state) => state.aspectRatio);
  const soundEnabled = useUIStore((state) => state.soundEnabled);
  const hasSeenFirstTimeHint = useUIStore((state) => state.hasSeenFirstTimeHint);
  const mirrorSelfies = useCameraStore((state) => state.mirrorSelfies);

  // 1. Load preferences on start and hydrate Zustand stores
  useEffect(() => {
    let isCancelled = false;

    async function loadInitialPreferences() {
      try {
        const prefs = await preferencesRepository.getPreferences();
        if (isCancelled) return;

        useFilterStore.getState().setActiveFilterId(prefs.filter);
        if (prefs.tint) {
          useFilterStore.getState().setActiveTintId(prefs.tint);
        }
        if (prefs.customTint) {
          useFilterStore.getState().setCustomTint(prefs.customTint);
        }
        useCaptureStore.getState().setAspectRatio(prefs.aspectRatio);
        useUIStore.getState().setSoundEnabled(prefs.sound);
        useUIStore.getState().setHasSeenFirstTimeHint(prefs.hasSeenFirstTimeHint ?? false);
        useCameraStore.getState().setMirrorSelfies(prefs.mirrorSelfies);
      } catch (err) {
        console.warn('[usePreferencesSync] Failed to load preferences:', err);
      } finally {
        if (!isCancelled) {
          isInitializedRef.current = true;
        }
      }
    }

    loadInitialPreferences();

    return () => {
      isCancelled = true;
    };
  }, []);

  // 2. Save on change: Filter
  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('filter', activeFilterId);
  }, [activeFilterId]);

  // 3. Save on change: Tint & Custom Tint
  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('tint', activeTintId);
  }, [activeTintId]);

  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('customTint', customTint);
  }, [customTint]);

  // 4. Save on change: Aspect Ratio
  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('aspectRatio', aspectRatio);
  }, [aspectRatio]);

  // 5. Save on change: Sound
  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('sound', soundEnabled);
  }, [soundEnabled]);

  // 6. Save on change: First-time hint dismissal
  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('hasSeenFirstTimeHint', hasSeenFirstTimeHint);
  }, [hasSeenFirstTimeHint]);

  // 7. Save on change: Mirror Selfies
  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('mirrorSelfies', mirrorSelfies);
  }, [mirrorSelfies]);
}
