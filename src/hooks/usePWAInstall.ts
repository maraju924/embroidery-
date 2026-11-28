import { useCallback, useEffect, useState } from 'react';
import {
  PWA_DISMISS_SESSION_KEY,
  PWA_INSTALLED_STORAGE_KEY,
  resolveInstalledState,
  shouldShowInstallButton,
  shouldShowInstallPopup,
} from '../utils/pwa';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __pwaDeferredPrompt?: BeforeInstallPromptEvent | null;
    __pwaAppInstalled?: boolean;
  }
}

interface NavigatorWithRelatedApps extends Navigator {
  standalone?: boolean;
  getInstalledRelatedApps?: () => Promise<Array<{ platform: string; url?: string; id?: string }>>;
}

interface SharedPWAState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isInstalling: boolean;
  dismissedThisSession: boolean;
}

function detectStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as NavigatorWithRelatedApps;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    nav.standalone === true
  );
}

function detectIOSDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isAppleMobile = /iphone|ipad|ipod/.test(ua);
  const isIPadOS =
    window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1;
  return isAppleMobile || isIPadOS;
}

function readStoredFlag(storage: 'local' | 'session', key: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const store = storage === 'local' ? window.localStorage : window.sessionStorage;
    return store.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeStoredFlag(storage: 'local' | 'session', key: string, enabled: boolean) {
  if (typeof window === 'undefined') return;
  try {
    const store = storage === 'local' ? window.localStorage : window.sessionStorage;
    if (enabled) {
      store.setItem(key, '1');
    } else {
      store.removeItem(key);
    }
  } catch {
    // Ignore storage access restrictions
  }
}

function createInitialState(): SharedPWAState {
  if (typeof window === 'undefined') {
    return {
      deferredPrompt: null,
      isInstalled: false,
      isInstalling: false,
      dismissedThisSession: false,
    };
  }

  const isStandalone = detectStandaloneMode();
  const isAndroidAppReferrer = document.referrer.startsWith('android-app://');
  const deferredPrompt = window.__pwaDeferredPrompt ?? null;
  const storedInstalledFlag = readStoredFlag('local', PWA_INSTALLED_STORAGE_KEY);
  const windowAppInstalledFlag = Boolean(window.__pwaAppInstalled);

  const isInstalled = resolveInstalledState({
    isStandalone,
    isAndroidAppReferrer,
    storedInstalledFlag,
    windowAppInstalledFlag,
    hasDeferredPrompt: Boolean(deferredPrompt),
  });

  // Persist installed flag immediately when launched as an installed app
  if (isStandalone || isAndroidAppReferrer || windowAppInstalledFlag) {
    writeStoredFlag('local', PWA_INSTALLED_STORAGE_KEY, true);
  }

  return {
    deferredPrompt,
    isInstalled,
    isInstalling: false,
    dismissedThisSession: readStoredFlag('session', PWA_DISMISS_SESSION_KEY),
  };
}

let sharedState: SharedPWAState = createInitialState();
const stateListeners = new Set<(next: SharedPWAState) => void>();

function setSharedState(updater: (prev: SharedPWAState) => SharedPWAState) {
  sharedState = updater(sharedState);
  stateListeners.forEach((listener) => listener(sharedState));
}

function markInstalledPermanently() {
  if (typeof window !== 'undefined') {
    window.__pwaDeferredPrompt = null;
    window.__pwaAppInstalled = true;
  }
  writeStoredFlag('local', PWA_INSTALLED_STORAGE_KEY, true);
  setSharedState((prev) => ({
    ...prev,
    deferredPrompt: null,
    isInstalled: true,
    isInstalling: false,
  }));
}

let listenersAttached = false;

function attachGlobalPWAListeners() {
  if (typeof window === 'undefined' || listenersAttached) return;
  listenersAttached = true;

  const onPromptCaptured = (evt: BeforeInstallPromptEvent | null) => {
    if (!evt) return;
    // Chromium only fires beforeinstallprompt when the app is NOT installed on the device
    writeStoredFlag('local', PWA_INSTALLED_STORAGE_KEY, false);
    setSharedState((prev) => ({
      ...prev,
      deferredPrompt: evt,
      isInstalled: detectStandaloneMode(),
    }));
  };

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    const promptEvent = e as BeforeInstallPromptEvent;
    window.__pwaDeferredPrompt = promptEvent;
    onPromptCaptured(promptEvent);
  });

  window.addEventListener('pwa-prompt-ready', () => {
    onPromptCaptured(window.__pwaDeferredPrompt ?? null);
  });

  window.addEventListener('appinstalled', () => {
    markInstalledPermanently();
  });

  window.addEventListener('pwa-installed-state', () => {
    markInstalledPermanently();
  });

  const standaloneMedia = window.matchMedia('(display-mode: standalone)');
  standaloneMedia.addEventListener('change', (e: MediaQueryListEvent) => {
    if (e.matches) {
      markInstalledPermanently();
    }
  });

  // Check Chromium getInstalledRelatedApps API if supported
  const nav = window.navigator as NavigatorWithRelatedApps;
  if (typeof nav.getInstalledRelatedApps === 'function') {
    nav
      .getInstalledRelatedApps()
      .then((apps) => {
        if (Array.isArray(apps) && apps.length > 0) {
          markInstalledPermanently();
        }
      })
      .catch(() => {
        // Ignore browser restriction errors
      });
  }
}

