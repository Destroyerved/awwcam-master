import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { CameraPicker } from './CameraPicker';
import { CAMERAS } from '../../digicams/registry';
import { useCaptureStore } from '../../stores/captureStore';
import { useDigicamStore } from '../../stores/digicamStore';

const shownCameras = () =>
  within(screen.getByRole('list')).queryAllByTestId(/^camera-card-/).map((card) => card.dataset.testid!.replace('camera-card-', ''));

describe('CameraPicker', () => {
  beforeEach(() => {
    useDigicamStore.setState({ favoriteProfileIds: [], customProfiles: [], dateStampChoice: null, cameraPaper: true });
    useCaptureStore.setState({ isFormatLocked: false });
    useDigicamStore.getState().setActiveDigicamId('film-08');
  });

  it('shows all 30 cameras with their year and kind', () => {
    render(<CameraPicker />);
    expect(shownCameras()).toEqual(CAMERAS.map(({ id }) => id));
    expect(screen.getByTestId('camera-card-cam-steel-shot')).toHaveAccessibleName('Steel Shot, 2004, 5 MP pocket digicam');
  });

  it('sorts them on shelves', () => {
    render(<CameraPicker />);
    fireEvent.click(screen.getByTestId('camera-shelf-instant'));
    expect(shownCameras()).toEqual(['cam-sunset', 'cam-leather-fold', 'cam-mini-instant']);
    fireEvent.click(screen.getByTestId('camera-shelf-faves'));
    expect(shownCameras()).toEqual([]);
    expect(screen.getByText(/Nothing here yet/)).toBeInTheDocument();
  });

  it('keeps a camera in its place when you heart it', () => {
    render(<CameraPicker />);
    fireEvent.click(screen.getByTestId('camera-fave-cam-toy'));
    expect(useDigicamStore.getState().favoriteProfileIds).toEqual(['cam-toy']);
    expect(shownCameras()).toEqual(CAMERAS.map(({ id }) => id));
    fireEvent.click(screen.getByTestId('camera-shelf-faves'));
    expect(shownCameras()).toEqual(['cam-toy']);
  });

  it('picks a camera up in its own shape and puts it away again', () => {
    render(<CameraPicker />);
    expect(screen.queryByTestId('camera-in-use')).toBeNull();

    fireEvent.click(screen.getByTestId('camera-card-cam-sunset'));
    expect(useDigicamStore.getState().activeDigicamId).toBe('cam-sunset');
    expect(useCaptureStore.getState().aspectRatio).toBe('1:1');
    fireEvent.click(screen.getByTestId('camera-card-cam-steel-shot'));

    fireEvent.click(screen.getByTestId('camera-put-away'));
    expect(useDigicamStore.getState().activeDigicamId).toBe('film-08');
    expect(screen.queryByTestId('camera-in-use')).toBeNull();
  });

  it('has a switch for the paper, but only for cameras that print on paper', () => {
    render(<CameraPicker />);
    fireEvent.click(screen.getByTestId('camera-card-cam-steel-shot'));
    expect(screen.queryByTestId('camera-paper-switch')).toBeNull();

    fireEvent.click(screen.getByTestId('camera-card-cam-sunset'));
    fireEvent.click(screen.getByTestId('camera-paper-switch'));
    expect(useDigicamStore.getState().cameraPaper).toBe(false);
  });

  it('sets how strong the camera is and shows its details', () => {
    render(<CameraPicker />);
    fireEvent.click(screen.getByTestId('camera-card-cam-toy'));
    fireEvent.change(screen.getByTestId('camera-strength'), { target: { value: '0.4' } });
    expect(useDigicamStore.getState().digicamSettings.filmStrength).toBe(0.4);

    fireEvent.click(screen.getByTestId('camera-tune'));
    expect(screen.getByTestId('digicam-setting-sharpness')).toBeInTheDocument();
    expect(screen.getByTestId('digicam-setting-datestamp-toggle')).toBeInTheDocument();
    expect(screen.queryByTestId('digicam-setting-strength')).toBeNull();
  });
});
