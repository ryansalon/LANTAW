import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { HazardCategory, HazardFeatureCollection } from '@lantaw/core';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { describe, expect, it, vi } from 'vitest';
import {
  normalizeOsmBuildingsResponse,
  normalizeOsmResponse,
  // @ts-expect-error ESM extraction script lives outside @lantaw/web src
} from '../../../scripts/gis-pipeline/extract-camiguin.mjs';
import {
  verifyAssetsDirectory,
  // @ts-expect-error ESM verification script lives outside @lantaw/web src
} from '../../../scripts/gis-pipeline/verify-assets.mjs';
import {
  applyBasemapMode,
  BASEMAP_HILLSHADE_PAINT,
  BASEMAP_LAYER_IDS,
  BASEMAP_NIGHT_REF_LAYER_ID,
  buildBasemapStyle,
  buildTwinBaseStyle,
  TERRAIN_HILLSHADE_LAYER_ID,
  TERRAIN_SOURCE_ID,
} from '../src/lib/mapStyles';
import {
  mergeLiveNoahHazards,
  NOAH_SOURCE_AGENCY_LIVE,
  normalizeNoahVectorFeature,
  pointInHazardGeometry,
} from '../src/lib/noahLive';

const SAMPLE_POLYGON = {
  type: 'Polygon' as const,
  coordinates: [
    [
      [124.7, 9.2],
      [124.72, 9.2],
      [124.72, 9.22],
      [124.7, 9.22],
      [124.7, 9.2],
    ],
  ],
};

