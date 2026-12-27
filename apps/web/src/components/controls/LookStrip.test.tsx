import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LookStrip } from './LookStrip';
import { ALL_FILM_PROFILES } from '../../digicams/registry';
import { useDigicamStore } from '../../stores/digicamStore';
import { useUIStore } from '../../stores/uiStore';

describe('LookStrip', () => {
  beforeEach(() => {
    useUIStore.getState().resetUI();
    useDigicamStore.setState({ activeDigicamId: 'ccd-03', favoriteProfileIds: [], customProfiles: [] });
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
});
