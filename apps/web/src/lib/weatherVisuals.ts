import {
  CAMIGUIN_BBOX,
  HIBOK_HIBOK_CRATER,
  type ThermalHotspot,
  type WeatherGridPoint,
} from '@lantaw/core';
import type { Feature, FeatureCollection, LineString, Point, Polygon } from 'geojson';

export const RAINVIEWER_MAPS_URL = 'https://api.rainviewer.com/public/weather-maps.json';
/** RainViewer free public radar tiles cap native zoom at z=7 (z>=8 returns "Zoom Level Not Supported"). */
export const RAINVIEWER_MAX_ZOOM = 7;
export const NASA_FIRMS_CAMIGUIN_URL =
  'https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@124.72,9.17,11.5z';

const MAX_RAIN_FRAMES = 12;
const SAFE_RADAR_PATH_RE = /^\/[a-zA-Z0-9/_-]+$/;

const RADAR_PHT_FORMATTER = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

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

export interface RainViewerFrame {
  time: number;
  path: string;
  tileUrl: string;
}

export interface RainViewerParsed {
  host: string;
  frames: RainViewerFrame[];
}

export interface InterpolatedWind {
  u: number;
  v: number;
  speedKmh: number;
  dirDeg: number;
}

export type ThermalScanRole =
  | 'scan_bbox'
  | 'corner_bracket'
  | 'hibok_reticle'
  | 'hibok_crosshair'
  | 'scan_label';

export interface ThermalScanProperties {
  role: ThermalScanRole;
  label?: string;
}

/**
 * Clearly tagged simulation hotspots rendered ONLY when the user explicitly
 * clicks "DEMO PREVIEW". Never presented as live NASA FIRMS detections.
 */
export const DEMO_THERMAL_HOTSPOTS: readonly ThermalHotspot[] = [
  {
    id: 'demo-hibok-crater',
    lat: 9.2035,
    lng: 124.6745,
    brightness: 342,
    confidence: 'demo',
    acqDateTime: '2026-01-01T00:00:00.000Z',
    satellite: 'DEMO SIMULATION · NOT LIVE',
    frp: 18.4,
  },
  {
    id: 'demo-upland-brush',
    lat: 9.182,
    lng: 124.728,
    brightness: 318,
    confidence: 'demo',
    acqDateTime: '2026-01-01T00:00:00.000Z',
    satellite: 'DEMO SIMULATION · NOT LIVE',
    frp: 8.6,
  },
];

export function isDemoThermalHotspot(hotspot: ThermalHotspot): boolean {
  return hotspot.id.startsWith('demo-') || hotspot.confidence === 'demo';
}

export function parseRainViewerResponse(json: unknown): RainViewerParsed | null {
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    return null;
  }

  const record = json as { host?: unknown; radar?: unknown };
  if (typeof record.host !== 'string' || !record.host.trim()) {
    return null;
  }

  let parsedHost: URL;
  try {
    parsedHost = new URL(record.host.trim());
  } catch {
    return null;
  }

  if (parsedHost.protocol !== 'https:') {
    return null;
  }

  const cleanHost = `${parsedHost.protocol}//${parsedHost.host}${parsedHost.pathname}`.replace(
    /\/+$/,
    '',
  );

  const radar =
    record.radar && typeof record.radar === 'object' && !Array.isArray(record.radar)
      ? (record.radar as { past?: unknown })
      : null;
  const pastList = Array.isArray(radar?.past) ? radar.past : [];

  const validFrames: RainViewerFrame[] = [];
  for (const raw of pastList) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const entry = raw as { time?: unknown; path?: unknown };
    if (
      typeof entry.time !== 'number' ||
      !Number.isFinite(entry.time) ||
      entry.time <= 0
    ) {
      continue;
    }
    if (typeof entry.path !== 'string') continue;
    const trimmedPath = entry.path.trim().replace(/\/+$/, '');
    if (
      !trimmedPath ||
      trimmedPath.includes('..') ||
      !SAFE_RADAR_PATH_RE.test(trimmedPath)
    ) {
      continue;
    }

    validFrames.push({
      time: entry.time,
      path: trimmedPath,
      tileUrl: `${cleanHost}${trimmedPath}/256/{z}/{x}/{y}/2/1_1.png`,
    });
  }

  validFrames.sort((a, b) => a.time - b.time);

  return {
    host: cleanHost,
    frames: validFrames.slice(-MAX_RAIN_FRAMES),
  };
}

function toDownwindComponents(speedKmh: number, dirDeg: number): { u: number; v: number } {
  const rad = (dirDeg * Math.PI) / 180;
  // Meteorological wind direction is where wind originates; negate to obtain downwind flow.
  return {
    u: -speedKmh * Math.sin(rad),
    v: -speedKmh * Math.cos(rad),
  };
}

