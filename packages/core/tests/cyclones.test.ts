import { describe, expect, it } from 'vitest';
import {
  buildParBoundaryGeoJson,
  CAMIGUIN_CENTER,
  classifyCycloneProximity,
  computeDistanceAndBearingFromCamiguin,
  isInsidePar,
  PAR_BOUNDARY_RING,
} from '../src/index';

describe('PAR boundary and cyclone proximity helpers', () => {
  it('identifies coordinates inside and outside the official DOST-PAGASA PAR polygon', () => {
    // Camiguin Island is squarely inside PAR
    expect(isInsidePar(CAMIGUIN_CENTER.lat, CAMIGUIN_CENTER.lng)).toBe(true);
    // Eastern Philippine Sea inside PAR
    expect(isInsidePar(15.0, 134.5)).toBe(true);
    // South of PAR (< 5°N)
    expect(isInsidePar(4.5, 125.0)).toBe(false);
    // East of PAR (> 135°E)
    expect(isInsidePar(14.0, 136.0)).toBe(false);
    // North of PAR (> 25°N)
    expect(isInsidePar(26.0, 125.0)).toBe(false);
    // Northwest diagonal clip: at lng=117.5°E, diagonal lat is 15 + (2.5/5)*6 = 18°N
    expect(isInsidePar(17.5, 117.5)).toBe(true);
    expect(isInsidePar(19.0, 117.5)).toBe(false);
    // Non-finite guard
    expect(isInsidePar(Number.NaN, 124.7)).toBe(false);
  });

  it('builds a closed GeoJSON Polygon FeatureCollection for PAR', () => {
    const fc = buildParBoundaryGeoJson();
    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features).toHaveLength(1);
    const ring = fc.features[0].geometry.coordinates[0];
    expect(ring).toHaveLength(PAR_BOUNDARY_RING.length);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
  });

  it('computes distance and compass bearing relative to Camiguin Island', () => {
    // Directly east of Camiguin (~1000 km away)
    const east = computeDistanceAndBearingFromCamiguin(CAMIGUIN_CENTER.lat, 134.0);
    expect(east.distanceKm).toBeGreaterThan(950);
    expect(east.distanceKm).toBeLessThan(1100);
    expect(east.bearingCompass).toBe('E');

    // Directly north of Camiguin
    const north = computeDistanceAndBearingFromCamiguin(15.0, CAMIGUIN_CENTER.lng);
    expect(north.distanceKm).toBeGreaterThan(600);
    expect(north.bearingCompass).toBe('N');
  });

  it('classifies cyclone proximity levels accurately', () => {
    expect(classifyCycloneProximity(220, true)).toBe('direct_watch');
    expect(classifyCycloneProximity(620, true)).toBe('par_watch');
    expect(classifyCycloneProximity(800, false)).toBe('par_watch');
    expect(classifyCycloneProximity(1450, false)).toBe('regional');
  });
});
