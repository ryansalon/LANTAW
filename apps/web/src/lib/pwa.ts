import { useCallback, useEffect, useState } from 'react';
import { getAssetBaseUrl } from './dataLoader';

export const LANTAW_STATIC_CACHE_NAME = 'lantaw-static-v2';
export const LANTAW_DATA_CACHE_NAME = 'lantaw-data-v2';

export const LANTAW_DATA_FILENAMES = [
  'dataset-manifest.json',
  'camiguin-boundaries.geojson',
  'camiguin-hazards-query.geojson',
  'camiguin-poi.geojson',
  'camiguin-roads.geojson',
  'camiguin-history.geojson',
  'camiguin-places.geojson',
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

function getCurrentShellAndBundleUrls(): string[] {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return [];
  }

  const origin = window.location.origin;
  const urls = new Set<string>(['/', '/index.html']);

  const addIfSameOrigin = (rawUrl: string | null | undefined) => {
    if (!rawUrl) return;
    try {
      const parsed = new URL(rawUrl, origin);
      if (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        parsed.origin === origin
      ) {
        urls.add(parsed.href);
      }
    } catch {
      // Ignore malformed URLs
    }
  };

  document
    .querySelectorAll<HTMLScriptElement>('script[src]')
    .forEach((script) => addIfSameOrigin(script.src || script.getAttribute('src')));

  document
    .querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"][href]')
    .forEach((link) => addIfSameOrigin(link.href || link.getAttribute('href')));

  return [...urls];
}

export async function precacheIslandData(
  assetBaseUrl?: string,
): Promise<PrecacheResult> {
  const dataUrls = getDataUrlsForBase(assetBaseUrl);
  if (typeof window === 'undefined' || !('caches' in window)) {
    return {
      cachedCount: 0,
      totalCount: dataUrls.length,
      failedUrls: [...dataUrls],
    };
  }

  const staticUrls = getCurrentShellAndBundleUrls();
  const [dataCache, staticCache] = await Promise.all([
    window.caches.open(LANTAW_DATA_CACHE_NAME),
    window.caches.open(LANTAW_STATIC_CACHE_NAME),
  ]);
  const failedUrls: string[] = [];
  let cachedCount = 0;

  await Promise.all([
    ...dataUrls.map(async (url) => {
      try {
        const response = await fetch(url, { cache: 'reload' });
        if (!response.ok || (response.type && response.type !== 'basic')) {
          failedUrls.push(url);
          return;
        }
        await dataCache.put(url, response.clone());
        cachedCount += 1;
      } catch {
        failedUrls.push(url);
      }
    }),
    ...staticUrls.map(async (url) => {
      try {
        const response = await fetch(url);
        if (!response.ok || response.type !== 'basic') {
          failedUrls.push(url);
          return;
        }
        await staticCache.put(url, response.clone());
      } catch {
        failedUrls.push(url);
      }
    }),
  ]);

  return {
    cachedCount,
    totalCount: dataUrls.length,
    failedUrls,
  };
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface PwaInstallState {
  canInstall: boolean;
  isInstalled: boolean;
  triggerInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
}

/**
 * Captures the browser's native PWA install prompt (`beforeinstallprompt`)
 * so residents can install LANTAW to their desktop or mobile home screen.
 */
export function usePwaInstallPrompt(): PwaInstallState {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(
      window.matchMedia?.('(display-mode: standalone)').matches ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone,
    );
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (!deferredPrompt) return 'unavailable' as const;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setIsInstalled(true);
    }
    setDeferredPrompt(null);
    return choice.outcome;
  }, [deferredPrompt]);

  return {
    canInstall: deferredPrompt !== null && !isInstalled,
    isInstalled,
    triggerInstall,
  };
}
