import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type {
  BoundaryFeatureCollection,
  HazardFeatureCollection,
} from '@lantaw/core';
import { describe, expect, it } from 'vitest';
import { buildSurgeWaterGeoJson } from '../src/lib/simulators';
import {
  computeSlopeDegrees,
  DEFAULT_SLOPE_STEP_METERS,
  offsetPointMeters,
} from '../src/lib/terrainSlope';

const DATA_DIR = resolve(__dirname, '../public/data');

function loadFixture<T>(filename: string): T {
  const raw = readFileSync(resolve(DATA_DIR, filename), 'utf8');
  return JSON.parse(raw) as T;
}

const boundaries = loadFixture<BoundaryFeatureCollection>('camiguin-boundaries.geojson');
const hazards = loadFixture<HazardFeatureCollection>('camiguin-hazards-query.geojson');

describe('terrainSlope helpers', () => {
  it('computes 0 degrees for a flat terrain plane', () => {
    expect(
      computeSlopeDegrees({
        northM: 120,
        southM: 120,
        eastM: 120,
        westM: 120,
      }),
    ).toBe(0);
    expect(DEFAULT_SLOPE_STEP_METERS).toBe(30);
  });

  it('computes ~26.6 degrees for a 30m rise over 60m horizontal distance', () => {
    expect(
      computeSlopeDegrees({
        northM: 100,
        southM: 100,
        eastM: 130,
        westM: 100,
        stepMeters: 30,
      }),
    ).toBe(26.6);
    expect(
      computeSlopeDegrees({
        northM: 100,
        southM: 130,
        eastM: 100,
        westM: 100,
      }),
    ).toBe(26.6);
  });

  it('computes >35 degrees for a steep volcanic flank', () => {
    const slope = computeSlopeDegrees({
      northM: 145,
      southM: 100,
      eastM: 135,
      westM: 100,
      stepMeters: 30,
    });
    expect(slope).not.toBeNull();
    expect(slope!).toBeGreaterThan(35);
    expect(slope).toBe(43.5);
  });

  it('returns null when any cardinal sample is missing or non-finite, or stepMeters <= 0', () => {
    expect(
      computeSlopeDegrees({ northM: null, southM: 10, eastM: 10, westM: 10 }),
    ).toBeNull();
    expect(
      computeSlopeDegrees({ northM: 10, southM: null, eastM: 10, westM: 10 }),
    ).toBeNull();
    expect(
      computeSlopeDegrees({ northM: 10, southM: 10, eastM: null, westM: 10 }),
    ).toBeNull();
    expect(
      computeSlopeDegrees({ northM: 10, southM: 10, eastM: 10, westM: null }),
    ).toBeNull();
    expect(
      computeSlopeDegrees({ northM: Number.NaN, southM: 10, eastM: 10, westM: 10 }),
    ).toBeNull();
    expect(
      computeSlopeDegrees({
        northM: 10,
        southM: Number.POSITIVE_INFINITY,
        eastM: 10,
        westM: 10,
      }),
    ).toBeNull();
    expect(
      computeSlopeDegrees({
        northM: 10,
        southM: 10,
        eastM: 10,
        westM: 10,
        stepMeters: 0,
      }),
    ).toBeNull();
    expect(
      computeSlopeDegrees({
        northM: 10,
        southM: 10,
        eastM: 10,
        westM: 10,
        stepMeters: -30,
      }),
    ).toBeNull();
  });

  it('offsets coordinates by meters with cosine-corrected longitude scaling', () => {
    const base = { lat: 9.2, lng: 124.72 };
    expect(offsetPointMeters(base.lat, base.lng, 0, 0)).toEqual(base);

    const north = offsetPointMeters(base.lat, base.lng, 30, 0);
    const east = offsetPointMeters(base.lat, base.lng, 0, 30);

    expect(north.lat).toBeGreaterThan(base.lat);
    expect(north.lng).toBeCloseTo(base.lng, 10);
    expect(east.lng).toBeGreaterThan(base.lng);
    expect(east.lat).toBeCloseTo(base.lat, 10);

    const dLat = north.lat - base.lat;
    const dLng = east.lng - base.lng;
    expect(dLat * 111195).toBeCloseTo(30, 1);
    expect(dLng * 111195 * Math.cos((base.lat * Math.PI) / 180)).toBeCloseTo(30, 1);
    expect(dLng).toBeGreaterThan(dLat);
  });
});

describe('multi-band coastal surge progression', () => {
  it('progressively unlocks SSA 1 through SSA 4 bands at 1m, 2.5m, 3.5m, and 5m', () => {
    const expectations = [
      { surgeM: 1, levels: [1], codes: ['SSA 1'] },
      { surgeM: 2.5, levels: [1, 2], codes: ['SSA 1', 'SSA 2'] },
      { surgeM: 3.5, levels: [1, 2, 3], codes: ['SSA 1', 'SSA 2', 'SSA 3'] },
      { surgeM: 5, levels: [1, 2, 3, 4], codes: ['SSA 1', 'SSA 2', 'SSA 3', 'SSA 4'] },
    ] as const;

    for (const row of expectations) {
      const fc = buildSurgeWaterGeoJson(row.surgeM, boundaries, hazards);
      const bufferBands = fc.features
        .filter((f) => f.properties?.zone_type === 'coastal_buffer')
        .map((f) => f.properties?.severity_level as number)
        .sort((a, b) => a - b);
      const surgeZones = fc.features
        .filter((f) => f.properties?.zone_type === 'surge_zone')
        .map((f) => f.properties?.severity_level as number)
        .sort((a, b) => a - b);
      const bandCodes = [
        ...new Set(fc.features.map((f) => f.properties?.band_code as string)),
      ].sort();

      expect(bufferBands, `coastal_buffer bands at ${row.surgeM}m`).toEqual(row.levels);
      expect(surgeZones, `surge_zone bands at ${row.surgeM}m`).toEqual(row.levels);
      expect(bandCodes, `band_code set at ${row.surgeM}m`).toEqual(row.codes);
    }
  });
});