describe('normalizeNoahVectorFeature', () => {
  it('maps flood_100yr/25yr/5yr Var 1..3 into normalized UP NOAH live HazardFeatures', () => {
    const f1 = normalizeNoahVectorFeature('flood_100yr', {
      geometry: SAMPLE_POLYGON,
      properties: { Var: 1 },
    });
    const f2 = normalizeNoahVectorFeature('flood_25yr', {
      geometry: SAMPLE_POLYGON,
      properties: { Var: '2' },
    });
    const f3 = normalizeNoahVectorFeature('flood_5yr', {
      geometry: SAMPLE_POLYGON,
      properties: { VAR: 3 },
    });

    expect(f1?.properties).toMatchObject({
      hazard_category: 'flood',
      sub_type: 'flood_100yr',
      severity_level: 1,
      severity_label: 'Low',
      source_agency: NOAH_SOURCE_AGENCY_LIVE,
    });
    expect(f2?.properties).toMatchObject({
      hazard_category: 'flood',
      sub_type: 'flood_25yr',
      severity_level: 2,
      severity_label: 'Moderate',
      source_agency: 'UP NOAH (Live PMTiles)',
    });
    expect(f3?.properties).toMatchObject({
      hazard_category: 'flood',
      sub_type: 'flood_5yr',
      severity_level: 3,
      severity_label: 'High',
      source_agency: 'UP NOAH (Live PMTiles)',
    });
  });

  it('maps landslide and debris_flow HAZ 1..3 cleanly', () => {
    const lsLow = normalizeNoahVectorFeature('landslide', {
      geometry: SAMPLE_POLYGON,
      properties: { HAZ: 1 },
    });
    const lsMod = normalizeNoahVectorFeature('landslide', {
      geometry: SAMPLE_POLYGON,
      properties: { HAZ: 2 },
    });
    const dfHigh = normalizeNoahVectorFeature('debris_flow', {
      geometry: SAMPLE_POLYGON,
      properties: { haz: '3' },
    });

    expect(lsLow?.properties).toMatchObject({
      hazard_category: 'landslide',
      sub_type: 'landslide',
      severity_level: 1,
      severity_label: 'Low',
      source_agency: 'UP NOAH (Live PMTiles)',
    });
    expect(lsMod?.properties).toMatchObject({
      hazard_category: 'landslide',
      sub_type: 'landslide',
      severity_level: 2,
      severity_label: 'Moderate',
    });
    expect(dfHigh?.properties).toMatchObject({
      hazard_category: 'landslide',
      sub_type: 'debris_flow',
      severity_level: 3,
      severity_label: 'High',
    });
  });

  it('maps storm_surge_ssa1..4 HAZ 1..3 and falls back to advisory level when HAZ is absent', () => {
    const ssa1 = normalizeNoahVectorFeature('storm_surge_ssa1', {
      geometry: SAMPLE_POLYGON,
      properties: { HAZ: 1 },
    });
    const ssa2 = normalizeNoahVectorFeature('storm_surge_ssa2', {
      geometry: SAMPLE_POLYGON,
      properties: { HAZ: 2 },
    });
    const ssa3 = normalizeNoahVectorFeature('storm_surge_ssa3', {
      geometry: SAMPLE_POLYGON,
      properties: { HAZ: 3 },
    });
    const ssa4Default = normalizeNoahVectorFeature('storm_surge_ssa4', {
      geometry: SAMPLE_POLYGON,
      properties: {},
    });

    expect(ssa1?.properties).toMatchObject({
      hazard_category: 'storm_surge',
      sub_type: 'storm_surge_ssa1',
      severity_level: 1,
      severity_label: 'Low',
      source_agency: 'UP NOAH (Live PMTiles)',
    });
    expect(ssa2?.properties).toMatchObject({
      hazard_category: 'storm_surge',
      sub_type: 'storm_surge_ssa2',
      severity_level: 2,
      severity_label: 'Moderate',
    });
    expect(ssa3?.properties).toMatchObject({
      hazard_category: 'storm_surge',
      sub_type: 'storm_surge_ssa3',
      severity_level: 3,
      severity_label: 'High',
    });
    expect(ssa4Default?.properties).toMatchObject({
      hazard_category: 'storm_surge',
      sub_type: 'storm_surge_ssa4',
      severity_level: 4,
      severity_label: 'Very High',
      source_agency: 'UP NOAH (Live PMTiles)',
    });
  });

  it('rejects volcanic/unknown source layers and non-polygon geometries', () => {
    expect(
      normalizeNoahVectorFeature('volcanic', {
        geometry: SAMPLE_POLYGON,
        properties: { HAZ: 3 },
      }),
    ).toBeNull();
    expect(
      normalizeNoahVectorFeature('unknown_layer', {
        geometry: SAMPLE_POLYGON,
        properties: { Var: 2 },
      }),
    ).toBeNull();
    expect(
      normalizeNoahVectorFeature('flood_100yr', {
        geometry: { type: 'Point', coordinates: [124.71, 9.21] },
        properties: { Var: 3 },
      }),
    ).toBeNull();
  });

  it('evaluates pointInHazardGeometry including holes and merges live features while keeping volcanic', () => {
    const withHole = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [124.7, 9.2],
          [124.74, 9.2],
          [124.74, 9.24],
          [124.7, 9.24],
          [124.7, 9.2],
        ],
        [
          [124.71, 9.21],
          [124.73, 9.21],
          [124.73, 9.23],
          [124.71, 9.23],
          [124.71, 9.21],
        ],
      ],
    };

    expect(pointInHazardGeometry(124.705, 9.205, withHole)).toBe(true);
    expect(pointInHazardGeometry(124.72, 9.22, withHole)).toBe(false);
    expect(pointInHazardGeometry(124.75, 9.22, withHole)).toBe(false);

    const local: HazardFeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            hazard_category: 'volcanic',
            sub_type: 'pyroclastic_density_current',
            severity_level: 4,
            severity_label: 'Very High',
            source_agency: 'DOST-PHIVOLCS',
            reference_year: 2021,
          },
          geometry: SAMPLE_POLYGON,
        },
        {
          type: 'Feature',
          properties: {
            hazard_category: 'flood',
            sub_type: 'flood_25yr',
            severity_level: 2,
            severity_label: 'Moderate',
            source_agency: 'UP NOAH',
            reference_year: 2023,
          },
          geometry: SAMPLE_POLYGON,
        },
        {
          type: 'Feature',
          properties: {
            hazard_category: 'storm_surge',
            sub_type: 'storm_surge_ssa2',
            severity_level: 2,
            severity_label: 'Moderate',
            source_agency: 'UP NOAH',
            reference_year: 2023,
          },
          geometry: SAMPLE_POLYGON,
        },
      ],
    };

    const liveFlood = normalizeNoahVectorFeature('flood_100yr', {
      geometry: SAMPLE_POLYGON,
      properties: { Var: 3 },
    })!;

    // When 'storm_surge' is hidden (omitted from replacedCategories), preserve its local polygons,
    // use live UP NOAH features for visible 'flood', and never replace local 'volcanic' features.
    const replaced = mergeLiveNoahHazards(
      local,
      [liveFlood],
      new Set<HazardCategory>(['flood', 'volcanic']),
    );
    expect(
      replaced.features.map((f) => [f.properties.hazard_category, f.properties.source_agency]),
    ).toEqual([
      ['volcanic', 'DOST-PHIVOLCS'],
      ['storm_surge', 'UP NOAH'],
      ['flood', 'UP NOAH (Live PMTiles)'],
    ]);

    const appended = mergeLiveNoahHazards(local, [liveFlood], new Set());
    expect(appended.features).toHaveLength(4);
  });
});

