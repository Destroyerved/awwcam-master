import { beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { LookStrip } from './LookStrip';
import { ALL_FILM_PROFILES, CAMERAS } from '../../digicams/registry';
import { useDigicamStore } from '../../stores/digicamStore';
import { useUIStore } from '../../stores/uiStore';

describe('LookStrip', () => {
  beforeEach(() => {
    useUIStore.getState().resetUI();
    useDigicamStore.setState({ favoriteProfileIds: [], customProfiles: [] });
    useDigicamStore.getState().setActiveDigicamId('ccd-03');
    render(<LookStrip />);
  });

  it('shows every look', () => {
    ALL_FILM_PROFILES.forEach((look) => expect(screen.getByTestId(`look-tile-${look.id}`)).toBeInTheDocument());
  });

  it('uses a look with one tap', () => {
    fireEvent.click(screen.getByTestId('look-tile-film-08'));
    expect(useDigicamStore.getState().activeDigicamId).toBe('film-08');
    expect(screen.getByTestId('look-tile-film-08')).toHaveAttribute('aria-pressed', 'true');
    expect(useUIStore.getState().activeSidebar).toBe('none');
  });

  it('opens the settings of the look in use with a second tap', () => {
    fireEvent.click(screen.getByTestId('look-tile-ccd-03'));
    expect(useUIStore.getState().activeSidebar).toBe('digicam');
  });

  it('opens the cameras and the looks from the tiles in front', () => {
    fireEvent.click(screen.getByTestId('look-strip-cameras'));
    expect(useUIStore.getState().activeSidebar).toBe('cameras');
    fireEvent.click(screen.getByTestId('look-strip-all'));
    expect(useUIStore.getState().activeSidebar).toBe('digicam');
  });

  it('shows the cameras while you use one', () => {
    act(() => useDigicamStore.getState().setActiveDigicamId('cam-toy'));
    CAMERAS.forEach((camera) => expect(screen.getByTestId(`look-tile-${camera.id}`)).toBeInTheDocument());
    expect(screen.queryByTestId('look-tile-ccd-03')).toBeNull();

    fireEvent.click(screen.getByTestId('look-tile-cam-toy'));
    expect(useUIStore.getState().activeSidebar).toBe('cameras');
  });
});