export function interpolateWindAt(
  lat: number,
  lng: number,
  points: readonly WeatherGridPoint[],
): InterpolatedWind {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || points.length === 0) {
    return { u: 0, v: 0, speedKmh: 0, dirDeg: 0 };
  }

  const cosLat = Math.max(0.1, Math.cos((lat * Math.PI) / 180));
  let weightSum = 0;
  let uSum = 0;
  let vSum = 0;

  for (const point of points) {
    if (
      !Number.isFinite(point.lat) ||
      !Number.isFinite(point.lng) ||
      !Number.isFinite(point.windSpeedKmh) ||
      !Number.isFinite(point.windDirDeg) ||
      point.windSpeedKmh < 0
    ) {
      continue;
    }

    const dLat = point.lat - lat;
    const dLng = (point.lng - lng) * cosLat;
    const distSq = dLat * dLat + dLng * dLng;

    if (distSq < 1e-10) {
      const { u, v } = toDownwindComponents(point.windSpeedKmh, point.windDirDeg);
      const normDir = ((point.windDirDeg % 360) + 360) % 360;
      return { u, v, speedKmh: point.windSpeedKmh, dirDeg: normDir };
    }

    const weight = 1 / distSq;
    const { u, v } = toDownwindComponents(point.windSpeedKmh, point.windDirDeg);
    weightSum += weight;
    uSum += u * weight;
    vSum += v * weight;
  }

  if (weightSum === 0) {
    return { u: 0, v: 0, speedKmh: 0, dirDeg: 0 };
  }

  const u = uSum / weightSum;
  const v = vSum / weightSum;
  const speedKmh = Math.hypot(u, v);
  const dirDeg =
    speedKmh < 1e-6 ? 0 : (((Math.atan2(-u, -v) * 180) / Math.PI) + 360) % 360;

  return { u, v, speedKmh, dirDeg };
}

export function windSpeedColor(speedKmh: number): string {
  if (speedKmh > 50) return '#ff9500';
  if (speedKmh >= 25) return '#f0d060';
  if (speedKmh >= 10) return '#00e5ff';
  return '#66f5d6';
}

export type PagasaWindTier =
  | 'light'
  | 'moderate'
  | 'strong'
  | 'gale'
  | 'storm'
  | 'typhoon';

export interface PagasaWindClassification {
  tier: PagasaWindTier;
  label: string;
  tcwsHint: string | null;
  color: string;
}

/**
 * Classifies surface wind speed (km/h) against official DOST-PAGASA wind and
 * Tropical Cyclone Wind Signal (TCWS #1–#5) velocity reference bands.
 * Model-derived guidance only — verify official TCWS bulletins with DOST-PAGASA.
 */
export function classifyPagasaWind(speedKmh: number): PagasaWindClassification {
  const s = Number.isFinite(speedKmh) && speedKmh > 0 ? speedKmh : 0;
  if (s >= 118) {
    return { tier: 'typhoon', label: 'TYPHOON', tcwsHint: 'TCWS #4–5', color: '#e040fb' };
  }
  if (s >= 89) {
    return { tier: 'storm', label: 'STORM', tcwsHint: 'TCWS #3', color: '#ff3d3d' };
  }
  if (s >= 62) {
    return { tier: 'gale', label: 'GALE', tcwsHint: 'TCWS #2', color: '#ff9500' };
  }
  if (s >= 39) {
    return { tier: 'strong', label: 'STRONG', tcwsHint: 'TCWS #1', color: '#facc15' };
  }
  if (s >= 20) {
    return { tier: 'moderate', label: 'MODERATE', tcwsHint: null, color: '#00e5ff' };
  }
  return { tier: 'light', label: 'LIGHT', tcwsHint: null, color: '#00e676' };
}

export interface PhilippineWindRegime {
  code: string;
  label: string;
}

/**
 * Identifies the prevailing Philippine synoptic wind system (Amihan, Habagat,
 * Easterlies) from meteorological wind origin bearing and speed.
 */
export function detectPhilippineWindRegime(
  dirDeg: number,
  speedKmh: number,
): PhilippineWindRegime {
  if (!Number.isFinite(speedKmh) || speedKmh < 4) {
    return { code: 'CALM', label: 'Calm Air' };
  }
  const norm = Number.isFinite(dirDeg) ? ((dirDeg % 360) + 360) % 360 : 0;
  if (norm >= 20 && norm < 70) {
    return { code: 'AMIHAN', label: 'NE Monsoon (Amihan)' };
  }
  if (norm >= 70 && norm <= 135) {
    return { code: 'EASTERLIES', label: 'Easterlies' };
  }
  if (norm >= 200 && norm <= 260) {
    return { code: 'HABAGAT', label: 'SW Monsoon (Habagat)' };
  }
  const compass = bearingToCompass(norm);
  return { code: `${compass} FLOW`, label: `${compass} Wind Flow` };
}

export interface PagasaRainVisualTier {
  label: string;
  color: string;
}

/**
 * Maps hourly rainfall rate (mm/h) to the DOST-PAGASA Doppler & Heavy Rainfall
 * Warning System color scale (Light -> Moderate -> Yellow -> Orange -> Red).
 */
