const CACHE_VERSION = 'v2';
const STATIC_CACHE = `lantaw-static-${CACHE_VERSION}`;
const DATA_CACHE = `lantaw-data-${CACHE_VERSION}`;
const API_CACHE = `lantaw-api-${CACHE_VERSION}`;
const ACTIVE_CACHES = new Set([STATIC_CACHE, DATA_CACHE, API_CACHE]);

const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/lantaw-icon.svg',
];

const DATA_ASSETS = [
  '/data/dataset-manifest.json',
  '/data/camiguin-boundaries.geojson',
  '/data/camiguin-hazards-query.geojson',
  '/data/camiguin-poi.geojson',
  '/data/camiguin-roads.geojson',
  '/data/camiguin-history.geojson',
  '/data/camiguin-places.geojson',
];

async function precacheList(cacheName, urls) {
  const cache = await caches.open(cacheName);
  await Promise.allSettled(
    urls.map(async (url) => {
      const response = await fetch(url, { cache: 'reload' });
      if (response.ok && response.type === 'basic') {
        await cache.put(url, response.clone());
      }
    }),
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      precacheList(STATIC_CACHE, SHELL_ASSETS),
      precacheList(DATA_CACHE, DATA_ASSETS),
    ]).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('lantaw-') && !ACTIVE_CACHES.has(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (data && data.type === 'PRECACHE_DATA') {
    event.waitUntil(precacheList(DATA_CACHE, DATA_ASSETS));
  }
});

async function cacheFirstWithBackgroundRefresh(request, cacheName, event) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  const refreshPromise = fetch(request)
    .then(async (response) => {
      if (response && response.ok && response.type === 'basic') {
        await cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    event.waitUntil(refreshPromise);
    return cached;
  }

  const networkResponse = await refreshPromise;
  if (networkResponse) {
    return networkResponse;
  }

  return new Response('Offline — resource not cached.', {
    status: 503,
    statusText: 'Service Unavailable',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

async function networkFirstWithCacheFallback(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === 'basic') {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) {
      return cached;
    }
    return new Response(
      JSON.stringify({
        error: 'offline',
        message: 'Offline — no cached telemetry available.',
      }),
      {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      },
    );
  }
}

async function navigationNetworkFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === 'basic') {
      await cache.put('/index.html', response.clone());
    }
    return response;
  } catch {
    const cached =
      (await cache.match('/index.html')) || (await cache.match('/'));
    if (cached) {
      return cached;
    }
    return new Response('Offline — LANTAW app shell unavailable.', {
      status: 503,
      statusText: 'Service Unavailable',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Never intercept non-HTTP(S) or cross-origin requests (e.g. map tiles, PMTiles CDN, fonts).
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/api/v1/')) {
    event.respondWith(networkFirstWithCacheFallback(request, API_CACHE));
    return;
  }

  if (url.pathname.startsWith('/data/')) {
    event.respondWith(
      cacheFirstWithBackgroundRefresh(request, DATA_CACHE, event),
    );
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(navigationNetworkFirst(request));
    return;
  }

  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.webmanifest' ||
    /\.(?:js|css|svg|png|webp|jpg|jpeg|woff2?)$/i.test(url.pathname)
  ) {
    event.respondWith(
      cacheFirstWithBackgroundRefresh(request, STATIC_CACHE, event),
    );
  }
});
