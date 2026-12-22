import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type {
  BoundaryFeatureCollection,
  HazardFeatureCollection,
  HistoricalZoneFeatureCollection,
} from '@lantaw/core';
import { describe, expect, it } from 'vitest';
import {
  buildSurgeWaterGeoJson,
  clampSurgeMeters,
  describeSurgeAdvisoryLevel,
  formatRouteDistance,
  getHistoricalEraZones,
  SURGE_ACCURACY_DISCLAIMER,
  SURGE_ADVISORY_BANDS,
  SURGE_MAX_METERS,
  SURGE_MIN_METERS,
  SURGE_STEP_METERS,
  toggleEdgeIdInList,
} from '../src/lib/simulators';

const DATA_DIR = resolve(__dirname, '../public/data');

function loadFixture<T>(filename: string): T {
  const raw = readFileSync(resolve(DATA_DIR, filename), 'utf8');
  return JSON.parse(raw) as T;
}

const boundaries = loadFixture<BoundaryFeatureCollection>('camiguin-boundaries.geojson');
const hazards = loadFixture<HazardFeatureCollection>('camiguin-hazards-query.geojson');
const history = loadFixture<HistoricalZoneFeatureCollection>('camiguin-history.geojson');

describe('simulators helpers', () => {
  describe('surge constants and clamping', () => {
    it('exports expected bounds and accuracy disclaimer mentioning 30m DEM and UP NOAH', () => {
      expect(SURGE_MIN_METERS).toBe(0);
      expect(SURGE_MAX_METERS).toBe(6);
      expect(SURGE_STEP_METERS).toBe(0.5);
      expect(SURGE_ACCURACY_DISCLAIMER).toMatch(/30m/i);
      expect(SURGE_ACCURACY_DISCLAIMER).toMatch(/DEM/i);
      expect(SURGE_ACCURACY_DISCLAIMER).toMatch(/UP NOAH/i);
    });

    it('clamps out-of-range, non-finite, and off-step values cleanly', () => {
      expect(clampSurgeMeters(-2)).toBe(0);
      expect(clampSurgeMeters(9)).toBe(6);
      expect(clampSurgeMeters(Number.NaN)).toBe(0);
      expect(clampSurgeMeters(Number.POSITIVE_INFINITY)).toBe(0);
      expect(clampSurgeMeters(Number.NEGATIVE_INFINITY)).toBe(0);
      expect(clampSurgeMeters(2.3)).toBe(2.5);
      expect(clampSurgeMeters(2.2)).toBe(2);
      expect(clampSurgeMeters(-0)).toBe(0);
      expect(Object.is(clampSurgeMeters(-0.1), 0)).toBe(true);
      expect(clampSurgeMeters(3.5)).toBe(3.5);
    });

    it('aligns describeSurgeAdvisoryLevel with canonical UP NOAH SSA 1–4 boundary table', () => {
      expect(SURGE_ADVISORY_BANDS.map((b) => ({ code: b.code, max: b.maxMeters }))).toEqual([
        { code: 'SSA 1', max: 2 },
        { code: 'SSA 2', max: 3 },
        { code: 'SSA 3', max: 4 },
        { code: 'SSA 4', max: 6 },
      ]);

      expect(describeSurgeAdvisoryLevel(0)).toMatchObject({
        label: 'BASELINE · NO SURGE',
        tone: 'nominal',
      });
      expect(describeSurgeAdvisoryLevel(1.5)).toMatchObject({
        label: 'LOW RANGE · REF. ADV 1',
        tone: 'advisory',
      });
      expect(describeSurgeAdvisoryLevel(2)).toMatchObject({
        label: 'LOW RANGE · REF. ADV 1',
        tone: 'advisory',
      });
      expect(describeSurgeAdvisoryLevel(2.5)).toMatchObject({
        label: 'MODERATE RANGE · REF. ADV 2',
        tone: 'advisory',
      });
      expect(describeSurgeAdvisoryLevel(3)).toMatchObject({
        label: 'MODERATE RANGE · REF. ADV 2',
        tone: 'advisory',
      });
      expect(describeSurgeAdvisoryLevel(3.5)).toMatchObject({
        label: 'HIGH RANGE · REF. ADV 3',
        tone: 'alert',
      });
      expect(describeSurgeAdvisoryLevel(4)).toMatchObject({
        label: 'HIGH RANGE · REF. ADV 3',
        tone: 'alert',
      });
      expect(describeSurgeAdvisoryLevel(4.5)).toMatchObject({
        label: 'EXTREME RANGE · REF. ADV 4',
        tone: 'alert',
      });
      expect(describeSurgeAdvisoryLevel(6)).toMatchObject({
        label: 'EXTREME RANGE · REF. ADV 4',
        tone: 'alert',
      });
    });
  });

  describe('toggleEdgeIdInList', () => {
    it('adds an edge ID once and removes it on second call without mutating input', () => {
      const initial: readonly string[] = ['edge-a'];
      const added = toggleEdgeIdInList(initial, 'edge-b');
      expect(added).toEqual(['edge-a', 'edge-b']);
      expect(initial).toEqual(['edge-a']);

      const removed = toggleEdgeIdInList(added, 'edge-b');
      expect(removed).toEqual(['edge-a']);
      expect(added).toEqual(['edge-a', 'edge-b']);

      const removedLast = toggleEdgeIdInList(removed, 'edge-a');
      expect(removedLast).toEqual([]);
    });

    it('deduplicates if an already-present ID is toggled off', () => {
      expect(toggleEdgeIdInList(['edge-a', 'edge-a', 'edge-b'], 'edge-a')).toEqual(['edge-b']);
    });
  });

  describe('buildSurgeWaterGeoJson', () => {
    it('returns an empty FeatureCollection at 0m or negative/invalid surge levels', () => {
      expect(buildSurgeWaterGeoJson(0, boundaries, hazards)).toEqual({
        type: 'FeatureCollection',
        features: [],
      });
      expect(buildSurgeWaterGeoJson(-1, boundaries, hazards).features).toEqual([]);
      expect(buildSurgeWaterGeoJson(Number.NaN, boundaries, hazards).features).toEqual([]);
    });

    it('returns valid closed Polygon features inside Camiguin with height_m proportional to surgeMeters', () => {
      const collection = buildSurgeWaterGeoJson(3.5, boundaries, hazards);
      expect(collection.type).toBe('FeatureCollection');
      expect(collection.features.length).toBeGreaterThanOrEqual(2);

      const zoneTypes = new Set(
        collection.features.map((f) => f.properties?.zone_type as string),
      );
      expect(zoneTypes.has('surge_zone')).toBe(true);
      expect(zoneTypes.has('coastal_buffer')).toBe(true);

      const expectedSurgeCount = hazards.features.filter(
        (f) => f.properties.hazard_category === 'storm_surge',
      ).length;
      const surgeZoneFeatures = collection.features.filter(
        (f) => f.properties?.zone_type === 'surge_zone',
      );
      expect(surgeZoneFeatures).toHaveLength(expectedSurgeCount);

      for (const feature of collection.features) {
        expect(feature.geometry.type === 'Polygon' || feature.geometry.type === 'MultiPolygon').toBe(true);
        const heightM = feature.properties?.height_m;
        expect(typeof heightM).toBe('number');
        expect(heightM).toBe(3.5);

        let rings;
        if (feature.geometry.type === 'Polygon') {
          rings = feature.geometry.coordinates;
        } else if (feature.geometry.type === 'MultiPolygon') {
          rings = feature.geometry.coordinates.flat();
        } else {
          throw new Error(`Expected Polygon or MultiPolygon, got ${feature.geometry.type}`);
        }
        for (const ring of rings) {
          expect(ring.length).toBeGreaterThanOrEqual(4);
          expect(ring[0]).toEqual(ring[ring.length - 1]);
          for (const [lng, lat] of ring) {
            expect(lng).toBeGreaterThanOrEqual(124.55);
            expect(lng).toBeLessThanOrEqual(124.9);
            expect(lat).toBeGreaterThanOrEqual(9.02);
            expect(lat).toBeLessThanOrEqual(9.35);
          }
        }
      }

      const higher = buildSurgeWaterGeoJson(6, boundaries, hazards);
      expect(higher.features[0].properties?.height_m).toBe(6);
    });

    it('returns empty features when both boundaries and hazards are null', () => {
      expect(buildSurgeWaterGeoJson(2, null, null).features).toEqual([]);
    });
  });

  describe('getHistoricalEraZones', () => {
    it('returns no zones for present era or null history collection', () => {
      expect(getHistoricalEraZones('present', history)).toEqual([]);
      expect(getHistoricalEraZones('1951', null)).toEqual([]);
      expect(getHistoricalEraZones('1871', null)).toEqual([]);
    });

    it('returns illustrative 1951 Mt. Hibok-Hibok zone for 1951 era', () => {
      const zones = getHistoricalEraZones('1951', history);
      expect(zones).toHaveLength(1);
      expect(zones[0].properties.era).toBe('1951');
      expect(zones[0].properties.year).toBe(1951);
      expect(zones[0].properties.title).toMatch(/Hibok-Hibok/i);
      expect(zones[0].properties.verification_status).toBe('illustrative');
    });

    it('returns illustrative 1871 Old Vulcan / Sunken Cemetery zone for 1871 era', () => {
      const zones = getHistoricalEraZones('1871', history);
      expect(zones).toHaveLength(1);
      expect(zones[0].properties.era).toBe('1871');
      expect(zones[0].properties.year).toBe(1871);
      expect(zones[0].properties.title).toMatch(/Old Vulcan|Sunken Cemetery/i);
      expect(zones[0].properties.verification_status).toBe('illustrative');
    });
  });

  describe('formatRouteDistance', () => {
    it('formats meters under 1km and km with 2 decimal places above', () => {
      expect(formatRouteDistance(0)).toBe('0 m');
      expect(formatRouteDistance(642.4)).toBe('642 m');
      expect(formatRouteDistance(1000)).toBe('1.00 km');
      expect(formatRouteDistance(2991)).toBe('2.99 km');
    });
  });
});
