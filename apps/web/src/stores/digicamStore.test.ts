import { beforeEach, describe, expect, it } from 'vitest';
import { useDigicamStore } from './digicamStore';

const store = () => useDigicamStore.getState();

describe('digicamStore', () => {
  beforeEach(() => {
    useDigicamStore.setState({ customProfiles: [], dateStampChoice: null, cameraPaper: true, lastLookId: 'ccd-03' });
    store().setActiveDigicamId('ccd-03');
  });

  it('goes back to the look from before the first camera', () => {
    store().setActiveDigicamId('film-16');
    store().setActiveDigicamId('cam-toy');
    store().setActiveDigicamId('cam-box');
    store().putCameraAway();
    expect(store().activeDigicamId).toBe('film-16');

    store().putCameraAway();
    expect(store().activeDigicamId).toBe('film-16');
  });

  it('leaves the date to the camera until you switch it yourself', () => {
    expect(store().digicamSettings.dateStamp).toBe(true);
    // Box cameras never had a date
    store().setActiveDigicamId('cam-box');
    expect(store().digicamSettings.dateStamp).toBe(false);

    store().setActiveDigicamId('ccd-01');
    store().setDigicamSetting('dateStamp', false);
    store().setActiveDigicamId('film-08');
    expect(store().digicamSettings.dateStamp).toBe(false);
    store().resetDigicamSettings();
    expect(store().digicamSettings.dateStamp).toBe(false);
  });
});