export function classifyPagasaRainVisual(rainMmH: number): PagasaRainVisualTier {
  const r = Number.isFinite(rainMmH) && rainMmH > 0 ? rainMmH : 0;
  if (r >= 30) return { label: 'RED · TORRENTIAL', color: '#ff3d3d' };
  if (r >= 15) return { label: 'ORANGE · INTENSE', color: '#ff9500' };
  if (r >= 7.5) return { label: 'YELLOW · HEAVY', color: '#facc15' };
  if (r >= 2.5) return { label: 'MODERATE', color: '#22c55e' };
  if (r >= 0.5) return { label: 'LIGHT', color: '#38bdf8' };
  return { label: 'DRY', color: '#00e676' };
}

export function bearingToCompass(dirDeg: number): string {
  if (!Number.isFinite(dirDeg)) return 'N';
  const normalized = ((dirDeg % 360) + 360) % 360;
  const index = Math.round(normalized / 22.5) % COMPASS_16.length;
  return COMPASS_16[index];
}

export function formatRadarTimePht(unixSeconds: number): string {
  if (!Number.isFinite(unixSeconds) || unixSeconds <= 0) return '—';
  return `${RADAR_PHT_FORMATTER.format(new Date(unixSeconds * 1000))} PHT`;
}

function createCircleRing(
  centerLng: number,
  centerLat: number,
  radiusKm: number,
  steps = 48,
): [number, number][] {
  const earthRadiusKm = 6371;
  const latRad = (centerLat * Math.PI) / 180;
  const cosLat = Math.max(0.1, Math.cos(latRad));
  const coords: [number, number][] = [];
  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2;
    const dLat = ((radiusKm * Math.sin(angle)) / earthRadiusKm) * (180 / Math.PI);
    const dLng = ((radiusKm * Math.cos(angle)) / (earthRadiusKm * cosLat)) * (180 / Math.PI);
    coords.push([centerLng + dLng, centerLat + dLat]);
  }
  return coords;
}

export function buildThermalScanBoundsGeoJson(): FeatureCollection<
  Polygon | LineString | Point,
  ThermalScanProperties
> {
  const [minLng, minLat, maxLng, maxLat] = CAMIGUIN_BBOX;
  const cornerLenLng = 0.042;
  const cornerLenLat = 0.038;
  const { lng: craterLng, lat: craterLat } = HIBOK_HIBOK_CRATER;

  const bboxFeature: Feature<Polygon, ThermalScanProperties> = {
    type: 'Feature',
    properties: { role: 'scan_bbox' },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [minLng, minLat],
          [maxLng, minLat],
          [maxLng, maxLat],
          [minLng, maxLat],
          [minLng, minLat],
        ],
      ],
    },
  };

  const corners: Feature<LineString, ThermalScanProperties>[] = [
    {
      type: 'Feature',
      properties: { role: 'corner_bracket' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [minLng, maxLat - cornerLenLat],
          [minLng, maxLat],
          [minLng + cornerLenLng, maxLat],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { role: 'corner_bracket' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [maxLng - cornerLenLng, maxLat],
          [maxLng, maxLat],
          [maxLng, maxLat - cornerLenLat],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { role: 'corner_bracket' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [maxLng, minLat + cornerLenLat],
          [maxLng, minLat],
          [maxLng - cornerLenLng, minLat],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { role: 'corner_bracket' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [minLng + cornerLenLng, minLat],
          [minLng, minLat],
          [minLng, minLat + cornerLenLat],
        ],
      },
    },
  ];

  const reticleRing: Feature<LineString, ThermalScanProperties> = {
    type: 'Feature',
    properties: { role: 'hibok_reticle' },
    geometry: {
      type: 'LineString',
      coordinates: createCircleRing(craterLng, craterLat, 2.2),
    },
  };

  const crossSpanLat = 0.032;
  const crossSpanLng = 0.032 / Math.max(0.1, Math.cos((craterLat * Math.PI) / 180));
  const crosshairs: Feature<LineString, ThermalScanProperties>[] = [
    {
      type: 'Feature',
      properties: { role: 'hibok_crosshair' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [craterLng - crossSpanLng, craterLat],
          [craterLng + crossSpanLng, craterLat],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { role: 'hibok_crosshair' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [craterLng, craterLat - crossSpanLat],
          [craterLng, craterLat + crossSpanLat],
        ],
      },
    },
  ];

  const scanLabel: Feature<Point, ThermalScanProperties> = {
    type: 'Feature',
    properties: {
      role: 'scan_label',
      label: 'THERMAL SCAN SECTOR · VIIRS',
    },
    geometry: {
      type: 'Point',
      coordinates: [(minLng + maxLng) / 2, maxLat],
    },
  };

  return {
    type: 'FeatureCollection',
    features: [bboxFeature, ...corners, reticleRing, ...crosshairs, scanLabel],
  };
}
