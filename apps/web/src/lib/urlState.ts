import { isWithinCamiguinBounds, type SupportedLanguage } from '@lantaw/core';

export type BasemapMode = 'night' | 'sat' | 'civic';
export type ViewMode = '3d' | '2d';
export type DrawerId = 'search' | 'pin' | 'street' | 'alerts' | 'rain' | 'route' | 'surge' | 'measure' | 'history' | 'info';

export type LayerId =
  | 'flood'
  | 'landslide'
  | 'storm_surge'
  | 'volcanic'
  | 'quakes'
  | 'hibok_zone'
  | 'weather_rain'
  | 'weather_wind'
  | 'thermal'
  | 'facilities'
  | 'lifelines'
  | 'roads'
  | 'history_2001'
  | 'history_1951'
  | 'history_1871'
  | 'terrain_3d'
  | 'buildings_3d'
  | 'boundaries'
  | 'lgu_labels'
  | 'barangay_labels'
  | 'street_labels';

export const ALL_LAYER_IDS: readonly LayerId[] = [
  'flood',
  'landslide',
  'storm_surge',
  'volcanic',
  'quakes',
  'hibok_zone',
  'weather_rain',
  'weather_wind',
  'thermal',
  'facilities',
  'lifelines',
  'roads',
  'history_2001',
  'history_1951',
  'history_1871',
  'terrain_3d',
  'buildings_3d',
  'boundaries',
  'lgu_labels',
  'barangay_labels',
  'street_labels',
] as const;

export const DEFAULT_ACTIVE_LAYERS: readonly LayerId[] = [
  'flood',
  'landslide',
  'storm_surge',
  'volcanic',
  'quakes',
  'hibok_zone',
  'facilities',
  'roads',
  'terrain_3d',
  'boundaries',
  'lgu_labels',
  'barangay_labels',
  'street_labels',
] as const;

const LAYER_ID_SET: ReadonlySet<string> = new Set<string>(ALL_LAYER_IDS);
const VALID_BASEMAPS: ReadonlySet<string> = new Set<BasemapMode>(['night', 'sat', 'civic']);
const VALID_VIEWS: ReadonlySet<string> = new Set<ViewMode>(['3d', '2d']);
const BOUNDARY_ID_RE = /^[a-z0-9-]+$/i;

export interface TwinUrlState {
  pin: { lat: number; lng: number } | null;
  boundaryId?: string | null;
  /** `null` when the `layers` query parameter is omitted (use app defaults). */
  layers: LayerId[] | null;
  basemap: BasemapMode;
  viewMode: ViewMode;
  lang?: SupportedLanguage;
}

function parseFiniteNumber(raw: string | null): number | null {
  if (raw === null) return null;
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

export function parseUrlState(search: string): TwinUrlState {
  const normalized = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(normalized);

  const lat = parseFiniteNumber(params.get('lat'));
  const lng = parseFiniteNumber(params.get('lng'));
  const pin =
    lat !== null && lng !== null && isWithinCamiguinBounds({ lat, lng })
      ? { lat, lng }
      : null;

  const rawBoundary = params.get('boundary')?.trim() ?? '';
  const boundaryId = BOUNDARY_ID_RE.test(rawBoundary) ? rawBoundary : null;

  let layers: LayerId[] | null = null;
  if (params.has('layers')) {
    const rawLayers = params.get('layers') ?? '';
    const deduped = new Set<LayerId>();
    for (const token of rawLayers.split(',')) {
      const candidate = token.trim();
      if (LAYER_ID_SET.has(candidate)) {
        deduped.add(candidate as LayerId);
      }
    }
    layers = [...deduped];
  }

  const rawBasemap = params.get('basemap')?.trim() ?? '';
  const basemap: BasemapMode = VALID_BASEMAPS.has(rawBasemap)
    ? (rawBasemap as BasemapMode)
    : 'night';

  const rawView = params.get('view')?.trim() ?? '';
  const viewMode: ViewMode = VALID_VIEWS.has(rawView) ? (rawView as ViewMode) : '3d';

  const rawLang = params.get('lang')?.trim() ?? '';
  const lang: SupportedLanguage = rawLang === 'ceb' ? 'ceb' : 'en';

  return {
    pin,
    boundaryId,
    layers,
    basemap,
    viewMode,
    lang,
  };
}

export function serializeUrlState(state: TwinUrlState): string {
  const params = new URLSearchParams();

  if (
    state.pin !== null &&
    Number.isFinite(state.pin.lat) &&
    Number.isFinite(state.pin.lng) &&
    isWithinCamiguinBounds(state.pin)
  ) {
    params.set('lat', state.pin.lat.toFixed(4));
    params.set('lng', state.pin.lng.toFixed(4));
  } else if (
    typeof state.boundaryId === 'string' &&
    BOUNDARY_ID_RE.test(state.boundaryId.trim())
  ) {
    params.set('boundary', state.boundaryId.trim());
  }

  if (state.layers !== null) {
    const cleanLayers: LayerId[] = [];
    const seen = new Set<LayerId>();
    for (const layer of state.layers) {
      if (LAYER_ID_SET.has(layer) && !seen.has(layer)) {
        seen.add(layer);
        cleanLayers.push(layer);
      }
    }
    params.set('layers', cleanLayers.join(','));
  }

  const basemap: BasemapMode = VALID_BASEMAPS.has(state.basemap) ? state.basemap : 'night';
  const viewMode: ViewMode = VALID_VIEWS.has(state.viewMode) ? state.viewMode : '3d';
  params.set('basemap', basemap);
  params.set('view', viewMode);

  if (state.lang === 'ceb') {
    params.set('lang', 'ceb');
  }

  const query = params.toString();
  return query ? `?${query}` : '';
}
