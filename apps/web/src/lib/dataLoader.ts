import type {
  BoundaryFeatureCollection,
  DatasetManifest,
  HazardFeatureCollection,
  HistoricalZoneFeatureCollection,
  PoiFeatureCollection,
  RoadEdgeFeatureCollection,
} from '@lantaw/core';
import type { CamiguinPlacesFeatureCollection } from './placeLabels';

export interface LoadedCamiguinDatasets {
  manifest: DatasetManifest;
  boundaries: BoundaryFeatureCollection;
  hazards: HazardFeatureCollection;
  pois: PoiFeatureCollection;
  roads: RoadEdgeFeatureCollection;
  history: HistoricalZoneFeatureCollection;
  places?: CamiguinPlacesFeatureCollection;
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '');
}

/**
 * Resolves the static dataset base URL from `VITE_ASSET_BASE_URL` (trailing slashes trimmed),
 * defaulting to `/data` for local dev and Cloudflare Pages static hosting.
 */
export function getAssetBaseUrl(override?: string): string {
  const raw = override ?? import.meta.env?.VITE_ASSET_BASE_URL;
  if (typeof raw === 'string' && raw.trim()) {
    return normalizeBaseUrl(raw.trim());
  }
  return '/data';
}

export function resolveDatasetUrl(assetBaseUrl: string, manifestPath: string): string {
  const base = normalizeBaseUrl(assetBaseUrl);
  if (/^https?:\/\//i.test(manifestPath)) {
    return manifestPath;
  }
  if (manifestPath.startsWith('/data/')) {
    return `${base}/${manifestPath.slice('/data/'.length)}`;
  }
  if (manifestPath.startsWith('/')) {
    return `${base}${manifestPath}`;
  }
  return `${base}/${manifestPath}`;
}

async function fetchJson<T>(url: string, label: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load ${label} (${response.status} ${response.statusText})`);
  }
  return (await response.json()) as T;
}

export async function loadCamiguinDatasets(
  assetBaseUrl?: string,
): Promise<LoadedCamiguinDatasets> {
  const base = getAssetBaseUrl(assetBaseUrl);
  const manifest = await fetchJson<DatasetManifest>(
    `${base}/dataset-manifest.json`,
    'dataset manifest',
  );

  const resolve = (key: string, fallbackFile: string): string => {
    const entry = manifest.files[key]?.path;
    return resolveDatasetUrl(base, entry ?? fallbackFile);
  };

  const [boundaries, hazards, pois, roads, history, places] = await Promise.all([
    fetchJson<BoundaryFeatureCollection>(
      resolve('boundaries', 'camiguin-boundaries.geojson'),
      'boundaries dataset',
    ),
    fetchJson<HazardFeatureCollection>(
      resolve('hazardsQuery', 'camiguin-hazards-query.geojson'),
      'hazards dataset',
    ),
    fetchJson<PoiFeatureCollection>(
      resolve('poi', 'camiguin-poi.geojson'),
      'POI dataset',
    ),
    fetchJson<RoadEdgeFeatureCollection>(
      resolve('roads', 'camiguin-roads.geojson'),
      'roads dataset',
    ),
    fetchJson<HistoricalZoneFeatureCollection>(
      resolve('history', 'camiguin-history.geojson'),
      'historical overlays dataset',
    ),
    fetchJson<CamiguinPlacesFeatureCollection>(
      resolve('places', 'camiguin-places.geojson'),
      'places and streets dataset',
    ).catch(
      (): CamiguinPlacesFeatureCollection => ({
        type: 'FeatureCollection',
        features: [],
      }),
    ),
  ]);

  return {
    manifest,
    boundaries,
    hazards,
    pois,
    roads,
    history,
    places,
  };
}
