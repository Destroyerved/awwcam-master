import type { FC } from 'react';
import { InstallHint } from './InstallHint';
import { UpdateToast } from './UpdateToast';
import { isNativeApp } from './platform';

/**
 * PWA chrome that lives outside <App />: service worker updates and the install hint.
 * The Android app bundles its assets in the APK, so it needs neither.
 */
export const PwaPrompts: FC = () => {
  if (isNativeApp()) return null;

  return (
    <>
      {!import.meta.env.DEV && <UpdateToast />}
      <InstallHint />
    </>
  );
};
