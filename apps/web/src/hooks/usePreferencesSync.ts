import { useEffect, useRef } from 'react';
import { preferencesRepository } from '../storage/preferencesRepository';
import { customProfileRepository } from '../storage/customProfileRepository';
import { useFilterStore } from '../stores/filterStore';
import { useCaptureStore } from '../stores/captureStore';
import { useUIStore } from '../stores/uiStore';
import { useCameraStore } from '../stores/cameraStore';
import { requestedLook } from '../digicams/looks';
import { useDigicamStore } from '../stores/digicamStore';
import { useFrameStore } from '../stores/frameStore';

export function usePreferencesSync() {
  const isInitializedRef = useRef(false);

  const activeFilterId = useFilterStore((state) => state.activeFilterId);
  const activeDigicamId = useDigicamStore((state) => state.activeDigicamId);
  const favoriteProfileIds = useDigicamStore((state) => state.favoriteProfileIds);
  const activeTintId = useFilterStore((state) => state.activeTintId);
  const activePaletteId = useFilterStore((state) => state.activePaletteId);
  const toneMode = useFilterStore((state) => state.toneMode);
  const tintIntensity = useFilterStore((state) => state.tintIntensity);
  const paletteStrength = useFilterStore((state) => state.paletteStrength);
  const customTint = useFilterStore((state) => state.customTint);
  const customPalette = useFilterStore((state) => state.customPalette);
  const aspectRatio = useCaptureStore((state) => state.aspectRatio);
  const soundEnabled = useUIStore((state) => state.soundEnabled);
  const hasSeenFirstTimeHint = useUIStore((state) => state.hasSeenFirstTimeHint);
  const hasSeenDatamoshHint = useUIStore((state) => state.hasSeenDatamoshHint);
  const skipLanding = useUIStore((state) => state.skipLanding);
  const terminalTheme = useUIStore((state) => state.terminalTheme);
  const terminalAccent = useUIStore((state) => state.terminalAccent);
  const mirrorSelfies = useCameraStore((state) => state.mirrorSelfies);
  const outputResolution = useCaptureStore((state) => state.outputResolution);
  const guide = useFrameStore((state) => state.settings.activeGuideId);
  const dateStampChoice = useDigicamStore((state) => state.dateStampChoice);
  const cameraPaper = useDigicamStore((state) => state.cameraPaper);

  // 1. Load preferences, custom profiles, and favorite profiles on start and hydrate Zustand stores
  useEffect(() => {
    let isCancelled = false;

    async function loadInitialPreferences() {
      try {
        const [prefs, customProfiles, favoriteIds] = await Promise.all([
          preferencesRepository.getPreferences(),
          customProfileRepository.listCustomProfiles(),
          preferencesRepository.getFavoriteProfiles(),
        ]);
        if (isCancelled) return;

        if (customProfiles.length > 0) {
          useDigicamStore.getState().setCustomProfiles(customProfiles);
        }
        if (favoriteIds.length > 0) {
          useDigicamStore.getState().setFavoriteProfileIds(favoriteIds);
        }

        useDigicamStore.getState().setDateStampChoice(prefs.dateStamp ?? null);
        useDigicamStore.getState().setCameraPaper(prefs.cameraPaper ?? true);
        useFilterStore.getState().setActiveFilterId(prefs.filter);
        useDigicamStore.getState().hydrateDigicamId(prefs.digicam);
        if (prefs.tint) {
          useFilterStore.getState().setActiveTintId(prefs.tint);
        }
        if (prefs.palette) {
          useFilterStore.getState().setActivePaletteId(prefs.palette);
        }
        if (prefs.toneMode) {
          useFilterStore.getState().setToneMode(prefs.toneMode);
        }
        if (typeof prefs.tintIntensity === 'number') {
          useFilterStore.getState().setTintIntensity(prefs.tintIntensity);
        }
        if (typeof prefs.paletteStrength === 'number') {
          useFilterStore.getState().setPaletteStrength(prefs.paletteStrength);
        }
        if (prefs.customTint) {
          useFilterStore.getState().setCustomTint(prefs.customTint);
        }
        if (prefs.customPalette) {
          useFilterStore.getState().setCustomPalette(prefs.customPalette);
        }
        // Restoring the last format must not count as a manual lock, or picking a camera could never change it
        useCaptureStore.getState().setAspectRatio(prefs.aspectRatio, false);
        useUIStore.getState().setSoundEnabled(prefs.sound);
        useUIStore.getState().setHasSeenFirstTimeHint(prefs.hasSeenFirstTimeHint ?? false);
        useUIStore.getState().setHasSeenDatamoshHint(prefs.hasSeenDatamoshHint ?? false);
        useUIStore.getState().setSkipLanding(prefs.skipLanding ?? true);
        if (prefs.terminalAccent) {
          useUIStore.getState().setTerminalAccent(prefs.terminalAccent);
        } else if (prefs.terminalTheme) {
          useUIStore.getState().setTerminalTheme(prefs.terminalTheme);
        }
        if (prefs.skipLanding ?? true) {
          useUIStore.getState().setCurrentScreen('camera');
        }
        useCameraStore.getState().setMirrorSelfies(prefs.mirrorSelfies);
        if (prefs.outputResolution) useCaptureStore.getState().setOutputResolution(prefs.outputResolution);
        if (prefs.guide) useFrameStore.getState().setActiveGuideId(prefs.guide);
        const wantedLook = requestedLook();
        if (wantedLook) useDigicamStore.getState().setActiveDigicamId(wantedLook);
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

  // 2b. Save on change: Camera profile
  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('digicam', activeDigicamId);
  }, [activeDigicamId]);

  // 2c. Save on change: Favorite profiles
  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.saveFavoriteProfiles(favoriteProfileIds);
  }, [favoriteProfileIds]);

  // 3. Save on change: Tint & Palette & Custom values
  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('tint', activeTintId);
  }, [activeTintId]);

  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('palette', activePaletteId);
  }, [activePaletteId]);

  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('toneMode', toneMode);
  }, [toneMode]);

  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('tintIntensity', tintIntensity);
  }, [tintIntensity]);

  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('paletteStrength', paletteStrength);
  }, [paletteStrength]);

  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('customTint', customTint);
  }, [customTint]);

  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('customPalette', customPalette);
  }, [customPalette]);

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

  // 6b. Save on change: Datamosh hint dismissal
  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('hasSeenDatamoshHint', hasSeenDatamoshHint);
  }, [hasSeenDatamoshHint]);

  // 7. Save on change: Mirror Selfies
  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('mirrorSelfies', mirrorSelfies);
  }, [mirrorSelfies]);

  // 7b. Save on change: photo quality and viewfinder grid from the settings sheet
  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('outputResolution', outputResolution);
  }, [outputResolution]);

  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('guide', guide);
  }, [guide]);

  // 7c. Save on change: the date and the paper that cameras print
  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('dateStamp', dateStampChoice);
  }, [dateStampChoice]);

  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('cameraPaper', cameraPaper);
  }, [cameraPaper]);

  // 8. Save on change: Skip Landing
  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('skipLanding', skipLanding);
  }, [skipLanding]);

  // 9. Save on change: Terminal Theme & Terminal Accent
  useEffect(() => {
    if (!isInitializedRef.current) return;
    preferencesRepository.savePreference('terminalTheme', terminalTheme);
    preferencesRepository.savePreference('terminalAccent', terminalAccent);
  }, [terminalTheme, terminalAccent]);
}
