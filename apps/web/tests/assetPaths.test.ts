import type { DatasetManifest } from '@lantaw/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAssetBaseUrl, resolveDatasetUrl } from '../src/lib/dataLoader';
import {
  BASEMAP_NIGHT_REF_LAYER_ID,
  buildTwinBaseStyle,
  DEFAULT_TERRAIN_PMTILES_URL,
  resolveTerrainTileUrl,
} from '../src/lib/mapStyles';

function makeManifest(terrainPath?: string): DatasetManifest {
  return {
    generatedAt: '2026-12-22T00:00:00.000Z',
    datasetMode: 'dev_fixture',
    categories: {
      volcanic: { status: 'available', agencies: ['DOST-PHIVOLCS'], referenceYear: 2026 },
      landslide: { status: 'available', agencies: ['MGB'], referenceYear: 2026 },
      flood: { status: 'available', agencies: ['UP NOAH'], referenceYear: 2026 },
      storm_surge: { status: 'available', agencies: ['UP NOAH'], referenceYear: 2026 },
    },
    files: terrainPath
      ? {
          terrain: {
            path: terrainPath,
            description: 'Local terrain PMTiles DEM',
          },
        }
      : {},
  };
}

describe('getAssetBaseUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('defaults to /data when override and env var are unset', () => {
    vi.stubEnv('VITE_ASSET_BASE_URL', '');
    expect(getAssetBaseUrl()).toBe('/data');
  });

  it('trims whitespace and trailing slashes from explicit override', () => {
    expect(getAssetBaseUrl('  https://cdn.example.com/lantaw///  ')).toBe(
      'https://cdn.example.com/lantaw',
    );
  });

  it('falls back to /data when override is whitespace-only', () => {
    vi.stubEnv('VITE_ASSET_BASE_URL', 'https://env.example.com/data');
    expect(getAssetBaseUrl('   ')).toBe('/data');
  });

  it('reads VITE_ASSET_BASE_URL when override is omitted', () => {
    vi.stubEnv('VITE_ASSET_BASE_URL', 'https://assets.example.org/camiguin/');
    expect(getAssetBaseUrl()).toBe('https://assets.example.org/camiguin');
  });
});

describe('resolveDatasetUrl', () => {
  it('resolves relative filenames against the normalized base URL', () => {
    expect(resolveDatasetUrl('/data', 'camiguin-roads.geojson')).toBe(
      '/data/camiguin-roads.geojson',
    );
    expect(resolveDatasetUrl('https://cdn.example.com/data/', 'camiguin-roads.geojson')).toBe(
      'https://cdn.example.com/data/camiguin-roads.geojson',
    );
  });

  it('rebases /data/... manifest paths onto a custom CDN base URL', () => {
    expect(resolveDatasetUrl('https://cdn.example.com/lantaw/', '/data/camiguin-poi.geojson')).toBe(
      'https://cdn.example.com/lantaw/camiguin-poi.geojson',
    );
    expect(resolveDatasetUrl('/data', '/data/camiguin-poi.geojson')).toBe(
      '/data/camiguin-poi.geojson',
    );
  });

  it('prepends the base URL for other root-relative paths', () => {
    expect(resolveDatasetUrl('https://cdn.example.com/lantaw/', '/tiles/camiguin.pmtiles')).toBe(
      'https://cdn.example.com/lantaw/tiles/camiguin.pmtiles',
    );
  });

  it('returns absolute http/https URLs unchanged', () => {
    expect(
      resolveDatasetUrl('/data', 'https://storage.example.org/camiguin-hazards.geojson'),
    ).toBe('https://storage.example.org/camiguin-hazards.geojson');
    expect(
      resolveDatasetUrl('/data', 'http://localhost:9000/camiguin-hazards.geojson'),
    ).toBe('http://localhost:9000/camiguin-hazards.geojson');
  });
});

describe('resolveTerrainTileUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns the default global PMTiles URL when manifest or terrain entry is missing', () => {
    expect(resolveTerrainTileUrl(null)).toBe(DEFAULT_TERRAIN_PMTILES_URL);
    expect(resolveTerrainTileUrl(makeManifest())).toBe(DEFAULT_TERRAIN_PMTILES_URL);
  });

  it('returns pre-prefixed pmtiles:// URLs verbatim', () => {
    const custom = 'pmtiles://https://tiles.example.org/camiguin-terrain.pmtiles/{z}/{x}/{y}.webp';
    expect(resolveTerrainTileUrl(makeManifest(custom))).toBe(custom);
  });

  it('wraps local and rebased manifest terrain paths in pmtiles:// template syntax', () => {
    vi.stubEnv('VITE_ASSET_BASE_URL', '');
    expect(resolveTerrainTileUrl(makeManifest('/data/camiguin-terrain.pmtiles'))).toBe(
      'pmtiles:///data/camiguin-terrain.pmtiles/{z}/{x}/{y}.webp',
    );
    expect(
      resolveTerrainTileUrl(
        makeManifest('/data/camiguin-terrain.pmtiles'),
        'https://cdn.example.com/lantaw/',
      ),
    ).toBe('pmtiles://https://cdn.example.com/lantaw/camiguin-terrain.pmtiles/{z}/{x}/{y}.webp');
  });

  it('uses VITE_ASSET_BASE_URL when assetBaseUrl argument is omitted', () => {
    vi.stubEnv('VITE_ASSET_BASE_URL', 'https://env.example.com/assets/');
    expect(resolveTerrainTileUrl(makeManifest('camiguin-terrain.pmtiles'))).toBe(
      'pmtiles://https://env.example.com/assets/camiguin-terrain.pmtiles/{z}/{x}/{y}.webp',
    );
  });
});

describe('buildTwinBaseStyle keyless basemaps', () => {
  it('uses keyless Esri basemaps (never Carto API-key-gated tiles) and includes night reference labels', () => {
    const style = buildTwinBaseStyle('night');
    const serialized = JSON.stringify(style.sources);
    expect(serialized).not.toContain('cartocdn.com');
    expect(serialized).toContain('World_Dark_Gray_Base');
    expect(serialized).toContain('World_Dark_Gray_Reference');
    expect(serialized).toContain('World_Imagery');
    expect(serialized).toContain('World_Topo_Map');
    expect(style.layers.some((layer) => layer.id === BASEMAP_NIGHT_REF_LAYER_ID)).toBe(true);
  });
});
