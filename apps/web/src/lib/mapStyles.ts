import type { DatasetManifest } from '@lantaw/core';
import maplibregl, {
  type LayerSpecification,
  type Map as MapLibreMap,
  type SkySpecification,
  type SourceSpecification,
  type StyleSpecification,
} from 'maplibre-gl';
import { Protocol } from 'pmtiles';
import type { BasemapMode } from './urlState';

export const DEFAULT_TERRAIN_PMTILES_URL =
  'pmtiles://https://download.mapterhorn.com/planet.pmtiles/{z}/{x}/{y}.webp';

export const TERRAIN_SOURCE_ID = 'terrain-dem';
export const BASEMAP_BACKGROUND_ID = 'lantaw-background';
export const BASEMAP_LAYER_IDS: Record<BasemapMode, string> = {
  night: 'lantaw-basemap-night',
  sat: 'lantaw-basemap-sat',
  civic: 'lantaw-basemap-civic',
};

let pmtilesProtocolRegistered = false;

export function ensurePmtilesProtocol(): void {
  if (pmtilesProtocolRegistered) return;
  const protocol = new Protocol();
  maplibregl.addProtocol('pmtiles', protocol.tile);
  pmtilesProtocolRegistered = true;
}

export function resolveTerrainTileUrl(
  manifest: DatasetManifest | null,
  assetBaseUrl = '/data',
): string {
  const localPath = manifest?.files?.terrain?.path;
  if (localPath) {
    const cleanBase = assetBaseUrl.replace(/\/+$/, '');
    const resolved = localPath.startsWith('/data/')
      ? `${cleanBase}/${localPath.slice('/data/'.length)}`
      : localPath;
    if (resolved.startsWith('pmtiles://')) {
      return resolved;
    }
    return `pmtiles://${resolved}/{z}/{x}/{y}.webp`;
  }
  return DEFAULT_TERRAIN_PMTILES_URL;
}

const BASEMAP_SOURCES: Record<BasemapMode, SourceSpecification> = {
  night: {
    type: 'raster',
    tiles: [
      'https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
    ],
    tileSize: 256,
    maxzoom: 19,
    attribution: '© OpenStreetMap contributors · © CARTO',
  },
  sat: {
    type: 'raster',
    tiles: [
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    ],
    tileSize: 256,
    maxzoom: 19,
    attribution: 'Source: Esri, Maxar, Earthstar Geographics, GIS User Community',
  },
  civic: {
    type: 'raster',
    tiles: [
      'https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png',
    ],
    tileSize: 256,
    maxzoom: 19,
    attribution: '© OpenStreetMap contributors · © CARTO',
  },
};

const BASEMAP_BACKGROUND_COLORS: Record<BasemapMode, string> = {
  night: '#04040a',
  sat: '#060c16',
  civic: '#d9e3ec',
};

const BASEMAP_SKY: Record<BasemapMode, SkySpecification> = {
  night: {
    'sky-color': '#04040a',
    'sky-horizon-blend': 0.55,
    'horizon-color': '#101628',
    'horizon-fog-blend': 0.65,
    'fog-color': '#060812',
    'fog-ground-blend': 0.45,
    'atmosphere-blend': 0.6,
  },
  sat: {
    'sky-color': '#162846',
    'sky-horizon-blend': 0.5,
    'horizon-color': '#6283a8',
    'horizon-fog-blend': 0.55,
    'fog-color': '#253953',
    'fog-ground-blend': 0.35,
    'atmosphere-blend': 0.72,
  },
  civic: {
    'sky-color': '#bdd4e8',
    'sky-horizon-blend': 0.45,
    'horizon-color': '#eef4f8',
    'horizon-fog-blend': 0.5,
    'fog-color': '#e2ebf3',
    'fog-ground-blend': 0.3,
    'atmosphere-blend': 0.65,
  },
};

function createBasemapRasterLayer(mode: BasemapMode, visible: boolean): LayerSpecification {
  if (mode === 'night') {
    return {
      id: BASEMAP_LAYER_IDS.night,
      type: 'raster',
      source: 'basemap-night',
      layout: { visibility: visible ? 'visible' : 'none' },
      paint: {
        'raster-opacity': 0.9,
        'raster-brightness-min': 0.0,
        'raster-brightness-max': 0.72,
        'raster-contrast': 0.22,
        'raster-saturation': -0.58,
      },
    };
  }
  if (mode === 'sat') {
    return {
      id: BASEMAP_LAYER_IDS.sat,
      type: 'raster',
      source: 'basemap-sat',
      layout: { visibility: visible ? 'visible' : 'none' },
      paint: {
        'raster-opacity': 0.96,
        'raster-contrast': 0.06,
      },
    };
  }
  return {
    id: BASEMAP_LAYER_IDS.civic,
    type: 'raster',
    source: 'basemap-civic',
    layout: { visibility: visible ? 'visible' : 'none' },
    paint: {
      'raster-opacity': 0.98,
    },
  };
}

