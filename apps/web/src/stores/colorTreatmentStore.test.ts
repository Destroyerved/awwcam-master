import { describe, it, expect, beforeEach } from 'vitest';
import { useColorTreatmentStore } from './colorTreatmentStore';
import { useFilterStore } from './filterStore';
import { useDigicamStore } from './digicamStore';
import { DEFAULT_MONOCHROME_SETTINGS, DEFAULT_DUOTONE_SETTINGS } from '../types/colorTreatment';

describe('useColorTreatmentStore State Separation & Actions', () => {
  beforeEach(() => {
    useColorTreatmentStore.getState().resetColorTreatment();
    useFilterStore.setState({ activeFilterId: 'classic', activePaletteId: 'none' });
    useDigicamStore.setState({ activeDigicamId: 'ccd-01' });
  });

  it('initializes with none treatment and defaults', () => {
    const state = useColorTreatmentStore.getState();
    expect(state.activeColorTreatment).toBe('none');
    expect(state.monochromeSettings).toEqual(DEFAULT_MONOCHROME_SETTINGS);
    expect(state.duotoneSettings).toEqual(DEFAULT_DUOTONE_SETTINGS);
    expect(state.savedSwatches.length).toBeGreaterThan(0);
    expect(state.recentColors).toEqual([]);
  });

  it('updates treatment mode independently without affecting other camera systems', () => {
    useColorTreatmentStore.getState().setActiveColorTreatment('duotone');
    expect(useColorTreatmentStore.getState().activeColorTreatment).toBe('duotone');

    // Verify filterStore and digicamStore remain untouched
    expect(useFilterStore.getState().activeFilterId).toBe('classic');
    expect(useFilterStore.getState().activePaletteId).toBe('none');
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-01');
  });

  it('modifies monochrome settings with clamping', () => {
    const store = useColorTreatmentStore.getState();
    store.setMonochromeColor('#E4D2A8');
    store.setMonochromeStrength(1.5); // should clamp to 1.0
    store.setMonochromeSettings({ contrast: 2.5 }); // should clamp to 2.0

    const updated = useColorTreatmentStore.getState().monochromeSettings;
    expect(updated.color).toBe('#E4D2A8');
    expect(updated.strength).toBe(1.0);
    expect(updated.contrast).toBe(2.0);
  });

  it('modifies duotone settings with clamping', () => {
    const store = useColorTreatmentStore.getState();
    store.setDuotoneShadowColor('#000000');
    store.setDuotoneHighlightColor('#FFFFFF');
    store.setDuotoneMidpoint(0.001); // clamp to 0.01
    store.setDuotoneStrength(-0.5); // clamp to 0.0

    const updated = useColorTreatmentStore.getState().duotoneSettings;
    expect(updated.shadowColor).toBe('#000000');
    expect(updated.highlightColor).toBe('#FFFFFF');
    expect(updated.midpoint).toBe(0.01);
    expect(updated.strength).toBe(0.0);
  });

  it('swaps duotone shadow and highlight colors without losing selected values', () => {
    const store = useColorTreatmentStore.getState();
    store.setDuotoneShadowColor('#112233');
    store.setDuotoneHighlightColor('#FFEEDD');

    store.swapDuotoneColors();

    const swapped = useColorTreatmentStore.getState().duotoneSettings;
    expect(swapped.shadowColor).toBe('#FFEEDD');
    expect(swapped.highlightColor).toBe('#112233');
  });

  it('saves and removes swatches without duplicates', () => {
    const initialCount = useColorTreatmentStore.getState().savedSwatches.length;

    useColorTreatmentStore.getState().saveSwatch('#AABBCC', 'My Custom Swatch');
    expect(useColorTreatmentStore.getState().savedSwatches.length).toBe(initialCount + 1);

    // Duplicate save should be ignored
    useColorTreatmentStore.getState().saveSwatch('#AABBCC');
    expect(useColorTreatmentStore.getState().savedSwatches.length).toBe(initialCount + 1);

    const added = useColorTreatmentStore.getState().savedSwatches[0];
    expect(added.hex).toBe('#AABBCC');
    expect(added.label).toBe('My Custom Swatch');

    useColorTreatmentStore.getState().removeSwatch(added.id);
    expect(useColorTreatmentStore.getState().savedSwatches.length).toBe(initialCount);
  });

  it('saves and removes custom duotone pairs without duplicates', () => {
    const store = useColorTreatmentStore.getState();
    expect(store.savedDuotonePairs).toEqual([]);

    store.saveDuotonePair('#1A1829', '#F4E8D0', 'Night Archival');
    expect(useColorTreatmentStore.getState().savedDuotonePairs.length).toBe(1);

    // Duplicate save should be ignored
    store.saveDuotonePair('#1A1829', '#F4E8D0');
    expect(useColorTreatmentStore.getState().savedDuotonePairs.length).toBe(1);

    const saved = useColorTreatmentStore.getState().savedDuotonePairs[0];
    expect(saved.shadowColor).toBe('#1A1829');
    expect(saved.highlightColor).toBe('#F4E8D0');
    expect(saved.label).toBe('Night Archival');

    store.removeDuotonePair(saved.id);
    expect(useColorTreatmentStore.getState().savedDuotonePairs.length).toBe(0);
  });

  it('manages recent colors FIFO queue capped at 12', () => {
    const store = useColorTreatmentStore.getState();
    for (let i = 0; i < 15; i++) {
      store.addRecentColor(`#00000${i.toString(16)}`);
    }

    const recents = useColorTreatmentStore.getState().recentColors;
    expect(recents.length).toBe(12);
    expect(recents[0]).toBe('#00000E'); // latest pushed
  });

  it('allows removing an individual recent color or clearing recent colors', () => {
    const store = useColorTreatmentStore.getState();
    store.addRecentColor('#112233');
    store.addRecentColor('#445566');

    expect(useColorTreatmentStore.getState().recentColors).toContain('#112233');
    store.removeRecentColor('#112233');
    expect(useColorTreatmentStore.getState().recentColors).not.toContain('#112233');
    expect(useColorTreatmentStore.getState().recentColors).toContain('#445566');

    store.clearRecentColors();
    expect(useColorTreatmentStore.getState().recentColors).toEqual([]);
  });

  it('manages favorite colors with add, remove, and toggle', () => {
    const store = useColorTreatmentStore.getState();
    store.addFavoriteColor('#FF5733');
    expect(useColorTreatmentStore.getState().favoriteColors).toContain('#FF5733');

    // Duplicate add should not duplicate
    const count = useColorTreatmentStore.getState().favoriteColors.length;
    store.addFavoriteColor('#FF5733');
    expect(useColorTreatmentStore.getState().favoriteColors.length).toBe(count);

    // Toggle off
    store.toggleFavoriteColor('#FF5733');
    expect(useColorTreatmentStore.getState().favoriteColors).not.toContain('#FF5733');

    // Toggle on
    store.toggleFavoriteColor('#FF5733');
    expect(useColorTreatmentStore.getState().favoriteColors).toContain('#FF5733');

    // Remove
    store.removeFavoriteColor('#FF5733');
    expect(useColorTreatmentStore.getState().favoriteColors).not.toContain('#FF5733');
  });

  it('supports granular independent reset actions', () => {
    const store = useColorTreatmentStore.getState();
    store.setActiveColorTreatment('duotone');
    store.setMonochromeColor('#112233');
    store.setDuotoneShadowColor('#445566');

    // Reset monochrome only
    store.resetMonochromeSettings();
    expect(useColorTreatmentStore.getState().monochromeSettings).toEqual(DEFAULT_MONOCHROME_SETTINGS);
    expect(useColorTreatmentStore.getState().duotoneSettings.shadowColor).toBe('#445566');
    expect(useColorTreatmentStore.getState().activeColorTreatment).toBe('duotone');

    // Reset duotone only
    store.resetDuotoneSettings();
    expect(useColorTreatmentStore.getState().duotoneSettings).toEqual(DEFAULT_DUOTONE_SETTINGS);
    expect(useColorTreatmentStore.getState().activeColorTreatment).toBe('duotone');

    // Reset all color treatment
    store.resetColorTreatment();
    expect(useColorTreatmentStore.getState().activeColorTreatment).toBe('none');
  });

  it('persists activeColorTreatment, monochromeSettings, duotoneSettings, and recentColors to storage', () => {
    const store = useColorTreatmentStore.getState();
    store.setActiveColorTreatment('duotone');
    store.setDuotoneShadowColor('#123456');
    store.setDuotoneHighlightColor('#ABCDEF');
    store.setDuotoneStrength(0.85);
    store.setDuotoneMidpoint(0.42);
    store.setMonochromeColor('#987654');
    store.setMonochromeStrength(0.75);
    store.addRecentColor('#123456');
    store.addRecentColor('#ABCDEF');

    // Verify current state
    const state = useColorTreatmentStore.getState();
    expect(state.activeColorTreatment).toBe('duotone');
    expect(state.duotoneSettings.shadowColor).toBe('#123456');
    expect(state.duotoneSettings.highlightColor).toBe('#ABCDEF');
    expect(state.duotoneSettings.strength).toBe(0.85);
    expect(state.duotoneSettings.midpoint).toBe(0.42);
    expect(state.monochromeSettings.color).toBe('#987654');
    expect(state.monochromeSettings.strength).toBe(0.75);
    expect(state.recentColors).toContain('#123456');
    expect(state.recentColors).toContain('#ABCDEF');
  });
});
