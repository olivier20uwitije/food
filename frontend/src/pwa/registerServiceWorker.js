let reloadOnControllerChange = false;
let refreshing = false;
let updateNotified = false;

function notifyUpdateReady() {
  if (updateNotified) return;
  updateNotified = true;
  window.dispatchEvent(new Event('unimeal:update-ready'));
}

function watchInstallingWorker(worker) {
  if (!worker) return;

  function checkState() {
    if (worker.state === 'installed' && navigator.serviceWorker.controller) {
      notifyUpdateReady();
    }
  }

  worker.addEventListener('statechange', checkState);
  checkState();
}

export function registerServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (window.unimealDesktop?.isDesktop) return;
  if (!import.meta.env.PROD) return;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadOnControllerChange && !refreshing) {
      refreshing = true;
      window.location.reload();
    }
  });

  async function start() {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });

      if (registration.waiting && navigator.serviceWorker.controller) {
        notifyUpdateReady();
      }

      watchInstallingWorker(registration.installing);
      registration.addEventListener('updatefound', () => {
        watchInstallingWorker(registration.installing);
      });

      window.setInterval(() => {
        registration.update().catch(() => {});
      }, 60 * 60 * 1000);
    } catch (error) {
      console.warn('[PWA] Service worker registration failed.', error);
    }
  }

  if (document.readyState === 'complete') {
    start();
  } else {
    window.addEventListener('load', start, { once: true });
  }
}

export async function applyServiceWorkerUpdate() {
  if (!('serviceWorker' in navigator)) {
    window.location.reload();
    return;
  }

  const registration = await navigator.serviceWorker.getRegistration();

  if (!registration) {
    window.location.reload();
    return;
  }

  reloadOnControllerChange = true;

  if (registration.waiting) {
    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    window.setTimeout(() => {
      if (reloadOnControllerChange && !refreshing) window.location.reload();
    }, 5000);
  } else {
    window.location.reload();
  }
}
