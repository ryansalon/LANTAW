import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  evaluateAreaRisk,
  type BoundaryFeatureCollection,
  type DatasetManifest,
  type HazardFeatureCollection,
  type HistoricalZoneFeatureCollection,
  type PoiFeatureCollection,
  type RoadEdgeFeatureCollection,
} from '@lantaw/core';
import { describe, expect, it } from 'vitest';
import type { LoadedCamiguinDatasets } from '../src/lib/dataLoader';
import { parseCoordinateQuery, searchCamiguin } from '../src/lib/searchIndex';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../public/data');

function loadFixtureDatasets(): LoadedCamiguinDatasets {
  const readJson = <T,>(filename: string): T =>
    JSON.parse(fs.readFileSync(path.join(DATA_DIR, filename), 'utf-8')) as T;

  return {
    manifest: readJson<DatasetManifest>('dataset-manifest.json'),
    boundaries: readJson<BoundaryFeatureCollection>('camiguin-boundaries.geojson'),
    hazards: readJson<HazardFeatureCollection>('camiguin-hazards-query.geojson'),
    pois: readJson<PoiFeatureCollection>('camiguin-poi.geojson'),
    roads: readJson<RoadEdgeFeatureCollection>('camiguin-roads.geojson'),
    history: readJson<HistoricalZoneFeatureCollection>('camiguin-history.geojson'),
  };
}

describe('parseCoordinateQuery', () => {
  it('parses comma- and space-separated coordinates inside Camiguin bounds', () => {
    expect(parseCoordinateQuery('9.2504, 124.7219')).toEqual({
      lat: 9.2504,
      lng: 124.7219,
    });
    expect(parseCoordinateQuery('  9.2504   124.7219  ')).toEqual({
      lat: 9.2504,
      lng: 124.7219,
    });
  });

  it('rejects out-of-bounds and malformed coordinate strings', () => {
    expect(parseCoordinateQuery('14.5995, 120.9842')).toBeNull();
    expect(parseCoordinateQuery('9.2504')).toBeNull();
    expect(parseCoordinateQuery('9.2504, abc')).toBeNull();
    expect(parseCoordinateQuery('9.2504, 124.7219, 100')).toBeNull();
    expect(parseCoordinateQuery('Agoho')).toBeNull();
    expect(parseCoordinateQuery('')).toBeNull();
  });
});

describe('searchCamiguin and area risk integration', () => {
  const datasets = loadFixtureDatasets();

  it('returns quick presets when query is blank', () => {
    const results = searchCamiguin('', datasets);
    expect(results.length).toBeGreaterThanOrEqual(11);
    expect(results.every((item) => item.kind === 'preset')).toBe(true);
  });

  it('surfaces a coordinate jump result when query is a valid Camiguin coordinate', () => {
    const results = searchCamiguin('9.2504, 124.7219', datasets);
    expect(results[0]?.kind).toBe('coordinate');
    expect(results[0]?.lat).toBeCloseTo(9.2504, 4);
    expect(results[0]?.lng).toBeCloseTo(124.7219, 4);
  });

  it('finds the Agoho barangay with boundaryId and municipality Mambajao', () => {
    const results = searchCamiguin('Agoho', datasets);
    const agoho = results.find(
      (item) => item.kind === 'barangay' && item.title === 'Agoho',
    );
    expect(agoho).toBeDefined();
    expect(agoho?.boundaryId).toBe('brgy-mambajao-agoho');
    expect(agoho?.municipality).toBe('Mambajao');
    expect(agoho?.subtitle).toContain('Mambajao');
  });

  it('finds the Mt. Hibok-Hibok, Mantigue Island, and White Island presets', () => {
    const results = searchCamiguin('Hibok', datasets);
    const preset = results.find(
      (item) => item.kind === 'preset' && item.title === 'Mt. Hibok-Hibok',
    );
    expect(preset).toBeDefined();
    expect(preset?.lat).toBeCloseTo(9.203, 3);
    expect(preset?.lng).toBeCloseTo(124.673, 3);

    const mantigue = searchCamiguin('Mantigue', datasets).find(
      (item) => item.kind === 'preset' && item.title === 'Mantigue Island',
    );
    expect(mantigue).toBeDefined();
    expect(mantigue?.lat).toBeCloseTo(9.1717, 3);
    expect(mantigue?.lng).toBeCloseTo(124.8253, 3);

    const whiteIsland = searchCamiguin('White Island', datasets).find(
      (item) => item.kind === 'preset' && item.title === 'White Island',
    );
    expect(whiteIsland).toBeDefined();
    expect(whiteIsland?.lat).toBeCloseTo(9.2578, 3);
    expect(whiteIsland?.lng).toBeCloseTo(124.6558, 3);
  });

  it('finds facility matches for Hospital query', () => {
    const results = searchCamiguin('Hospital', datasets);
    const facilityTitles = results
      .filter((item) => item.kind === 'facility')
      .map((item) => item.title);
    expect(facilityTitles.length).toBeGreaterThanOrEqual(1);
    expect(facilityTitles.some((title) => /hospital/i.test(title))).toBe(true);
  });

  it('evaluates full barangay boundary risk and preserves unavailable category status', () => {
    const agoho = searchCamiguin('Agoho', datasets).find(
      (item) => item.kind === 'barangay' && item.title === 'Agoho',
    );
    expect(agoho?.boundaryId).toBeDefined();

    const manifestWithMissingFlood: DatasetManifest = {
      ...datasets.manifest,
      categories: {
        ...datasets.manifest.categories,
        flood: {
          status: 'unavailable',
          agencies: [],
          note: 'Simulated missing flood dataset',
        },
      },
    };

    const areaReport = evaluateAreaRisk(agoho!.boundaryId!, {
      hazards: datasets.hazards,
      boundaries: datasets.boundaries,
      manifest: manifestWithMissingFlood,
    });

    expect(areaReport).not.toBeNull();
    const stormSurge = areaReport!.categories.find((c) => c.category === 'storm_surge');
    const flood = areaReport!.categories.find((c) => c.category === 'flood');
    expect(stormSurge?.status).toBe('present');
    expect(flood?.status).toBe('unavailable');
  });
});
