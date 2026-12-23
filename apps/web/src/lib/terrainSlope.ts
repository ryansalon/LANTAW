const EARTH_RADIUS_METERS = 6371000;
const DEG_PER_RAD = 180 / Math.PI;
const RAD_PER_DEG = Math.PI / 180;

export const DEFAULT_SLOPE_STEP_METERS = 30;

export interface SlopeCardinalSamples {
  northM: number | null;
  southM: number | null;
  eastM: number | null;
  westM: number | null;
  stepMeters?: number;
}

/**
 * Offsets a geographic point by local north/east distances in meters.
 */
export function offsetPointMeters(
  lat: number,
  lng: number,
  dNorthM: number,
  dEastM: number,
): { lat: number; lng: number } {
  if (dNorthM === 0 && dEastM === 0) {
    return { lat, lng };
  }
  const latRad = lat * RAD_PER_DEG;
  const cosLat = Math.max(Math.abs(Math.cos(latRad)), 1e-6);
  const dLat = (dNorthM / EARTH_RADIUS_METERS) * DEG_PER_RAD;
  const dLng = (dEastM / (EARTH_RADIUS_METERS * cosLat)) * DEG_PER_RAD;
  return {
    lat: lat + dLat,
    lng: lng + dLng,
  };
}

/**
 * Computes terrain slope in degrees (rounded to 0.1°) via 4-point finite differences.
 */
export function computeSlopeDegrees(samples: SlopeCardinalSamples): number | null {
  const { northM, southM, eastM, westM, stepMeters = DEFAULT_SLOPE_STEP_METERS } = samples;
  if (
    northM === null ||
    southM === null ||
    eastM === null ||
    westM === null ||
    !Number.isFinite(northM) ||
    !Number.isFinite(southM) ||
    !Number.isFinite(eastM) ||
    !Number.isFinite(westM) ||
    !Number.isFinite(stepMeters) ||
    stepMeters <= 0
  ) {
    return null;
  }

  const run = 2 * stepMeters;
  const dzdx = (eastM - westM) / run;
  const dzdy = (northM - southM) / run;
  const slopeDeg = Math.round(((Math.atan(Math.hypot(dzdx, dzdy)) * DEG_PER_RAD)) * 10) / 10;
  return Object.is(slopeDeg, -0) ? 0 : slopeDeg;
}
