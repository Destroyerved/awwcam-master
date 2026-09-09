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
    expect(prefs.aspectRatio).toBe('4:3');
    expect(prefs.sound).toBe(false);
    expect(prefs.mirrorSelfies).toBe(true);
  });

  it('saves and retrieves individual preferences (filter, aspectRatio, sound, mirrorSelfies)', async () => {
    await preferencesRepository.savePreference('filter', 'noir');
    await preferencesRepository.savePreference('aspectRatio', '16:9');
    await preferencesRepository.savePreference('sound', true);
    await preferencesRepository.savePreference('mirrorSelfies', false);

    const filter = await preferencesRepository.getPreference('filter');
    const aspectRatio = await preferencesRepository.getPreference('aspectRatio');
    const sound = await preferencesRepository.getPreference('sound');
    const mirrorSelfies = await preferencesRepository.getPreference('mirrorSelfies');

    expect(filter).toBe('noir');
    expect(aspectRatio).toBe('16:9');
    expect(sound).toBe(true);
    expect(mirrorSelfies).toBe(false);

    const fullPrefs = await preferencesRepository.getPreferences();
    expect(fullPrefs).toEqual({
      filter: 'noir',
      aspectRatio: '16:9',
      sound: true,
      mirrorSelfies: false,
    });
  });

  it('saves batch preferences using savePreferences', async () => {
    await preferencesRepository.savePreferences({
      filter: 'high-contrast',
      aspectRatio: '1:1',
      sound: true,
    });

    const fullPrefs = await preferencesRepository.getPreferences();
    expect(fullPrefs.filter).toBe('high-contrast');
    expect(fullPrefs.aspectRatio).toBe('1:1');
    expect(fullPrefs.sound).toBe(true);
    expect(fullPrefs.mirrorSelfies).toBe(true); // default retained
  });

  it('verifies preferences persist across reload simulation', async () => {
    // 1. Initial user setup
    await preferencesRepository.savePreferences({
      filter: 'high-contrast',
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
      aspectRatio: '3:2',
      sound: true,
      mirrorSelfies: false,
    });
  });
});
