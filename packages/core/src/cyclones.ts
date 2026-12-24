import type { Feature, FeatureCollection, Polygon } from 'geojson';
import { CAMIGUIN_CENTER } from './constants';
import type { CycloneProximityLevel } from './types';

/**
 * Official DOST-PAGASA Philippine Area of Responsibility (PAR) boundary vertices
 * in GeoJSON [lng, lat] order (closed ring).
 */
export const PAR_BOUNDARY_RING: readonly [number, number][] = [
  [115, 5],
  [115, 15],
  [120, 21],
  [120, 25],
  [135, 25],
  [135, 5],
  [115, 5],
] as const;

export const CYCLONE_MONITOR_RADIUS_KM = 2500;

const COMPASS_16 = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
] as const;

/**
 * Exact point-in-polygon check for the official Philippine Area of Responsibility (PAR).
 */
export function isInsidePar(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < 5 || lat > 25 || lng < 115 || lng > 135) return false;
  // Northwest diagonal boundary connects (115°E, 15°N) -> (120°E, 21°N)
  if (lat > 15 && lng < 120) {
    const maxLatOnDiagonal = 15 + ((lng - 115) / 5) * 6;
    if (lat > maxLatOnDiagonal) return false;
  }
  return true;
}

export function buildParBoundaryGeoJson(): FeatureCollection<
  Polygon,
  { id: string; label: string }
> {
  const feature: Feature<Polygon, { id: string; label: string }> = {
    type: 'Feature',
    properties: {
      id: 'pagasa-par-boundary',
      label: 'PHILIPPINE AREA OF RESPONSIBILITY (PAR)',
    },
    geometry: {
      type: 'Polygon',
      coordinates: [PAR_BOUNDARY_RING.map(([lng, lat]) => [lng, lat])],
    },
  };
  return {
    type: 'FeatureCollection',
    features: [feature],
  };
}

export function computeDistanceAndBearingFromCamiguin(
  lat: number,
  lng: number,
): { distanceKm: number; bearingDeg: number; bearingCompass: string } {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const lat1 = toRad(CAMIGUIN_CENTER.lat);
  const lat2 = toRad(lat);
  const dLat = toRad(lat - CAMIGUIN_CENTER.lat);
  const dLng = toRad(lng - CAMIGUIN_CENTER.lng);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  const distanceKm = Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(a))));

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const bearingDeg = Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
  const idx = Math.round(bearingDeg / 22.5) % 16;

  return {
    distanceKm,
    bearingDeg,
    bearingCompass: COMPASS_16[idx],
  };
}

export function classifyCycloneProximity(
  distanceKm: number,
  inPar: boolean,
): CycloneProximityLevel {
  if (distanceKm <= 350) return 'direct_watch';
  if (inPar || distanceKm <= 850) return 'par_watch';
  return 'regional';
}
