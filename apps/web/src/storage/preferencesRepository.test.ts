import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FORMAT_PRESETS } from '../capture/formatPresets';
import { preferencesRepository, DEFAULT_PREFERENCES } from './preferencesRepository';
import { getDB, closeDB } from './db';

describe('preferencesRepository', () => {
  beforeEach(async () => {
    const db = await getDB();
    await db.clear('preferences');
  });

  afterEach(async () => {
    await closeDB();
  });

  it('returns default preferences when database is empty', async () => {
    const prefs = await preferencesRepository.getPreferences();
    expect(prefs).toEqual(DEFAULT_PREFERENCES);
    expect(prefs.filter).toBe('none');
    expect(prefs.toneMode).toBe('tint');
    expect(prefs.tint).toBe('neutral');
    expect(prefs.palette).toBe('none');
    expect(prefs.tintIntensity).toBe(1.0);
    expect(prefs.paletteStrength).toBe(1.0);
    expect(prefs.customTint).toEqual({ hue: 35, depth: 50, warmth: 50 });
    expect(prefs.customPalette).toEqual({
      shadow: { hue: 280, saturation: 65, lightness: 12 },
      midtone: { hue: 195, saturation: 75, lightness: 35 },
      highlight: { hue: 180, saturation: 90, lightness: 88 },
    });
    expect(prefs.aspectRatio).toBe('4:3');
    expect(prefs.sound).toBe(false);
    expect(prefs.mirrorSelfies).toBe(true);
    expect(prefs.hasSeenFirstTimeHint).toBe(false);
    expect(prefs.skipLanding).toBe(false);
    expect(prefs.terminalTheme).toBe('cyan');
    expect(prefs.terminalAccent).toBe('cyan');
  });

  it('saves and retrieves individual preferences including tint, palette, and customPalette', async () => {
    await preferencesRepository.savePreference('filter', 'noir');
    await preferencesRepository.savePreference('toneMode', 'palette');
    await preferencesRepository.savePreference('palette', 'golden-hour');
    await preferencesRepository.savePreference('tint', 'custom');
    await preferencesRepository.savePreference('tintIntensity', 0.7);
    await preferencesRepository.savePreference('paletteStrength', 0.9);
    await preferencesRepository.savePreference('customTint', { hue: 210, depth: 75, warmth: 40 });
    await preferencesRepository.savePreference('customPalette', {
      shadow: { hue: 200, saturation: 50, lightness: 20 },
      midtone: { hue: 100, saturation: 50, lightness: 50 },
      highlight: { hue: 50, saturation: 50, lightness: 80 },
    });
    await preferencesRepository.savePreference('aspectRatio', '16:9');
    await preferencesRepository.savePreference('sound', true);
    await preferencesRepository.savePreference('mirrorSelfies', false);
    await preferencesRepository.savePreference('hasSeenFirstTimeHint', true);
    await preferencesRepository.savePreference('skipLanding', true);
    await preferencesRepository.savePreference('terminalTheme', 'cyan');

    const filter = await preferencesRepository.getPreference('filter');
    const toneMode = await preferencesRepository.getPreference('toneMode');
    const palette = await preferencesRepository.getPreference('palette');
    const tint = await preferencesRepository.getPreference('tint');
    const customTint = await preferencesRepository.getPreference('customTint');
    const customPalette = await preferencesRepository.getPreference('customPalette');
    const aspectRatio = await preferencesRepository.getPreference('aspectRatio');
    const sound = await preferencesRepository.getPreference('sound');
    const mirrorSelfies = await preferencesRepository.getPreference('mirrorSelfies');
    const hasSeenFirstTimeHint = await preferencesRepository.getPreference('hasSeenFirstTimeHint');
    const skipLanding = await preferencesRepository.getPreference('skipLanding');
    const terminalTheme = await preferencesRepository.getPreference('terminalTheme');

    expect(filter).toBe('noir');
    expect(toneMode).toBe('palette');
    expect(palette).toBe('golden-hour');
    expect(tint).toBe('custom');
    expect(customTint).toEqual({ hue: 210, depth: 75, warmth: 40 });
    expect(customPalette).toEqual({
      shadow: { hue: 200, saturation: 50, lightness: 20 },
      midtone: { hue: 100, saturation: 50, lightness: 50 },
      highlight: { hue: 50, saturation: 50, lightness: 80 },
    });
    expect(aspectRatio).toBe('16:9');
    expect(sound).toBe(true);
    expect(mirrorSelfies).toBe(false);
    expect(hasSeenFirstTimeHint).toBe(true);
    expect(skipLanding).toBe(true);
    expect(terminalTheme).toBe('cyan');

    const fullPrefs = await preferencesRepository.getPreferences();
    expect(fullPrefs).toEqual({
      filter: 'noir',
      digicam: 'ccd-03',
      toneMode: 'palette',
      palette: 'golden-hour',
      tint: 'custom',
      tintIntensity: 0.7,
      paletteStrength: 0.9,
      customTint: { hue: 210, depth: 75, warmth: 40 },
      customPalette: {
        shadow: { hue: 200, saturation: 50, lightness: 20 },
        midtone: { hue: 100, saturation: 50, lightness: 50 },
        highlight: { hue: 50, saturation: 50, lightness: 80 },
      },
      aspectRatio: '16:9',
      sound: true,
      mirrorSelfies: false,
      hasSeenFirstTimeHint: true,
      hasSeenDatamoshHint: false,
      skipLanding: true,
      terminalTheme: 'cyan',
      terminalAccent: 'cyan',
    });
  });

  it('saves batch preferences using savePreferences', async () => {
    await preferencesRepository.savePreferences({
      filter: 'high-contrast',
      toneMode: 'tint',
      tint: 'sepia',
      palette: 'sunset',
      customTint: { hue: 45, depth: 60, warmth: 70 },
      aspectRatio: '1:1',
      sound: true,
      skipLanding: true,
    });

    const fullPrefs = await preferencesRepository.getPreferences();
    expect(fullPrefs.filter).toBe('high-contrast');
    expect(fullPrefs.toneMode).toBe('tint');
    expect(fullPrefs.tint).toBe('sepia');
    expect(fullPrefs.palette).toBe('sunset');
    expect(fullPrefs.customTint).toEqual({ hue: 45, depth: 60, warmth: 70 });
    expect(fullPrefs.aspectRatio).toBe('1:1');
    expect(fullPrefs.sound).toBe(true);
    expect(fullPrefs.skipLanding).toBe(true);
    expect(fullPrefs.terminalTheme).toBe('cyan'); // default retained
    expect(fullPrefs.terminalAccent).toBe('cyan'); // default retained
    expect(fullPrefs.mirrorSelfies).toBe(true); // default retained
  });

  it('verifies preferences persist across reload simulation', async () => {
    // 1. Initial user setup
    await preferencesRepository.savePreferences({
      filter: 'high-contrast',
      toneMode: 'tint',
      tint: 'cyanotype',
      palette: 'cyberpunk',
      customTint: { hue: 220, depth: 80, warmth: 60 },
      aspectRatio: '3:2',
      sound: true,
      mirrorSelfies: false,
      skipLanding: true,
      terminalTheme: 'cyan',
    });

    // 2. Simulate page reload by closing DB connection
    await closeDB();

    // 3. New session loads preferences
    const reloadedPrefs = await preferencesRepository.getPreferences();
    expect(reloadedPrefs).toEqual({
      filter: 'high-contrast',
      digicam: 'ccd-03',
      toneMode: 'tint',
      tint: 'cyanotype',
      palette: 'cyberpunk',
      tintIntensity: 1.0,
      paletteStrength: 1.0,
      customTint: { hue: 220, depth: 80, warmth: 60 },
      customPalette: DEFAULT_PREFERENCES.customPalette,
      aspectRatio: '3:2',
      sound: true,
      mirrorSelfies: false,
      hasSeenFirstTimeHint: false,
      hasSeenDatamoshHint: false,
      skipLanding: true,
      terminalTheme: 'cyan',
      terminalAccent: 'cyan',
    });
  });

  it('remembers photo quality, grid, date and paper', async () => {
    await preferencesRepository.savePreferences({
      outputResolution: 'high',
      guide: 'rule_of_thirds',
      dateStamp: false,
      cameraPaper: false,
    });
    expect(await preferencesRepository.getPreferences()).toMatchObject({
      outputResolution: 'high',
      guide: 'rule_of_thirds',
      dateStamp: false,
      cameraPaper: false,
    });
  });

  it('remembers every format you can pick', async () => {
    for (const { id } of FORMAT_PRESETS.filter((preset) => preset.id !== 'custom')) {
      await preferencesRepository.savePreference('aspectRatio', id);
      expect((await preferencesRepository.getPreferences()).aspectRatio, id).toBe(id);
    }
  });
});
