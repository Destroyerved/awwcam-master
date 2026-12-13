import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePreferencesSync } from './usePreferencesSync';
import { preferencesRepository } from '../storage/preferencesRepository';
import { useFilterStore } from '../stores/filterStore';
import { useCaptureStore } from '../stores/captureStore';
import { useUIStore } from '../stores/uiStore';
import { useCameraStore } from '../stores/cameraStore';
import { useDigicamStore } from '../stores/digicamStore';
import { getDB, closeDB } from '../storage/db';

describe('usePreferencesSync Hook', () => {
  beforeEach(async () => {
    const db = await getDB();
    await db.clear('preferences');

    useFilterStore.getState().resetFilter();
    useCaptureStore.setState({ aspectRatio: '4:3' });
    useUIStore.getState().resetUI();
    useCameraStore.getState().reset();
  });

  afterEach(async () => {
    await closeDB();
  });

  it('hydrates stores from preferences on mount', async () => {
    await preferencesRepository.savePreferences({
      filter: 'noir',
      aspectRatio: '1:1',
      sound: true,
      mirrorSelfies: false,
    });

    renderHook(() => usePreferencesSync());

    // Wait for async hydration
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useCaptureStore.getState().aspectRatio).toBe('1:1');
    expect(useUIStore.getState().soundEnabled).toBe(true);
    expect(useCameraStore.getState().mirrorSelfies).toBe(false);
  });

  it('restores the saved format without locking it, so picking a camera can still change it', async () => {
    useCaptureStore.setState({ aspectRatio: '4:3', isFormatLocked: false });
    await preferencesRepository.savePreferences({
      filter: 'none',
      aspectRatio: '1:1',
      sound: false,
      mirrorSelfies: true,
    });

    renderHook(() => usePreferencesSync());

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(useCaptureStore.getState().aspectRatio).toBe('1:1');
    expect(useCaptureStore.getState().isFormatLocked).toBe(false);
  });

  it('remembers the picked camera across launches without touching the saved filter or format', async () => {
    await preferencesRepository.savePreferences({
      filter: 'noir',
      digicam: 'film-12',
      aspectRatio: '1:1',
      sound: false,
      mirrorSelfies: true,
    });

    renderHook(() => usePreferencesSync());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(useDigicamStore.getState().activeDigicamId).toBe('film-12');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useCaptureStore.getState().aspectRatio).toBe('1:1');

    act(() => {
      useDigicamStore.getState().setActiveDigicamId('film-09');
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    expect((await preferencesRepository.getPreferences()).digicam).toBe('film-09');
  });

  it('persists store updates to IndexedDB on change', async () => {
    renderHook(() => usePreferencesSync());

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    // Update filter
    act(() => {
      useFilterStore.getState().setActiveFilterId('high-contrast');
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });

    expect(await preferencesRepository.getPreference('filter')).toBe('high-contrast');

    // Update aspect ratio
    act(() => {
      useCaptureStore.getState().setAspectRatio('16:9');
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });

    expect(await preferencesRepository.getPreference('aspectRatio')).toBe('16:9');

    // Update sound
    act(() => {
      useUIStore.getState().setSoundEnabled(true);
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });

    expect(await preferencesRepository.getPreference('sound')).toBe(true);

    // Update mirror selfies
    act(() => {
      useCameraStore.getState().setMirrorSelfies(false);
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });

    expect(await preferencesRepository.getPreference('mirrorSelfies')).toBe(false);
  });
});
