import { describe, it, expect, beforeEach, afterEach } from 'vitest';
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
    expect(prefs.filter).toBe('classic');
    expect(prefs.tint).toBe('neutral');
    expect(prefs.customTint).toEqual({ hue: 35, depth: 50, warmth: 50 });
    expect(prefs.aspectRatio).toBe('4:3');
    expect(prefs.sound).toBe(false);
    expect(prefs.mirrorSelfies).toBe(true);
    expect(prefs.hasSeenFirstTimeHint).toBe(false);
  });

  it('saves and retrieves individual preferences including tint and customTint', async () => {
    await preferencesRepository.savePreference('filter', 'noir');
    await preferencesRepository.savePreference('tint', 'custom');
    await preferencesRepository.savePreference('customTint', { hue: 210, depth: 75, warmth: 40 });
    await preferencesRepository.savePreference('aspectRatio', '16:9');
    await preferencesRepository.savePreference('sound', true);
    await preferencesRepository.savePreference('mirrorSelfies', false);
    await preferencesRepository.savePreference('hasSeenFirstTimeHint', true);

    const filter = await preferencesRepository.getPreference('filter');
    const tint = await preferencesRepository.getPreference('tint');
    const customTint = await preferencesRepository.getPreference('customTint');
    const aspectRatio = await preferencesRepository.getPreference('aspectRatio');
    const sound = await preferencesRepository.getPreference('sound');
    const mirrorSelfies = await preferencesRepository.getPreference('mirrorSelfies');
    const hasSeenFirstTimeHint = await preferencesRepository.getPreference('hasSeenFirstTimeHint');

    expect(filter).toBe('noir');
    expect(tint).toBe('custom');
    expect(customTint).toEqual({ hue: 210, depth: 75, warmth: 40 });
    expect(aspectRatio).toBe('16:9');
    expect(sound).toBe(true);
    expect(mirrorSelfies).toBe(false);
    expect(hasSeenFirstTimeHint).toBe(true);

    const fullPrefs = await preferencesRepository.getPreferences();
    expect(fullPrefs).toEqual({
      filter: 'noir',
      tint: 'custom',
      customTint: { hue: 210, depth: 75, warmth: 40 },
      aspectRatio: '16:9',
      sound: true,
      mirrorSelfies: false,
      hasSeenFirstTimeHint: true,
    });
  });

  it('saves batch preferences using savePreferences', async () => {
    await preferencesRepository.savePreferences({
      filter: 'high-contrast',
      tint: 'sepia',
      customTint: { hue: 45, depth: 60, warmth: 70 },
      aspectRatio: '1:1',
      sound: true,
    });

    const fullPrefs = await preferencesRepository.getPreferences();
    expect(fullPrefs.filter).toBe('high-contrast');
    expect(fullPrefs.tint).toBe('sepia');
    expect(fullPrefs.customTint).toEqual({ hue: 45, depth: 60, warmth: 70 });
    expect(fullPrefs.aspectRatio).toBe('1:1');
    expect(fullPrefs.sound).toBe(true);
    expect(fullPrefs.mirrorSelfies).toBe(true); // default retained
  });

  it('verifies preferences persist across reload simulation', async () => {
    // 1. Initial user setup
    await preferencesRepository.savePreferences({
      filter: 'high-contrast',
      tint: 'cyanotype',
      customTint: { hue: 220, depth: 80, warmth: 60 },
      aspectRatio: '3:2',
      sound: true,
      mirrorSelfies: false,
    });

    // 2. Simulate page reload by closing DB connection
    await closeDB();

    // 3. New session loads preferences
    const reloadedPrefs = await preferencesRepository.getPreferences();
    expect(reloadedPrefs).toEqual({
      filter: 'high-contrast',
      tint: 'cyanotype',
      customTint: { hue: 220, depth: 80, warmth: 60 },
      aspectRatio: '3:2',
      sound: true,
      mirrorSelfies: false,
      hasSeenFirstTimeHint: false,
    });
  });
});
