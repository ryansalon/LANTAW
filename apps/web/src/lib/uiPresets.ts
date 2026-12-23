import { DEFAULT_ACTIVE_LAYERS, type LayerId } from './urlState';

export type SituationPresetId = 'all' | 'typhoon' | 'volcano' | 'clean';

export interface SituationPreset {
  id: SituationPresetId;
  layers: readonly LayerId[];
}

/**
 * One-click situational presets that replace the active layer stack so
 * residents can focus immediately on typhoon/rain, volcano, all hazards, or a clean map.
 */
export const SITUATION_PRESETS: readonly SituationPreset[] = [
  {
    id: 'all',
    layers: DEFAULT_ACTIVE_LAYERS,
  },
  {
    id: 'typhoon',
    layers: [
      'flood',
      'landslide',
      'storm_surge',
      'weather_rain',
      'weather_wind',
      'facilities',
      'roads',
      'terrain_3d',
      'boundaries',
      'lgu_labels',
      'barangay_labels',
      'street_labels',
    ],
  },
  {
    id: 'volcano',
    layers: [
      'volcanic',
      'quakes',
      'hibok_zone',
      'thermal',
      'facilities',
      'roads',
      'terrain_3d',
      'boundaries',
      'lgu_labels',
      'barangay_labels',
      'street_labels',
    ],
  },
  {
    id: 'clean',
    layers: ['terrain_3d', 'boundaries', 'lgu_labels', 'barangay_labels', 'street_labels'],
  },
] as const;

export function detectActiveSituationPreset(
  activeLayers: ReadonlySet<LayerId>,
): SituationPresetId | null {
  for (const preset of SITUATION_PRESETS) {
    if (preset.layers.length !== activeLayers.size) continue;
    if (preset.layers.every((id) => activeLayers.has(id))) {
      return preset.id;
    }
  }
  return null;
}

export interface MapLegendEntry {
  id: LayerId;
  swatch: string;
  labelKey: 'flood' | 'landslide' | 'stormSurge' | 'volcanic' | 'facilities' | 'roads' | 'history2001' | 'history1951' | 'history1871';
}

export const MAP_LEGEND_ENTRIES: readonly MapLegendEntry[] = [
  { id: 'flood', swatch: '#00b8d4', labelKey: 'flood' },
  { id: 'landslide', swatch: '#ff9500', labelKey: 'landslide' },
  { id: 'storm_surge', swatch: '#e040fb', labelKey: 'stormSurge' },
  { id: 'volcanic', swatch: '#ff3d3d', labelKey: 'volcanic' },
  { id: 'facilities', swatch: '#00e676', labelKey: 'facilities' },
  { id: 'roads', swatch: '#e8e6e0', labelKey: 'roads' },
  { id: 'history_2001', swatch: '#00e5ff', labelKey: 'history2001' },
  { id: 'history_1951', swatch: '#ff7043', labelKey: 'history1951' },
  { id: 'history_1871', swatch: '#b388ff', labelKey: 'history1871' },
] as const;

export function getActiveLegendEntries(
  activeLayers: ReadonlySet<LayerId>,
): MapLegendEntry[] {
  return MAP_LEGEND_ENTRIES.filter((entry) => activeLayers.has(entry.id));
}

export const WELCOME_DISMISSED_KEY = 'lantaw.welcomeDismissed.v1';

export function readWelcomeDismissed(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(WELCOME_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeWelcomeDismissed(dismissed: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (dismissed) {
      window.localStorage.setItem(WELCOME_DISMISSED_KEY, '1');
    } else {
      window.localStorage.removeItem(WELCOME_DISMISSED_KEY);
    }
  } catch {
    // Ignore storage errors in private browsing contexts.
  }
}
