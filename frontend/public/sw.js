/* UniMeal service worker — app shell caching, offline fallback and safe API passthrough. */
const CACHE_PREFIX = 'unimeal-pwa-';
const STATIC_CACHE = `${CACHE_PREFIX}static-v1`;
const RUNTIME_CACHE = `${CACHE_PREFIX}runtime-v1`;

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-192.png',
  '/icons/maskable-512.png',
  '/icons/apple-touch-icon.png',
];

const STATIC_DESTINATIONS = new Set(['script', 'style', 'image', 'font', 'manifest']);
const STATIC_EXTENSIONS = /\.(?:css|js|mjs|png|jpe?g|svg|webp|avif|gif|ico|woff2?|ttf|otf|webmanifest)$/i;

async function precache(cache, url) {
  try {
    const response = await fetch(new Request(url, { cache: 'reload' }));
    if (response.ok) await cache.put(url, response.clone());
    return response;
  } catch {
    /* A missing optional asset must not block service worker installation. */
    return null;
  }
}

function extractShellAssets(html) {
  const assets = new Set();
  const pattern = /(?:src|href)="(\/[^"]+\.(?:js|css))"/g;
  let match = pattern.exec(html);

  while (match) {
    assets.add(match[1]);
    match = pattern.exec(html);
  }

  return [...assets];
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      const indexResponse = await precache(cache, '/index.html');
      const shellAssets = indexResponse ? extractShellAssets(await indexResponse.text()) : [];

      await Promise.all(
        [...PRECACHE_URLS.filter((url) => url !== '/index.html'), ...shellAssets].map((url) =>
          precache(cache, url)
        )
      );
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== STATIC_CACHE && key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response && (response.ok || response.type === 'opaque')) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    return Response.error();
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  const network = fetch(request)
    .then(async (response) => {
      if (response && (response.ok || response.type === 'opaque')) {
        await cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);

  return cached || network || Response.error();
}

async function networkFirstNavigation(request) {
  const cache = await caches.open(STATIC_CACHE);

  try {
    const response = await fetch(request);

    if (response && response.ok) {
      const url = new URL(request.url);
      if (url.pathname === '/') {
        await cache.put('/index.html', response.clone());
      }
      return response;
    }

    if (response && (response.status === 404 || response.status === 405)) {
      const shell = await cache.match('/index.html');
      if (shell) return shell;
    }

    return response;
  } catch {
    return (
      (await cache.match(request.url)) ||
      (await cache.match('/index.html')) ||
      (await cache.match('/offline.html')) ||
      Response.error()
    );
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.pathname === '/sw.js') return;

  if (url.origin !== self.location.origin) {
    if (STATIC_DESTINATIONS.has(request.destination)) {
      event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE));
    }
    return;
  }

  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (request.destination === 'video' || request.destination === 'audio') return;

  if (STATIC_DESTINATIONS.has(request.destination) || STATIC_EXTENSIONS.test(url.pathname)) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
  }
});
