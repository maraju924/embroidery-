export const PWA_INSTALLED_STORAGE_KEY = 'embroidery_hisab_pwa_installed_v1';
export const PWA_DISMISS_SESSION_KEY = 'embroidery_hisab_pwa_popup_dismissed_v1';

export interface InstalledSignals {
  isStandalone: boolean;
  isAndroidAppReferrer: boolean;
  storedInstalledFlag: boolean;
  windowAppInstalledFlag: boolean;
  hasDeferredPrompt: boolean;
}

/**
 * Resolves whether the app should be treated as installed on this device.
 * If Chromium fires `beforeinstallprompt` (and we are not in standalone mode),
 * that strictly proves the app is currently NOT installed (e.g. after uninstall).
 */
export function resolveInstalledState(signals: InstalledSignals): boolean {
  if (signals.isStandalone || signals.isAndroidAppReferrer || signals.windowAppInstalledFlag) {
    return true;
  }
  if (signals.hasDeferredPrompt) {
    return false;
  }
  return signals.storedInstalledFlag;
}

export interface InstallVisibilityInput {
  isInstalled: boolean;
  hasDeferredPrompt: boolean;
  isIOS: boolean;
  dismissedThisSession: boolean;
}

/**
 * Popup only appears when:
 * - App is NOT installed on this phone/device, AND
 * - User has not dismissed it in this session, AND
 * - Either native 1-click install (`beforeinstallprompt`) is ready OR user is on iOS Safari.
 */
export function shouldShowInstallPopup(input: InstallVisibilityInput): boolean {
  if (input.isInstalled || input.dismissedThisSession) {
    return false;
  }
  return input.hasDeferredPrompt || input.isIOS;
}

/**
 * In-app install button is hidden once installed, and shown whenever native install or iOS guide applies.
 */
export function shouldShowInstallButton(
  input: Pick<InstallVisibilityInput, 'isInstalled' | 'hasDeferredPrompt' | 'isIOS'>
): boolean {
  if (input.isInstalled) {
    return false;
  }
  return input.hasDeferredPrompt || input.isIOS;
}
