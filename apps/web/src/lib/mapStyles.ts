import type { DatasetManifest } from '@lantaw/core';
import maplibregl, {
  type LayerSpecification,
  type Map as MapLibreMap,
  type SkySpecification,
  type SourceSpecification,
  type StyleSpecification,
} from 'maplibre-gl';
import { Protocol } from 'pmtiles';
import { getAssetBaseUrl, resolveDatasetUrl } from './dataLoader';
import type { BasemapMode } from './urlState';

export const DEFAULT_TERRAIN_PMTILES_URL =
  'pmtiles://https://download.mapterhorn.com/planet.pmtiles/{z}/{x}/{y}.webp';

export const TERRAIN_SOURCE_ID = 'terrain-dem';
export const TERRAIN_HILLSHADE_LAYER_ID = 'lantaw-terrain-hillshade';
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
  assetBaseUrl?: string,
): string {
  const localPath = manifest?.files?.terrain?.path;
  if (localPath) {
    if (localPath.startsWith('pmtiles://')) {
      return localPath;
    }
    const cleanBase = getAssetBaseUrl(assetBaseUrl);
    const resolved = resolveDatasetUrl(cleanBase, localPath);
    return `pmtiles://${resolved}/{z}/{x}/{y}.webp`;
  }
  return DEFAULT_TERRAIN_PMTILES_URL;
}

export const BASEMAP_NIGHT_REF_LAYER_ID = 'lantaw-basemap-night-ref';

/**
 * Native Esri tile coverage over Camiguin Island & the Bohol Sea caps at z=16
 * (z>=17 returns gray "Map data not yet available" placeholder PNGs).
 * Capping raster source maxzoom lets MapLibre smoothly overzoom crisp z=16 tiles
 * all the way to street level without ever showing placeholder tiles.
 */
export const ESRI_CAMIGUIN_MAX_ZOOM = 16;

