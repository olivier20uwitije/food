import { useEffect, useState } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import { Button } from '../components/ui';
import { getDeferredPrompt, isStandalone, promptInstall, subscribeInstallPrompt } from './install';
import { applyServiceWorkerUpdate } from './registerServiceWorker';

const DISMISS_KEY = 'unimeal_install_dismissed_at';
const DISMISS_DURATION = 1000 * 60 * 60 * 24 * 7;

function wasDismissedRecently() {
  try {
    const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return dismissedAt > 0 && Date.now() - dismissedAt < DISMISS_DURATION;
  } catch {
    return false;
  }
}

export default function PWAInstallPrompt() {
  const [installAvailable, setInstallAvailable] = useState(Boolean(getDeferredPrompt()));
  const [installed, setInstalled] = useState(isStandalone);
  const [dismissed, setDismissed] = useState(wasDismissedRecently);
  const [installing, setInstalling] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    function syncInstallState() {
      setInstallAvailable(Boolean(getDeferredPrompt()));
      setInstalled(isStandalone());
    }

    function handleUpdateReady() {
      setUpdateReady(true);
    }

    syncInstallState();
    const unsubscribe = subscribeInstallPrompt(syncInstallState);
    const displayMode = window.matchMedia?.('(display-mode: standalone)');
    const handleDisplayMode = () => setInstalled(isStandalone());

    window.addEventListener('unimeal:update-ready', handleUpdateReady);
    displayMode?.addEventListener?.('change', handleDisplayMode);

    return () => {
      unsubscribe();
      window.removeEventListener('unimeal:update-ready', handleUpdateReady);
      displayMode?.removeEventListener?.('change', handleDisplayMode);
    };
  }, []);

  async function handleInstall() {
    setInstalling(true);
    const outcome = await promptInstall();
    setInstalling(false);

    if (outcome !== 'unavailable') {
      setInstallAvailable(false);
    }
  }

  function handleDismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* Storage can be unavailable in private browsing. */
    }
    setDismissed(true);
  }

  async function handleUpdate() {
    setUpdating(true);
    await applyServiceWorkerUpdate();
  }

  const showInstall = installAvailable && !installed && !dismissed;

  if (!showInstall && !(updateReady && !updateDismissed)) return null;

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-3 z-[80] flex flex-col gap-2 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[23rem]">
      {updateReady && !updateDismissed && (
        <section
          className="pointer-events-auto rounded-2xl border border-navy-100 bg-white p-4 shadow-soft animate-fade-up dark:border-navy-700 dark:bg-navy-900"
          aria-label="Application update available"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-700 dark:bg-navy-800 dark:text-navy-200">
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-navy-900 dark:text-white">Update available</h2>
              <p className="mt-1 text-xs leading-5 text-navy-500 dark:text-navy-400">
                A new version of UniMeal is ready. Update now to load the latest features and fixes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setUpdateDismissed(true)}
              className="rounded-lg p-1.5 text-navy-400 transition hover:bg-navy-50 hover:text-navy-700 dark:hover:bg-navy-800 dark:hover:text-navy-100"
              aria-label="Dismiss update notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 flex items-center justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setUpdateDismissed(true)} disabled={updating}>
              Later
            </Button>
            <Button variant="primary" size="sm" onClick={handleUpdate} loading={updating}>
              Update now
            </Button>
          </div>
        </section>
      )}

      {showInstall && (
        <section
          className="pointer-events-auto rounded-2xl border border-navy-100 bg-white p-4 shadow-soft animate-fade-up dark:border-navy-700 dark:bg-navy-900"
          aria-label="Install UniMeal"
        >
          <div className="flex items-start gap-3">
            <img
              src="/icons/icon-192.png"
              alt=""
              width="44"
              height="44"
              className="h-11 w-11 shrink-0 rounded-xl"
            />
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-navy-900 dark:text-white">Install UniMeal</h2>
              <p className="mt-1 text-xs leading-5 text-navy-500 dark:text-navy-400">
                Add UniMeal to your device for standalone access to your meal card and dashboard.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              className="rounded-lg p-1.5 text-navy-400 transition hover:bg-navy-50 hover:text-navy-700 dark:hover:bg-navy-800 dark:hover:text-navy-100"
              aria-label="Dismiss install prompt"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 flex items-center justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={handleDismiss} disabled={installing}>
              Not now
            </Button>
            <Button variant="gold" size="sm" onClick={handleInstall} loading={installing}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Install app
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
