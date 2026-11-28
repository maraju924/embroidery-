import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveInstalledState,
  shouldShowInstallButton,
  shouldShowInstallPopup,
} from './pwa';

test('resolveInstalledState treats standalone, TWA referrer, and stored flag as installed', () => {
  assert.equal(
    resolveInstalledState({
      isStandalone: true,
      isAndroidAppReferrer: false,
      storedInstalledFlag: false,
      windowAppInstalledFlag: false,
      hasDeferredPrompt: false,
    }),
    true
  );

  assert.equal(
    resolveInstalledState({
      isStandalone: false,
      isAndroidAppReferrer: false,
      storedInstalledFlag: true,
      windowAppInstalledFlag: false,
      hasDeferredPrompt: false,
    }),
    true
  );

  assert.equal(
    resolveInstalledState({
      isStandalone: false,
      isAndroidAppReferrer: true,
      storedInstalledFlag: false,
      windowAppInstalledFlag: false,
      hasDeferredPrompt: false,
    }),
    true
  );
});

test('resolveInstalledState recovers when user uninstalls and Chrome fires beforeinstallprompt again', () => {
  assert.equal(
    resolveInstalledState({
      isStandalone: false,
      isAndroidAppReferrer: false,
      storedInstalledFlag: true,
      windowAppInstalledFlag: false,
      hasDeferredPrompt: true,
    }),
    false
  );
});

test('shouldShowInstallPopup suppresses popup whenever installed or when Android Chrome has no native prompt', () => {
  assert.equal(
    shouldShowInstallPopup({
      isInstalled: true,
      hasDeferredPrompt: true,
      isIOS: false,
      dismissedThisSession: false,
    }),
    false
  );

  assert.equal(
    shouldShowInstallPopup({
      isInstalled: false,
      hasDeferredPrompt: false,
      isIOS: false,
      dismissedThisSession: false,
    }),
    false
  );

  assert.equal(
    shouldShowInstallPopup({
      isInstalled: false,
      hasDeferredPrompt: true,
      isIOS: false,
      dismissedThisSession: false,
    }),
    true
  );

  assert.equal(
    shouldShowInstallPopup({
      isInstalled: false,
      hasDeferredPrompt: true,
      isIOS: false,
      dismissedThisSession: true,
    }),
    false
  );

  assert.equal(
    shouldShowInstallPopup({
      isInstalled: false,
      hasDeferredPrompt: false,
      isIOS: true,
      dismissedThisSession: false,
    }),
    true
  );
});

test('shouldShowInstallButton hides completely when installed', () => {
  assert.equal(
    shouldShowInstallButton({ isInstalled: true, hasDeferredPrompt: true, isIOS: false }),
    false
  );
  assert.equal(
    shouldShowInstallButton({ isInstalled: false, hasDeferredPrompt: true, isIOS: false }),
    true
  );
  assert.equal(
    shouldShowInstallButton({ isInstalled: false, hasDeferredPrompt: false, isIOS: true }),
    true
  );
  assert.equal(
    shouldShowInstallButton({ isInstalled: false, hasDeferredPrompt: false, isIOS: false }),
    false
  );
});