export function usePWAInstall() {
  const [state, setState] = useState<SharedPWAState>(() => {
    attachGlobalPWAListeners();
    return sharedState;
  });
  const [isIOS] = useState<boolean>(detectIOSDevice);
  const [showGuideModal, setShowGuideModal] = useState<boolean>(false);

  useEffect(() => {
    attachGlobalPWAListeners();
    const sync = (next: SharedPWAState) => setState(next);
    stateListeners.add(sync);

    // Sync in case index.html script captured prompt right before mount
    if (window.__pwaDeferredPrompt && !sharedState.deferredPrompt) {
      setSharedState((prev) => ({
        ...prev,
        deferredPrompt: window.__pwaDeferredPrompt ?? null,
        isInstalled: detectStandaloneMode(),
      }));
    } else if (window.__pwaAppInstalled && !sharedState.isInstalled) {
      markInstalledPermanently();
    }

    return () => {
      stateListeners.delete(sync);
    };
  }, []);

  const dismissPopup = useCallback(() => {
    writeStoredFlag('session', PWA_DISMISS_SESSION_KEY, true);
    setSharedState((prev) => ({
      ...prev,
      dismissedThisSession: true,
    }));
  }, []);

  const markAlreadyInstalled = useCallback(() => {
    setShowGuideModal(false);
    markInstalledPermanently();
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'guide'> => {
    const promptEvt = sharedState.deferredPrompt || window.__pwaDeferredPrompt || null;
    if (promptEvt) {
      setSharedState((prev) => ({ ...prev, isInstalling: true }));
      try {
        await promptEvt.prompt();
        const { outcome } = await promptEvt.userChoice;
        if (outcome === 'accepted') {
          markInstalledPermanently();
          return 'accepted';
        }
        setSharedState((prev) => ({ ...prev, isInstalling: false }));
        return 'dismissed';
      } catch {
        setSharedState((prev) => ({ ...prev, isInstalling: false }));
        return 'dismissed';
      }
    }

    // Only iOS Safari needs manual Add to Home Screen instructions
    if (isIOS) {
      setShowGuideModal(true);
      return 'guide';
    }

    return 'dismissed';
  }, [isIOS]);

  const closeGuideModal = useCallback(() => {
    setShowGuideModal(false);
  }, []);

  const hasDeferredPrompt = Boolean(state.deferredPrompt);

  const showPopup = shouldShowInstallPopup({
    isInstalled: state.isInstalled,
    hasDeferredPrompt,
    isIOS,
    dismissedThisSession: state.dismissedThisSession,
  });

  const showButton = shouldShowInstallButton({
    isInstalled: state.isInstalled,
    hasDeferredPrompt,
    isIOS,
  });

  return {
    isInstallable: hasDeferredPrompt,
    isInstalled: state.isInstalled,
    isInstalling: state.isInstalling,
    isIOS,
    showPopup,
    showButton,
    dismissPopup,
    markAlreadyInstalled,
    showGuideModal,
    closeGuideModal,
    install,
  };
}
