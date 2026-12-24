import type { FeatureCollection, LineString, Point } from 'geojson';

export interface MeasurePoint {
  lat: number;
  lng: number;
}

export interface ElevationSample {
  distanceM: number;
  lat: number;
  lng: number;
  elevationM: number | null;
}

export interface TerrainProfileSummary {
  totalDistanceM: number;
  bearingDeg: number | null;
  bearingCompass: string | null;
  minElevM: number | null;
  maxElevM: number | null;
  totalAscentM: number;
  totalDescentM: number;
  maxSlopeDeg: number | null;
  samples: ElevationSample[];
}

export interface MeasurePreset {
  id: string;
  label: string;
  subtitle: string;
  points: readonly MeasurePoint[];
}

export const CAMIGUIN_MEASURE_PRESETS: readonly MeasurePreset[] = [
  {
    id: 'hubangon-valley',
    label: 'Hubangon Valley → Coast',
    subtitle: 'Mahinog flash-flood catchment profile',
    points: [
      { lat: 9.1672, lng: 124.742 },
      { lat: 9.1676, lng: 124.767 },
      { lat: 9.1684, lng: 124.7875 },
    ],
  },
  {
    id: 'hibok-to-mambajao',
    label: 'Mt. Hibok-Hibok → Mambajao',
    subtitle: 'Crater summit to north coast slope',
    points: [
      { lat: 9.203, lng: 124.673 },
      { lat: 9.228, lng: 124.696 },
      { lat: 9.2504, lng: 124.7219 },
    ],
  },
] as const;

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

export function haversineDistanceMeters(a: MeasurePoint, b: MeasurePoint): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function computeBearingDegrees(a: MeasurePoint, b: MeasurePoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
}

export function computePathDistanceMeters(points: readonly MeasurePoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += haversineDistanceMeters(points[i - 1], points[i]);
  }
  return Math.round(total);
}

/**
 * Generates evenly spaced coordinate samples along a multi-point path so
 * elevation can be sampled cleanly from the 3D terrain DEM.
 */
export function samplePathCoordinates(
  points: readonly MeasurePoint[],
  sampleCount: number = 32,
): Array<{ distanceM: number; lat: number; lng: number }> {
  if (points.length === 0) return [];
  if (points.length === 1) {
    return [{ distanceM: 0, lat: points[0].lat, lng: points[0].lng }];
  }

  const segLengths: number[] = [];
  let totalM = 0;
  for (let i = 1; i < points.length; i += 1) {
    const d = haversineDistanceMeters(points[i - 1], points[i]);
    segLengths.push(d);
    totalM += d;
  }

  if (totalM <= 0) {
    return [{ distanceM: 0, lat: points[0].lat, lng: points[0].lng }];
  }

  const steps = Math.max(2, Math.min(80, Math.floor(sampleCount)));
  const out: Array<{ distanceM: number; lat: number; lng: number }> = [];

  for (let s = 0; s < steps; s += 1) {
    const targetDist = (totalM * s) / (steps - 1);
    let accum = 0;
    let chosenIdx = segLengths.length - 1;
    let frac = 1;

    for (let i = 0; i < segLengths.length; i += 1) {
      const len = segLengths[i];
      if (accum + len >= targetDist || i === segLengths.length - 1) {
        chosenIdx = i;
        frac = len > 0 ? Math.max(0, Math.min(1, (targetDist - accum) / len)) : 0;
        break;
      }
      accum += len;
    }

    const p0 = points[chosenIdx];
    const p1 = points[chosenIdx + 1];
    out.push({
      distanceM: Math.round(targetDist),
      lat: p0.lat + (p1.lat - p0.lat) * frac,
      lng: p0.lng + (p1.lng - p0.lng) * frac,
    });
  }

  return out;
}

export function buildTerrainProfileSummary(
  points: readonly MeasurePoint[],
  queryElevation: (lat: number, lng: number) => number | null,
  sampleCount: number = 32,
): TerrainProfileSummary {
  const coords = samplePathCoordinates(points, sampleCount);
  const samples: ElevationSample[] = coords.map((pt) => ({
    ...pt,
    elevationM: queryElevation(pt.lat, pt.lng),
  }));

  const totalDistanceM = computePathDistanceMeters(points);
  const bearingDeg =
    points.length >= 2
      ? computeBearingDegrees(points[0], points[points.length - 1])
      : null;
  const bearingCompass =
    bearingDeg !== null ? COMPASS_16[Math.round(bearingDeg / 22.5) % 16] : null;

  let minElevM: number | null = null;
  let maxElevM: number | null = null;
  let totalAscentM = 0;
  let totalDescentM = 0;
  let maxSlopeDeg: number | null = null;

  let prevValid: ElevationSample | null = null;
  for (const s of samples) {
    if (s.elevationM === null || !Number.isFinite(s.elevationM)) continue;
    if (minElevM === null || s.elevationM < minElevM) minElevM = s.elevationM;
    if (maxElevM === null || s.elevationM > maxElevM) maxElevM = s.elevationM;

    if (prevValid && prevValid.elevationM !== null) {
      const dElev = s.elevationM - prevValid.elevationM;
      if (dElev > 0) totalAscentM += dElev;
      else if (dElev < 0) totalDescentM += Math.abs(dElev);

      const dDist = s.distanceM - prevValid.distanceM;
      if (dDist >= 10) {
        const slope = (Math.atan(Math.abs(dElev) / dDist) * 180) / Math.PI;
        if (maxSlopeDeg === null || slope > maxSlopeDeg) {
          maxSlopeDeg = Math.round(slope * 10) / 10;
        }
      }
    }
    prevValid = s;
  }

  return {
    totalDistanceM,
    bearingDeg,
    bearingCompass,
    minElevM: minElevM !== null ? Math.round(minElevM) : null,
    maxElevM: maxElevM !== null ? Math.round(maxElevM) : null,
    totalAscentM: Math.round(totalAscentM),
    totalDescentM: Math.round(totalDescentM),
    maxSlopeDeg,
    samples,
  };
}

export function buildMeasurePathGeoJson(
  points: readonly MeasurePoint[],
): FeatureCollection<LineString | Point, { kind: 'line' | 'point'; label?: string }> {
  const features: FeatureCollection<
    LineString | Point,
    { kind: 'line' | 'point'; label?: string }
  >['features'] = [];

  if (points.length >= 2) {
    features.push({
      type: 'Feature',
      properties: { kind: 'line' },
      geometry: {
        type: 'LineString',
        coordinates: points.map((p) => [p.lng, p.lat]),
      },
    });
  }

  points.forEach((p, idx) => {
    const label = String.fromCharCode(65 + (idx % 26));
    features.push({
      type: 'Feature',
      properties: { kind: 'point', label },
      geometry: {
        type: 'Point',
        coordinates: [p.lng, p.lat],
      },
    });
  });

  return { type: 'FeatureCollection', features };
}