export interface BasemapStyleOptions {
  terrainUrl?: string;
  terrainEnabled?: boolean;
  terrainExaggeration?: number;
}

/**
 * Single multi-source base style allowing instant flicker-free switching between
 * NIGHT, SAT, and CIVIC without dropping overlay layers attached by later tasks.
 */
export const DEFAULT_GLYPHS_URL =
  'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf';

export function buildTwinBaseStyle(
  initialBasemap: BasemapMode = 'night',
  options: BasemapStyleOptions = {},
): StyleSpecification {
  const terrainUrl = options.terrainUrl ?? DEFAULT_TERRAIN_PMTILES_URL;
  const terrainEnabled = options.terrainEnabled ?? true;
  const terrainExaggeration = options.terrainExaggeration ?? 1.3;

  return {
    version: 8,
    name: 'LANTAW Obsidian Base',
    glyphs: DEFAULT_GLYPHS_URL,
    sky: BASEMAP_SKY[initialBasemap],
    sources: {
      'basemap-night': BASEMAP_SOURCES.night,
      'basemap-sat': BASEMAP_SOURCES.sat,
      'basemap-civic': BASEMAP_SOURCES.civic,
      [TERRAIN_SOURCE_ID]: {
        type: 'raster-dem',
        tiles: [terrainUrl],
        encoding: 'terrarium',
        tileSize: 512,
        maxzoom: 12,
      },
    },
    terrain: terrainEnabled
      ? {
          source: TERRAIN_SOURCE_ID,
          exaggeration: terrainExaggeration,
        }
      : undefined,
    layers: [
      {
        id: BASEMAP_BACKGROUND_ID,
        type: 'background',
        paint: {
          'background-color': BASEMAP_BACKGROUND_COLORS[initialBasemap],
        },
      },
      createBasemapRasterLayer('night', initialBasemap === 'night'),
      createBasemapRasterLayer('sat', initialBasemap === 'sat'),
      createBasemapRasterLayer('civic', initialBasemap === 'civic'),
    ],
  };
}

/** Standalone style builder for a single basemap mode. */
export function buildBasemapStyle(
  mode: BasemapMode,
  options: BasemapStyleOptions = {},
): StyleSpecification {
  const terrainUrl = options.terrainUrl ?? DEFAULT_TERRAIN_PMTILES_URL;
  const terrainEnabled = options.terrainEnabled ?? true;
  const terrainExaggeration = options.terrainExaggeration ?? 1.3;

  return {
    version: 8,
    name: `LANTAW ${mode.toUpperCase()}`,
    sky: BASEMAP_SKY[mode],
    sources: {
      [`basemap-${mode}`]: BASEMAP_SOURCES[mode],
      [TERRAIN_SOURCE_ID]: {
        type: 'raster-dem',
        tiles: [terrainUrl],
        encoding: 'terrarium',
        tileSize: 512,
        maxzoom: 12,
      },
    },
    terrain: terrainEnabled
      ? {
          source: TERRAIN_SOURCE_ID,
          exaggeration: terrainExaggeration,
        }
      : undefined,
    layers: [
      {
        id: BASEMAP_BACKGROUND_ID,
        type: 'background',
        paint: {
          'background-color': BASEMAP_BACKGROUND_COLORS[mode],
        },
      },
      createBasemapRasterLayer(mode, true),
    ],
  };
}

export function applyBasemapMode(map: MapLibreMap, mode: BasemapMode): void {
  if (!map.isStyleLoaded() && !map.getLayer(BASEMAP_BACKGROUND_ID)) {
    return;
  }
  if (map.getLayer(BASEMAP_BACKGROUND_ID)) {
    map.setPaintProperty(
      BASEMAP_BACKGROUND_ID,
      'background-color',
      BASEMAP_BACKGROUND_COLORS[mode],
    );
  }
  (['night', 'sat', 'civic'] as const).forEach((candidate) => {
    const id = BASEMAP_LAYER_IDS[candidate];
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, 'visibility', candidate === mode ? 'visible' : 'none');
    }
  });
  try {
    map.setSky(BASEMAP_SKY[mode]);
  } catch {
    // Ignore if style sky is temporarily unavailable during transition.
  }
}
