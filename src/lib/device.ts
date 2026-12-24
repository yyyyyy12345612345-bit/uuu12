/**
 * 📱 Device Detection Utility
 * Detects platform: Android, iOS, PWA, or Browser/Emulator
 */

export type DevicePlatform = 'android' | 'ios' | 'pwa' | 'browser' | 'emulator';

/**
 * Detect if the app is running as an installed PWA
 */
export function isPWA(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true ||
    document.referrer.startsWith('android-app://')
  );
}

/**
 * Detect Android device via User Agent
 */
export function isAndroid(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent);
}

/**
 * Detect iOS device via User Agent
 */
export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    // iPad OS 13+ reports as MacIntel but has touch
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

/**
 * Detect if running in an emulator or desktop browser
 */
export function isEmulatorOrDesktop(): boolean {
  if (typeof navigator === 'undefined') return true;
  const ua = navigator.userAgent.toLowerCase();
  const isMobile = isAndroid() || isIOS();
  const isEmulator =
    ua.includes('sdk') ||
    ua.includes('emulator') ||
    ua.includes('android sdk') ||
    (isAndroid() && /avd|sdk_gphone/i.test(ua));
  return !isMobile || isEmulator;
}

/**
 * Detect desktop platform (Windows, Mac, Linux)
 */
export function isDesktop(): boolean {
  if (typeof navigator === 'undefined') return true;
  return !isAndroid() && !isIOS();
}

export function isWindows(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /windows/i.test(navigator.userAgent);
}

export function isMac(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /macintosh|mac os x/i.test(navigator.userAgent);
}

export function getDeviceType(): 'desktop' | 'android' | 'ios' {
  if (isAndroid()) return 'android';
  if (isIOS()) return 'ios';
  return 'desktop';
}

export function isSamsungBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /samsungbrowser/i.test(navigator.userAgent);
}

export function isFirefoxMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /firefox|fxios/i.test(navigator.userAgent);
}

export function isSafariMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  return isIOS() && /safari/i.test(navigator.userAgent) && !/crios|fxios|opios/i.test(navigator.userAgent);
}

export function isChromeMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /chrome|crios/i.test(navigator.userAgent) && !/samsungbrowser|edg|opr/i.test(navigator.userAgent);
}

export function getMobileBrowserType(): 'safari' | 'chrome' | 'samsung' | 'firefox' | 'other' {
  if (isSamsungBrowser()) return 'samsung';
  if (isSafariMobile()) return 'safari';
  if (isFirefoxMobile()) return 'firefox';
  if (isChromeMobile()) return 'chrome';
  return 'other';
}


/**
 * Get the current platform
 */
export function getPlatform(): DevicePlatform {
  if (typeof window === 'undefined') return 'browser';
  
  // Check if already installed as PWA
  if (isPWA()) return 'pwa';
  
  const ua = navigator.userAgent.toLowerCase();
  
  // Emulator detection (Android SDK emulator)
  if (isAndroid() && /sdk|emulator|android sdk|avd|sdk_gphone/i.test(ua)) {
    return 'emulator';
  }
  
  if (isAndroid()) return 'android';
  if (isIOS()) return 'ios';
  
  return 'browser';
}

/**
 * Check if the app APK is already installed (Android)
 * Uses Intent URL scheme detection
 */
export async function isApkInstalled(): Promise<boolean> {
  if (!isAndroid() || isPWA()) return false;
  
  // Check localStorage flag set by the APK itself on install
  const installedFlag = localStorage.getItem('yaqeen_apk_installed');
  if (installedFlag === 'true') return true;
  
  // Try to detect via custom URL scheme (the APK should register this)
  return new Promise((resolve) => {
    let settled = false;
    let iframe: HTMLIFrameElement | null = null;

    const handleFocus = () => finish(true);

    const cleanup = () => {
      clearTimeout(timeout);
      window.removeEventListener('focus', handleFocus);
      if (iframe && iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
      iframe = null;
    };

    const finish = (installed: boolean) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(installed);
    };

    const timeout = setTimeout(() => finish(false), 800);

    try {
      window.addEventListener('focus', handleFocus, { once: true });
      iframe = document.createElement('iframe');
      iframe.style.display = 'none';
      iframe.src = 'yaqeen://check';
      document.body.appendChild(iframe);
    } catch {
      finish(false);
    }
  });
}

/**
 * Check if iOS PWA is already installed
 */
export function isIOSPWAInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  return (window.navigator as any).standalone === true;
}

/**
 * Get banner state from localStorage
 */
export function getBannerDismissed(type: 'apk' | 'pwa'): boolean {
  if (typeof localStorage === 'undefined') return false;
  const dismissed = localStorage.getItem(`banner_dismissed_${type}`);
  if (!dismissed) return false;
  // Reset after 3 days
  const dismissedAt = parseInt(dismissed);
  return Date.now() - dismissedAt < 3 * 24 * 60 * 60 * 1000;
}

export function setBannerDismissed(type: 'apk' | 'pwa'): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(`banner_dismissed_${type}`, Date.now().toString());
}
