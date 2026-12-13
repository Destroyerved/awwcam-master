import { useEffect, useState } from 'react';
import {
  isIosDevice,
  isIosSafari,
  isStandaloneDisplay,
  isTouchDevice,
} from '../pwa/platform';

export type PlatformExperience = 'ios-pwa' | 'mobile-pwa' | 'desktop-studio';

export interface PlatformExperienceInfo {
  experience: PlatformExperience;
  isDesktopStudio: boolean;
  isIosPwa: boolean;
  isMobilePwa: boolean;
  isStandalone: boolean;
  isTouch: boolean;
  viewportWidth: number;
  viewportHeight: number;
}

export function resolvePlatformExperience(
  viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280
): PlatformExperience {
  if (isIosDevice() || isIosSafari()) {
    return 'ios-pwa';
  }
  if (viewportWidth >= 1024) {
    return 'desktop-studio';
  }
  return 'mobile-pwa';
}

export function usePlatformExperience(): PlatformExperienceInfo {
  const [size, setSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const update = () => {
      setSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  const experience = resolvePlatformExperience(size.width);

  return {
    experience,
    isDesktopStudio: experience === 'desktop-studio',
    isIosPwa: experience === 'ios-pwa',
    isMobilePwa: experience === 'mobile-pwa',
    isStandalone: isStandaloneDisplay(),
    isTouch: isTouchDevice(),
    viewportWidth: size.width,
    viewportHeight: size.height,
  };
}
