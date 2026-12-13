import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { DesktopStudioWorkspace } from './DesktopStudioWorkspace';
import { useUIStore } from '../../stores/uiStore';
import { useGalleryStore } from '../../stores/galleryStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { getDB, closeDB } from '../../storage/db';
import { photoRepository } from '../../storage/photoRepository';
import { DEFAULT_ADJUSTMENT_VALUES } from '../../types/filter';
import { resolvePlatformExperience } from '../../hooks/usePlatformExperience';

describe('DesktopStudioWorkspace & Platform Experience', () => {
  beforeEach(async () => {
    const db = await getDB();
    await db.clear('photos');
    await db.clear('albums');
    useUIStore.getState().resetUI();
    useUIStore.setState({ desktopWorkspaceMode: 'studio' });
    useGalleryStore.getState().clearGallery();
    useDigicamStore.getState().resetDigicamSettings();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await closeDB();
  });

  it('classifies desktop >= 1024px as desktop-studio and mobile < 1024px as mobile-pwa', () => {
    expect(resolvePlatformExperience(1440)).toBe('desktop-studio');
    expect(resolvePlatformExperience(1024)).toBe('desktop-studio');
    expect(resolvePlatformExperience(390)).toBe('mobile-pwa');
  });

  it('renders 3-pane Studio layout with mode switcher, histogram, filmstrip, inspector tabs, and shortcuts modal', async () => {
    const saved = await photoRepository.savePhoto({
      blob: new Blob(['img-bytes'], { type: 'image/jpeg' }),
      rawBlob: new Blob(['raw-bytes'], { type: 'image/jpeg' }),
      filterId: 'classic',
      adjustments: DEFAULT_ADJUSTMENT_VALUES,
      aspectRatio: '4:3',
      width: 1600,
      height: 1200,
      filename: 'studio-test.jpg',
    });

    render(<DesktopStudioWorkspace />);

    expect(screen.getByTestId('desktop-studio-workspace')).toBeInTheDocument();
    expect(screen.getByTestId('studio-left-rail')).toBeInTheDocument();
    expect(screen.getByTestId('studio-stage-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('studio-right-inspector')).toBeInTheDocument();
    expect(screen.getByTestId('histogram-panel')).toBeInTheDocument();

    // Filmstrip loads saved photo
    await waitFor(() => {
      expect(screen.getByTestId(`studio-filmstrip-item-${saved.id}`)).toBeInTheDocument();
    });

    // Switch inspector tabs: BATCH, EXIF, EXPORT
    fireEvent.click(screen.getByTestId('studio-tab-batch'));
    expect(screen.getByTestId('batch-edit-panel')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('studio-tab-exif'));
    expect(screen.getByTestId('exif-metadata-panel')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('studio-tab-export'));
    expect(screen.getByTestId('export-controls-panel')).toBeInTheDocument();

    // Keyboard shortcut '?' opens ShortcutCheatsheetModal, 'Escape' closes it
    act(() => {
      fireEvent.keyDown(window, { key: '?' });
    });
    expect(screen.getByTestId('shortcut-cheatsheet-modal')).toBeInTheDocument();

    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    expect(screen.queryByTestId('shortcut-cheatsheet-modal')).not.toBeInTheDocument();

    // Keyboard shortcut '1' selects first film profile (ccd-01)
    act(() => {
      fireEvent.keyDown(window, { key: '1' });
    });
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-01');

    // Clicking CAMERA mode button switches desktopWorkspaceMode back to camera
    fireEvent.click(screen.getByTestId('mode-switch-camera'));
    expect(useUIStore.getState().desktopWorkspaceMode).toBe('camera');
  });
});