describe('buildTwinBaseStyle Mapterhorn hillshade layer', () => {
  it('mounts lantaw-terrain-hillshade driven by TERRAIN_SOURCE_ID across night, sat, and civic with distinct colors', () => {
    const night = buildTwinBaseStyle('night', { terrainEnabled: true });
    const sat = buildTwinBaseStyle('sat', { terrainEnabled: true });
    const civic = buildTwinBaseStyle('civic', { terrainEnabled: false });

    const findHillshade = (style: ReturnType<typeof buildTwinBaseStyle>) =>
      style.layers.find((l) => l.id === TERRAIN_HILLSHADE_LAYER_ID);

    const hNight = findHillshade(night);
    const hSat = findHillshade(sat);
    const hCivic = findHillshade(civic);

    expect(hNight?.type).toBe('hillshade');
    expect(hSat?.type).toBe('hillshade');
    expect(hCivic?.type).toBe('hillshade');

    if (hNight?.type !== 'hillshade' || hSat?.type !== 'hillshade' || hCivic?.type !== 'hillshade') {
      throw new Error('Expected hillshade layers');
    }

    expect(hNight.source).toBe(TERRAIN_SOURCE_ID);
    expect(hSat.source).toBe(TERRAIN_SOURCE_ID);
    expect(hCivic.source).toBe(TERRAIN_SOURCE_ID);
    expect(hNight.layout?.visibility).toBe('visible');
    expect(hCivic.layout?.visibility).toBe('none');

    const shadows = new Set([
      hNight.paint?.['hillshade-shadow-color'],
      hSat.paint?.['hillshade-shadow-color'],
      hCivic.paint?.['hillshade-shadow-color'],
    ]);
    const highlights = new Set([
      hNight.paint?.['hillshade-highlight-color'],
      hSat.paint?.['hillshade-highlight-color'],
      hCivic.paint?.['hillshade-highlight-color'],
    ]);
    expect(shadows.size).toBe(3);
    expect(highlights.size).toBe(3);

    const nightHillshadeIdx = night.layers.findIndex((l) => l.id === TERRAIN_HILLSHADE_LAYER_ID);
    const nightBaseIdx = night.layers.findIndex((l) => l.id === BASEMAP_LAYER_IDS.night);
    const nightRefIdx = night.layers.findIndex((l) => l.id === BASEMAP_NIGHT_REF_LAYER_ID);
    expect(nightHillshadeIdx).toBeGreaterThan(nightBaseIdx);
    expect(nightHillshadeIdx).toBeLessThan(nightRefIdx);

    const standaloneNight = buildBasemapStyle('night', { terrainEnabled: true });
    expect(
      standaloneNight.layers.findIndex((l) => l.id === TERRAIN_HILLSHADE_LAYER_ID),
    ).toBeLessThan(
      standaloneNight.layers.findIndex((l) => l.id === BASEMAP_NIGHT_REF_LAYER_ID),
    );
  });

  it('updates hillshade paint colors when applyBasemapMode switches modes', () => {
    const setPaintProperty = vi.fn();
    const setLayoutProperty = vi.fn();
    const setSky = vi.fn();
    const mockMap = {
      isStyleLoaded: () => true,
      getLayer: () => ({ id: 'exists' }),
      setPaintProperty,
      setLayoutProperty,
      setSky,
    } as unknown as MapLibreMap;

    applyBasemapMode(mockMap, 'civic');

    expect(setPaintProperty).toHaveBeenCalledWith(
      TERRAIN_HILLSHADE_LAYER_ID,
      'hillshade-shadow-color',
      BASEMAP_HILLSHADE_PAINT.civic['hillshade-shadow-color'],
    );
    expect(setPaintProperty).toHaveBeenCalledWith(
      TERRAIN_HILLSHADE_LAYER_ID,
      'hillshade-highlight-color',
      BASEMAP_HILLSHADE_PAINT.civic['hillshade-highlight-color'],
    );
  });
});