const BASEMAP_SOURCES: Record<BasemapMode, SourceSpecification> = {
  night: {
    type: 'raster',
    tiles: [
      'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    ],
    tileSize: 256,
    maxzoom: ESRI_CAMIGUIN_MAX_ZOOM,
    attribution: 'Tiles © Esri — Esri, HERE, Garmin, © OpenStreetMap contributors',
  },
  sat: {
    type: 'raster',
    tiles: [
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    ],
    tileSize: 256,
    maxzoom: ESRI_CAMIGUIN_MAX_ZOOM,
    attribution: 'Source: Esri, Maxar, Earthstar Geographics, GIS User Community',
  },
  civic: {
    type: 'raster',
    tiles: [
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    ],
    tileSize: 256,
    maxzoom: ESRI_CAMIGUIN_MAX_ZOOM,
    attribution: 'Tiles © Esri — Esri, DeLorme, NAVTEQ, TomTom, USGS, © OpenStreetMap contributors',
  },
};

const BASEMAP_NIGHT_REF_SOURCE: SourceSpecification = {
  type: 'raster',
  tiles: [
    'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
  ],
  tileSize: 256,
  maxzoom: 15,
  attribution: 'Tiles © Esri',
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

export const BASEMAP_HILLSHADE_PAINT: Record<
  BasemapMode,
  {
    'hillshade-exaggeration': number;
    'hillshade-shadow-color': string;
    'hillshade-highlight-color': string;
    'hillshade-accent-color': string;
    'hillshade-illumination-direction': number;
  }
> = {
  night: {
    'hillshade-exaggeration': 0.52,
    'hillshade-shadow-color': '#05070f',
    'hillshade-highlight-color': '#8a7644',
    'hillshade-accent-color': '#182033',
    'hillshade-illumination-direction': 315,
  },
  sat: {
    'hillshade-exaggeration': 0.4,
    'hillshade-shadow-color': '#0a1324',
    'hillshade-highlight-color': '#dce6f2',
    'hillshade-accent-color': '#1f324a',
    'hillshade-illumination-direction': 315,
  },
  civic: {
    'hillshade-exaggeration': 0.46,
    'hillshade-shadow-color': '#64748b',
    'hillshade-highlight-color': '#ffffff',
    'hillshade-accent-color': '#94a3b8',
    'hillshade-illumination-direction': 315,
  },
};

function createTerrainHillshadeLayer(
  mode: BasemapMode,
  visible: boolean,
): LayerSpecification {
  return {
    id: TERRAIN_HILLSHADE_LAYER_ID,
    type: 'hillshade',
    source: TERRAIN_SOURCE_ID,
    layout: { visibility: visible ? 'visible' : 'none' },
    paint: { ...BASEMAP_HILLSHADE_PAINT[mode] },
  };
}

function createBasemapNightRefLayer(visible: boolean): LayerSpecification {
  return {
    id: BASEMAP_NIGHT_REF_LAYER_ID,
    type: 'raster',
    source: 'basemap-night-ref',
    layout: { visibility: visible ? 'visible' : 'none' },
    paint: {
      'raster-opacity': 0.85,
    },
  };
}

function createBasemapRasterLayer(mode: BasemapMode, visible: boolean): LayerSpecification {
  if (mode === 'night') {
    return {
      id: BASEMAP_LAYER_IDS.night,
      type: 'raster',
      source: 'basemap-night',
      layout: { visibility: visible ? 'visible' : 'none' },
      paint: {
        'raster-opacity': 0.94,
        'raster-brightness-min': 0.0,
        'raster-brightness-max': 0.82,
        'raster-contrast': 0.28,
        'raster-saturation': -0.45,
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
  projection?: 'globe' | 'mercator';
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
  const projectionType = options.projection ?? 'mercator';

  return {
    version: 8,
    name: 'LANTAW Obsidian Base',
    glyphs: DEFAULT_GLYPHS_URL,
    projection: { type: projectionType },
    sky: BASEMAP_SKY[initialBasemap],
    sources: {
      'basemap-night': BASEMAP_SOURCES.night,
      'basemap-night-ref': BASEMAP_NIGHT_REF_SOURCE,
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
      createTerrainHillshadeLayer(initialBasemap, terrainEnabled),
      createBasemapNightRefLayer(initialBasemap === 'night'),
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
      ...(mode === 'night' ? { 'basemap-night-ref': BASEMAP_NIGHT_REF_SOURCE } : {}),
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
      createTerrainHillshadeLayer(mode, terrainEnabled),
      ...(mode === 'night' ? [createBasemapNightRefLayer(true)] : []),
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
  if (map.getLayer(BASEMAP_NIGHT_REF_LAYER_ID)) {
    map.setLayoutProperty(
      BASEMAP_NIGHT_REF_LAYER_ID,
      'visibility',
      mode === 'night' ? 'visible' : 'none',
    );
  }
  if (map.getLayer(TERRAIN_HILLSHADE_LAYER_ID)) {
    const hs = BASEMAP_HILLSHADE_PAINT[mode];
    map.setPaintProperty(
      TERRAIN_HILLSHADE_LAYER_ID,
      'hillshade-exaggeration',
      hs['hillshade-exaggeration'],
    );
    map.setPaintProperty(
      TERRAIN_HILLSHADE_LAYER_ID,
      'hillshade-shadow-color',
      hs['hillshade-shadow-color'],
    );
    map.setPaintProperty(
      TERRAIN_HILLSHADE_LAYER_ID,
      'hillshade-highlight-color',
      hs['hillshade-highlight-color'],
    );
    map.setPaintProperty(
      TERRAIN_HILLSHADE_LAYER_ID,
      'hillshade-accent-color',
      hs['hillshade-accent-color'],
    );
    map.setPaintProperty(
      TERRAIN_HILLSHADE_LAYER_ID,
      'hillshade-illumination-direction',
      hs['hillshade-illumination-direction'],
    );
  }
  try {
    map.setSky(BASEMAP_SKY[mode]);
  } catch {
    // Ignore if style sky is temporarily unavailable during transition.
  }
}
