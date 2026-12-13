import type { PlatformKind } from '@awwcam/shared-types';

/**
 * Runtime platform detection for install prompts, capability heuristics, and studio layout.
 */

/** True when running as an installed home-screen app (iOS or Android PWA). */
export function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  return typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
}

/** True on iPhone, iPod and iPad (including iPadOS, which reports itself as a Mac). */
export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) return true;
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

/**
 * True on iOS/iPadOS Safari or WebKit browsers where Safari rules govern
 * camera permissions, storage, and WebRTC MediaStreamTrack capabilities.
 */
export function isIosSafari(): boolean {
  if (!isIosDevice() || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isSafariEngine = /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
  // All iOS browsers use WebKit; standalone iOS PWAs also omit "Safari" in some UA strings.
  return isSafariEngine || isStandaloneDisplay();
}

/** True when primary input is touch / coarse pointer. */
export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) return true;
  if (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) {
    return true;
  }
  return 'ontouchstart' in window;
}

/** True inside the Capacitor Android shell, where the web app ships with the APK. */
export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const capacitor = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(capacitor?.isNativePlatform?.());
}

/** Maps runtime browser context to the shared-types PlatformKind enum. */
export function getPlatformKind(): PlatformKind {
  if (isNativeApp()) return 'android-native';
  if (isIosDevice()) return 'ios-pwa';
  return 'desktop-pwa';
}