describe('normalizeOsmBuildingsResponse & drivable road allowlist', () => {
  it('computes height_m from building:levels * 3.2 or sensible defaults in 4.5..12m and closes rings', () => {
    const osm = {
      elements: [
        {
          type: 'way',
          id: 1,
          tags: { building: 'commercial', 'building:levels': '3', name: 'Mambajao Plaza' },
          geometry: [
            { lon: 124.71, lat: 9.24 },
            { lon: 124.711, lat: 9.24 },
            { lon: 124.711, lat: 9.241 },
            { lon: 124.71, lat: 9.241 },
          ],
        },
        {
          type: 'way',
          id: 2,
          tags: { building: 'church' },
          geometry: [
            { lon: 124.72, lat: 9.24 },
            { lon: 124.721, lat: 9.24 },
            { lon: 124.721, lat: 9.241 },
            { lon: 124.72, lat: 9.24 },
          ],
        },
        {
          type: 'way',
          id: 3,
          tags: { building: 'shed' },
          geometry: [
            { lon: 124.73, lat: 9.24 },
            { lon: 124.7305, lat: 9.24 },
            { lon: 124.7305, lat: 9.2405 },
            { lon: 124.73, lat: 9.24 },
          ],
        },
        {
          type: 'way',
          id: 4,
          tags: { building: 'no' },
          geometry: [
            { lon: 124.73, lat: 9.24 },
            { lon: 124.731, lat: 9.24 },
            { lon: 124.731, lat: 9.241 },
            { lon: 124.73, lat: 9.24 },
          ],
        },
        {
          type: 'way',
          id: 5,
          tags: { building: 'house' },
          geometry: [
            { lon: 125.1, lat: 9.24 },
            { lon: 125.101, lat: 9.24 },
            { lon: 125.101, lat: 9.241 },
            { lon: 125.1, lat: 9.24 },
          ],
        },
      ],
    };

    const fc = normalizeOsmBuildingsResponse(osm);
    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features).toHaveLength(3);

    const plaza = fc.features.find((f: { properties: { id: string } }) => f.properties.id === 'osm-way-1');
    expect(plaza.properties.height_m).toBe(9.6);
    expect(plaza.properties.name).toBe('Mambajao Plaza');
    const ring = plaza.geometry.coordinates[0];
    expect(ring[0]).toEqual(ring[ring.length - 1]);

    const church = fc.features.find((f: { properties: { id: string } }) => f.properties.id === 'osm-way-2');
    expect(church.properties.height_m).toBeGreaterThanOrEqual(4.5);
    expect(church.properties.height_m).toBeLessThanOrEqual(12);

    const shed = fc.features.find((f: { properties: { id: string } }) => f.properties.id === 'osm-way-3');
    expect(shed.properties.height_m).toBe(4.5);
  });

  it('excludes non-drivable pier footway ways in normalizeOsmResponse', () => {
    const osm = {
      elements: [
        {
          type: 'way',
          id: 900,
          tags: { highway: 'footway', man_made: 'pier', name: 'Benoni Foot Pier' },
          geometry: [
            { lon: 124.78, lat: 9.13 },
            { lon: 124.781, lat: 9.13 },
          ],
        },
        {
          type: 'way',
          id: 901,
          tags: { highway: 'primary', name: 'Camiguin Circumferential Road' },
          geometry: [
            { lon: 124.78, lat: 9.13 },
            { lon: 124.79, lat: 9.13 },
          ],
        },
      ],
    };

    const { roadCollection } = normalizeOsmResponse(osm, null, null);
    expect(roadCollection.features).toHaveLength(1);
    expect(roadCollection.features[0].properties.highway_class).toBe('primary');
  });

  it('validates camiguin-buildings.geojson geometry, height_m, and bbox in verifyAssetsDirectory', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lantaw-bld-verify-'));
    try {
      const realDataDir = path.resolve(process.cwd(), 'public/data');
      for (const entry of fs.readdirSync(realDataDir)) {
        fs.copyFileSync(path.join(realDataDir, entry), path.join(tmpDir, entry));
      }

      const validBuildings = normalizeOsmBuildingsResponse({
        elements: [
          {
            type: 'way',
            id: 700,
            tags: { building: 'school', 'building:levels': '2' },
            geometry: [
              { lon: 124.71, lat: 9.24 },
              { lon: 124.711, lat: 9.24 },
              { lon: 124.711, lat: 9.241 },
              { lon: 124.71, lat: 9.241 },
            ],
          },
        ],
      });
      fs.writeFileSync(
        path.join(tmpDir, 'camiguin-buildings.geojson'),
        JSON.stringify(validBuildings),
      );
      expect(verifyAssetsDirectory(tmpDir).ok).toBe(true);

      const badBuildings = {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { id: 'bad-1', building_type: 'house', height_m: 0 },
            geometry: { type: 'Point', coordinates: [124.71, 9.24] },
          },
        ],
      };
      fs.writeFileSync(
        path.join(tmpDir, 'camiguin-buildings.geojson'),
        JSON.stringify(badBuildings),
      );
      const res = verifyAssetsDirectory(tmpDir);
      expect(res.ok).toBe(false);
      expect(res.errors.some((e: string) => e.includes('Polygon or MultiPolygon'))).toBe(true);
      expect(res.errors.some((e: string) => e.includes('height_m'))).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
