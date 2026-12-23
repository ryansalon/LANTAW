import { getAssetBaseUrl } from './dataLoader';

export const LANTAW_DATA_CACHE_NAME = 'lantaw-data-v1';

export const LANTAW_DATA_FILENAMES = [
  'dataset-manifest.json',
  'camiguin-boundaries.geojson',
  'camiguin-hazards-query.geojson',
  'camiguin-poi.geojson',
  'camiguin-roads.geojson',
  'camiguin-history.geojson',
] as const;

export const LANTAW_DATA_URLS = LANTAW_DATA_FILENAMES.map(
  (filename) => `/data/${filename}`,
);

export interface OfflineCacheStatus {
  supported: boolean;
  registered: boolean;
  cachedDataFiles: number;
  totalDataFiles: number;
  isOnline: boolean;
}

export interface PrecacheResult {
  cachedCount: number;
  totalCount: number;
  failedUrls: string[];
}

function getDataUrlsForBase(assetBaseUrl?: string): string[] {
  const base = getAssetBaseUrl(assetBaseUrl);
  return LANTAW_DATA_FILENAMES.map((filename) => `${base}/${filename}`);
}

export async function registerLantawServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  // Never register SW during Vite dev to avoid interfering with HMR.
  if (import.meta.env.DEV) {
    return null;
  }

  const doRegister = async (): Promise<ServiceWorkerRegistration | null> => {
    try {
      return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    } catch {
      return null;
    }
  };

  if (document.readyState === 'complete') {
    return doRegister();
  }

  return new Promise((resolve) => {
    window.addEventListener(
      'load',
      () => {
        void doRegister().then(resolve);
      },
      { once: true },
    );
  });
}

export async function getOfflineCacheStatus(
  assetBaseUrl?: string,
): Promise<OfflineCacheStatus> {
  const totalDataFiles = LANTAW_DATA_FILENAMES.length;
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

  if (typeof window === 'undefined') {
    return {
      supported: false,
      registered: false,
      cachedDataFiles: 0,
      totalDataFiles,
      isOnline,
    };
  }

  const swSupported = 'serviceWorker' in navigator;
  const cacheSupported = 'caches' in window;
  const supported = swSupported && cacheSupported;

  let registered = false;
  if (swSupported) {
    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      registered = Boolean(reg);
    } catch {
      registered = false;
    }
  }

  let cachedDataFiles = 0;
  if (cacheSupported) {
    try {
      const cache = await window.caches.open(LANTAW_DATA_CACHE_NAME);
      const urls = getDataUrlsForBase(assetBaseUrl);
      const matches = await Promise.all(urls.map((url) => cache.match(url)));
      cachedDataFiles = matches.filter(Boolean).length;
    } catch {
      cachedDataFiles = 0;
    }
  }

  return {
    supported,
    registered,
    cachedDataFiles,
    totalDataFiles,
    isOnline,
  };
}

export async function precacheIslandData(
  assetBaseUrl?: string,
): Promise<PrecacheResult> {
  const urls = getDataUrlsForBase(assetBaseUrl);
  if (typeof window === 'undefined' || !('caches' in window)) {
    return { cachedCount: 0, totalCount: urls.length, failedUrls: [...urls] };
  }

  const cache = await window.caches.open(LANTAW_DATA_CACHE_NAME);
  const failedUrls: string[] = [];
  let cachedCount = 0;

  await Promise.all(
    urls.map(async (url) => {
      try {
        const response = await fetch(url, { cache: 'reload' });
        if (!response.ok) {
          failedUrls.push(url);
          return;
        }
        await cache.put(url, response.clone());
        cachedCount += 1;
      } catch {
        failedUrls.push(url);
      }
    }),
  );

  // Ask active service worker to keep its precache warm if registered.
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({ type: 'PRECACHE_DATA' });
  }

  return {
    cachedCount,
    totalCount: urls.length,
    failedUrls,
  };
}
