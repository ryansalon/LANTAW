import {
  AGENCY_LINKS,
  buildRainMonitorFromOpenMeteo,
  CAMIGUIN_CENTER,
  CAMIGUIN_PORTS,
  classifyCycloneProximity,
  computeDistanceAndBearingFromCamiguin,
  CYCLONE_MONITOR_RADIUS_KM,
  isInsidePar,
  LIFELINE_LINKS,
  SEISMIC_RADIUS_KM,
  type CycloneItem,
  type MarinePortStatus,
  type MarineSeaStateData,
  type MarineSeaStateLevel,
  type OpenMeteoHourlyGridItem,
  type QuakeItem,
  type TelemetryEnvelope,
  type TelemetryFeedName,
  type ThermalHotspot,
  type VolcanoStatus,
  type WeatherGridData,
  type WeatherGridPoint,
} from '@lantaw/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTwinStore } from '../state/useTwinStore';

const QUAKE_POLL_MS = 3 * 60 * 1000;
const WEATHER_POLL_MS = 15 * 60 * 1000;
const THERMAL_POLL_MS = 30 * 60 * 1000;
const VOLCANO_POLL_MS = 30 * 60 * 1000;
const MARINE_POLL_MS = 15 * 60 * 1000;
const CYCLONES_POLL_MS = 30 * 60 * 1000;
const FETCH_TIMEOUT_MS = 12_000;

const MARINE_GUIDANCE_NOTE =
  'Model wave guidance only — not an official ferry cancellation status. Verify advisories directly with PCG Northern Mindanao.';

const SEA_STATE_RANK: Record<MarineSeaStateLevel, number> = {
  calm: 0,
  moderate: 1,
  rough: 2,
  very_rough: 3,
};

const WORKER_OFFLINE_WARNING = import.meta.env.DEV
  ? 'Local Worker offline — start npm run dev:worker for PHIVOLCS & NASA FIRMS'
  : 'Live telemetry proxy temporarily unreachable — verify directly with DOST-PHIVOLCS & DOST-PAGASA';

const GRID_MIN_LAT = 9.09;
const GRID_MAX_LAT = 9.26;
const GRID_MIN_LNG = 124.62;
const GRID_MAX_LNG = 124.8;
const GRID_SIZE = 5;

const apiBaseUrl = (() => {
  const raw = import.meta.env.VITE_API_BASE_URL;
  if (typeof raw === 'string' && raw.trim()) {
    return raw.trim().replace(/\/+$/, '');
  }
  return '/api/v1';
})();

// Tiny module-level coordination so map clicks and LiveAlertsDrawer refresh stay decoupled.
type Listener = () => void;
const refreshListeners = new Set<Listener>();
let focusedQuakeId: string | null = null;
const focusedQuakeListeners = new Set<(id: string | null) => void>();

export function triggerTelemetryRefresh(): void {
  for (const listener of refreshListeners) {
    listener();
  }
}

export function setFocusedQuakeId(id: string | null): void {
  focusedQuakeId = id;
  for (const listener of focusedQuakeListeners) {
    listener(id);
  }
}

export function useFocusedQuakeId(): string | null {
  const [id, setId] = useState<string | null>(focusedQuakeId);
  useEffect(() => {
    const handler = (next: string | null) => setId(next);
    focusedQuakeListeners.add(handler);
    setId(focusedQuakeId);
    return () => {
      focusedQuakeListeners.delete(handler);
    };
  }, []);
  return id;
}

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

function finiteNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : Number.NaN;
}

function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

function circularMeanDeg(anglesDeg: number[]): number {
  let sinSum = 0;
  let cosSum = 0;
  for (const angle of anglesDeg) {
    const rad = (angle * Math.PI) / 180;
    sinSum += Math.sin(rad);
    cosSum += Math.cos(rad);
  }
  if (sinSum === 0 && cosSum === 0) return 0;
  return Math.round((((Math.atan2(sinSum, cosSum) * 180) / Math.PI) + 360) % 360);
}

function describeCondition(maxRainMmH: number, maxWindKmh: number): string {
  let rainLabel: string | null = null;
  if (maxRainMmH >= 15) rainLabel = 'Heavy rain';
  else if (maxRainMmH >= 5) rainLabel = 'Moderate rain';
  else if (maxRainMmH >= 0.5) rainLabel = 'Light rain';
  else if (maxRainMmH >= 0.1) rainLabel = 'Passing drizzle';

  let windLabel: string | null = null;
  if (maxWindKmh >= 50) windLabel = 'strong winds';
  else if (maxWindKmh >= 30) windLabel = 'breezy winds';

  if (rainLabel && windLabel) return `${rainLabel} with ${windLabel}`;
  if (rainLabel) return rainLabel;
  if (windLabel) return windLabel.charAt(0).toUpperCase() + windLabel.slice(1);
  return 'Calm & mostly dry';
}

function buildGridCoords(): Array<{ lat: number; lng: number }> {
  const coords: Array<{ lat: number; lng: number }> = [];
  for (let i = 0; i < GRID_SIZE; i += 1) {
    const lat = GRID_MIN_LAT + ((GRID_MAX_LAT - GRID_MIN_LAT) * i) / (GRID_SIZE - 1);
    for (let j = 0; j < GRID_SIZE; j += 1) {
      const lng = GRID_MIN_LNG + ((GRID_MAX_LNG - GRID_MIN_LNG) * j) / (GRID_SIZE - 1);
      coords.push({ lat: Number(lat.toFixed(4)), lng: Number(lng.toFixed(4)) });
    }
  }
  return coords;
}

async function fetchJsonWithTimeout(url: string, parentSignal?: AbortSignal): Promise<unknown> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const onParentAbort = () => controller.abort();
  parentSignal?.addEventListener('abort', onParentAbort, { once: true });

  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      throw new Error('non-JSON response');
    }
    return await res.json();
  } finally {
    window.clearTimeout(timer);
    parentSignal?.removeEventListener('abort', onParentAbort);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidSeaState(value: unknown): value is MarineSeaStateLevel {
  return (
    value === 'calm' ||
    value === 'moderate' ||
    value === 'rough' ||
    value === 'very_rough'
  );
}

function classifySeaState(waveHeightM: number): MarineSeaStateLevel {
  if (waveHeightM < 0.8) return 'calm';
  if (waveHeightM < 1.5) return 'moderate';
  if (waveHeightM < 2.5) return 'rough';
  return 'very_rough';
}

function isValidFeedData(feed: TelemetryFeedName, data: unknown): boolean {
  if (feed === 'quakes' || feed === 'thermal') {
    return Array.isArray(data);
  }
  if (feed === 'weather') {
    return (
      isRecord(data) &&
      Array.isArray(data.points) &&
      isRecord(data.islandSummary)
    );
  }
  if (feed === 'volcano') {
    if (!isRecord(data) || !('alertLevel' in data)) return false;
    const level = data.alertLevel;
    return (
      level === null ||
      (typeof level === 'number' && Number.isInteger(level) && level >= 0 && level <= 5)
    );
  }
  if (feed === 'marine') {
    if (!isRecord(data) || !Array.isArray(data.ports)) return false;
    if (
      typeof data.maxWaveHeightM !== 'number' ||
      !Number.isFinite(data.maxWaveHeightM) ||
      data.maxWaveHeightM < 0 ||
      !isValidSeaState(data.worstSeaState)
    ) {
      return false;
    }
    return data.ports.every(
      (port) =>
        isRecord(port) &&
        typeof port.id === 'string' &&
        typeof port.name === 'string' &&
        typeof port.waveHeightM === 'number' &&
        Number.isFinite(port.waveHeightM) &&
        port.waveHeightM >= 0 &&
        typeof port.swellWaveHeightM === 'number' &&
        Number.isFinite(port.swellWaveHeightM) &&
        port.swellWaveHeightM >= 0 &&
        typeof port.waveDirectionDeg === 'number' &&
        Number.isFinite(port.waveDirectionDeg) &&
        typeof port.wavePeriodS === 'number' &&
        Number.isFinite(port.wavePeriodS) &&
        port.wavePeriodS >= 0 &&
        isValidSeaState(port.seaState),
    );
  }
  return false;
}

export function isValidEnvelope<T>(
  raw: unknown,
  expectedFeed: TelemetryFeedName,
): raw is TelemetryEnvelope<T> {
  if (!isRecord(raw)) return false;
  return (
    raw.feed === expectedFeed &&
    (raw.status === 'live' ||
      raw.status === 'stale' ||
      raw.status === 'fallback' ||
      raw.status === 'unavailable') &&
    typeof raw.fetchedAt === 'string' &&
    'data' in raw &&
    isValidFeedData(expectedFeed, raw.data)
  );
}

async function fetchProxyEnvelope<T>(
  feed: TelemetryFeedName,
  signal: AbortSignal,
): Promise<TelemetryEnvelope<T>> {
  const payload = await fetchJsonWithTimeout(`${apiBaseUrl}/${feed}`, signal);
  if (!isValidEnvelope<T>(payload, feed)) {
    throw new Error(`invalid ${feed} envelope`);
  }
  return payload;
}

async function fetchUsgsQuakesFallback(
  signal: AbortSignal,
): Promise<TelemetryEnvelope<QuakeItem[]>> {
  const fetchedAt = new Date().toISOString();
  const params = new URLSearchParams({
    format: 'geojson',
    latitude: String(CAMIGUIN_CENTER.lat),
    longitude: String(CAMIGUIN_CENTER.lng),
    maxradiuskm: String(SEISMIC_RADIUS_KM),
    orderby: 'time',
    limit: '50',
  });

  try {
    const payload = await fetchJsonWithTimeout(
      `https://earthquake.usgs.gov/fdsnws/event/1/query?${params.toString()}`,
      signal,
    );
    const features = (payload as { features?: unknown })?.features;
    if (!Array.isArray(features)) {
      throw new Error('missing USGS features');
    }

    const items: QuakeItem[] = [];
    for (const rawFeature of features) {
      if (typeof rawFeature !== 'object' || rawFeature === null) continue;
      const feature = rawFeature as {
        id?: unknown;
        properties?: { mag?: unknown; time?: unknown; place?: unknown; url?: unknown };
        geometry?: { coordinates?: unknown };
      };
      const coords = feature.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) continue;
      const lng = coords[0];
      const lat = coords[1];
      const depthKm = typeof coords[2] === 'number' && Number.isFinite(coords[2]) ? coords[2] : 0;
      const magnitude = feature.properties?.mag;
      const timeMs = feature.properties?.time;
      if (
        typeof lng !== 'number' ||
        typeof lat !== 'number' ||
        typeof magnitude !== 'number' ||
        typeof timeMs !== 'number' ||
        !Number.isFinite(lng) ||
        !Number.isFinite(lat) ||
        !Number.isFinite(magnitude) ||
        !Number.isFinite(timeMs)
      ) {
        continue;
      }

      const distanceKm = haversineKm(CAMIGUIN_CENTER, { lat, lng });
      if (distanceKm > SEISMIC_RADIUS_KM) continue;

      items.push({
        id:
          typeof feature.id === 'string' && feature.id.trim()
            ? `usgs-${feature.id}`
            : `usgs-${Math.round(timeMs / 1000)}-${lat.toFixed(2)}-${lng.toFixed(2)}`,
        time: new Date(timeMs).toISOString(),
        magnitude,
        depthKm: roundOne(depthKm),
        lat,
        lng,
        place:
          typeof feature.properties?.place === 'string' && feature.properties.place.trim()
            ? feature.properties.place.trim()
            : `${lat.toFixed(2)}°N, ${lng.toFixed(2)}°E`,
        distanceKm: roundOne(distanceKm),
        source: 'USGS',
        url:
          typeof feature.properties?.url === 'string'
            ? feature.properties.url
            : AGENCY_LINKS.USGS,
      });
    }

    items.sort((a, b) => Date.parse(b.time) - Date.parse(a.time));

    return {
      feed: 'quakes',
      status: 'fallback',
      fetchedAt,
      source: 'USGS Earthquake Hazards Program',
      sourceUrl: AGENCY_LINKS.USGS,
      warning: WORKER_OFFLINE_WARNING,
      data: items,
    };
  } catch {
    return {
      feed: 'quakes',
      status: 'unavailable',
      fetchedAt,
      source: 'DOST-PHIVOLCS + USGS',
      sourceUrl: AGENCY_LINKS.PHIVOLCS,
      warning: WORKER_OFFLINE_WARNING,
      data: [],
    };
  }
}

async function fetchOpenMeteoFallback(
  signal: AbortSignal,
): Promise<TelemetryEnvelope<WeatherGridData>> {
  const nowMs = Date.now();
  const fetchedAt = new Date(nowMs).toISOString();
  const coords = buildGridCoords();
  const params = new URLSearchParams({
    latitude: coords.map((c) => c.lat).join(','),
    longitude: coords.map((c) => c.lng).join(','),
    current:
      'temperature_2m,precipitation,wind_speed_10m,wind_direction_10m,pressure_msl',
    hourly: 'precipitation,precipitation_probability',
    past_hours: '24',
    forecast_hours: '24',
    timezone: 'Asia/Manila',
  });

  try {
    const raw = await fetchJsonWithTimeout(
      `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
      signal,
    );
    const list = Array.isArray(raw) ? raw : [raw];
    const points: WeatherGridPoint[] = [];
    const hourlyGridItems: OpenMeteoHourlyGridItem[] = [];

    for (let i = 0; i < list.length; i += 1) {
      const item = list[i] as {
        latitude?: unknown;
        longitude?: unknown;
        current?: {
          temperature_2m?: unknown;
          precipitation?: unknown;
          wind_speed_10m?: unknown;
          wind_direction_10m?: unknown;
          pressure_msl?: unknown;
        };
        hourly?: {
          time?: unknown;
          precipitation?: unknown;
          precipitation_probability?: unknown;
        };
      } | null;
      const c = item?.current;
      if (!c) continue;
      const fallbackCoord = coords[i];
      const lat =
        typeof item?.latitude === 'number' && Number.isFinite(item.latitude)
          ? item.latitude
          : fallbackCoord?.lat;
      const lng =
        typeof item?.longitude === 'number' && Number.isFinite(item.longitude)
          ? item.longitude
          : fallbackCoord?.lng;
      const temperatureC = finiteNumber(c.temperature_2m);
      const rainMmH = finiteNumber(c.precipitation);
      const windSpeedKmh = finiteNumber(c.wind_speed_10m);
      const windDirDeg = finiteNumber(c.wind_direction_10m);
      const pressureHpa = finiteNumber(c.pressure_msl);

      if (
        lat === undefined ||
        lng === undefined ||
        !Number.isFinite(temperatureC) ||
        !Number.isFinite(rainMmH) ||
        !Number.isFinite(windSpeedKmh) ||
        !Number.isFinite(windDirDeg) ||
        !Number.isFinite(pressureHpa)
      ) {
        continue;
      }

      const roundedRain = roundOne(rainMmH);
      points.push({
        lat,
        lng,
        rainMmH: roundedRain,
        windSpeedKmh: roundOne(windSpeedKmh),
        windDirDeg: Math.round((windDirDeg + 360) % 360),
        temperatureC: roundOne(temperatureC),
        pressureHpa: roundOne(pressureHpa),
      });

      const hourlyTimes = Array.isArray(item?.hourly?.time)
        ? item.hourly.time.filter((t): t is string => typeof t === 'string')
        : [];
      const hourlyPrecipitation = Array.isArray(item?.hourly?.precipitation)
        ? item.hourly.precipitation.map((v) => {
            const n = finiteNumber(v);
            return Number.isFinite(n) && n >= 0 ? n : 0;
          })
        : [];
      const hourlyProbability = Array.isArray(
        item?.hourly?.precipitation_probability,
      )
        ? item.hourly.precipitation_probability.map((v) => {
            const n = finiteNumber(v);
            return Number.isFinite(n) ? n : null;
          })
        : undefined;

      hourlyGridItems.push({
        lat,
        lng,
        currentRainMmH: roundedRain,
        hourlyTimes,
        hourlyPrecipitation,
        hourlyProbability,
      });
    }

    if (points.length === 0) {
      throw new Error('empty Open-Meteo grid');
    }

    const maxRain = Math.max(...points.map((p) => p.rainMmH));
    const maxWind = Math.max(...points.map((p) => p.windSpeedKmh));
    const meanTemp = points.reduce((sum, p) => sum + p.temperatureC, 0) / points.length;
    const meanPressure =
      points.reduce((sum, p) => sum + p.pressureHpa, 0) / points.length;
    const rainMonitor = buildRainMonitorFromOpenMeteo(hourlyGridItems, nowMs);

    return {
      feed: 'weather',
      status: import.meta.env.DEV ? 'fallback' : 'live',
      fetchedAt,
      source: 'Open-Meteo',
      sourceUrl: AGENCY_LINKS.OPEN_METEO,
      warning: import.meta.env.DEV ? WORKER_OFFLINE_WARNING : null,
      data: {
        islandSummary: {
          rainMmH: roundOne(maxRain),
          windSpeedKmh: roundOne(maxWind),
          windDirDeg: circularMeanDeg(points.map((p) => p.windDirDeg)),
          temperatureC: roundOne(meanTemp),
          pressureHpa: roundOne(meanPressure),
          condition: describeCondition(maxRain, maxWind),
        },
        points,
        rainMonitor,
      },
    };
  } catch {
    return {
      feed: 'weather',
      status: 'unavailable',
      fetchedAt,
      source: 'Open-Meteo',
      sourceUrl: AGENCY_LINKS.OPEN_METEO,
      warning: WORKER_OFFLINE_WARNING,
      data: {
        islandSummary: {
          rainMmH: 0,
          windSpeedKmh: 0,
          windDirDeg: 0,
          temperatureC: 0,
          pressureHpa: 0,
          condition: 'Weather data unavailable',
        },
        points: [],
      },
    };
  }
}

function makeUnavailableThermal(warning: string): TelemetryEnvelope<ThermalHotspot[]> {
  return {
    feed: 'thermal',
    status: 'unavailable',
    fetchedAt: new Date().toISOString(),
    source: 'NASA FIRMS',
    sourceUrl: AGENCY_LINKS.NASA_FIRMS,
    warning,
    data: [],
  };
}

function makeUnavailableVolcano(warning: string): TelemetryEnvelope<VolcanoStatus> {
  return {
    feed: 'volcano',
    status: 'unavailable',
    fetchedAt: new Date().toISOString(),
    source: 'DOST-PHIVOLCS',
    sourceUrl: AGENCY_LINKS.PHIVOLCS,
    warning,
    data: {
      volcano: 'Mt. Hibok-Hibok',
      alertLevel: null,
      label: 'Status unavailable — verify on PHIVOLCS',
      summary: warning,
      updatedAt: null,
    },
  };
}

function makeUnavailableMarine(warning: string): TelemetryEnvelope<MarineSeaStateData> {
  return {
    feed: 'marine',
    status: 'unavailable',
    fetchedAt: new Date().toISOString(),
    source: 'Open-Meteo Marine',
    sourceUrl: LIFELINE_LINKS.OPEN_METEO_MARINE,
    warning,
    data: {
      ports: [],
      maxWaveHeightM: 0,
      worstSeaState: 'calm',
      guidanceNote: MARINE_GUIDANCE_NOTE,
    },
  };
}

function makeUnavailableCyclones(warning: string): TelemetryEnvelope<CycloneItem[]> {
  return {
    feed: 'cyclones',
    status: 'unavailable',
    fetchedAt: new Date().toISOString(),
    source: 'GDACS / DOST-PAGASA',
    sourceUrl: AGENCY_LINKS.PAGASA_TCB,
    warning,
    data: [],
  };
}

async function fetchOpenMeteoMarineFallback(
  signal: AbortSignal,
): Promise<TelemetryEnvelope<MarineSeaStateData>> {
  const fetchedAt = new Date().toISOString();
  const params = new URLSearchParams({
    latitude: CAMIGUIN_PORTS.map((port) => port.lat).join(','),
    longitude: CAMIGUIN_PORTS.map((port) => port.lng).join(','),
    current: 'wave_height,swell_wave_height,wave_direction,wave_period',
    timezone: 'Asia/Manila',
  });

  try {
    const raw = await fetchJsonWithTimeout(
      `https://marine-api.open-meteo.com/v1/marine?${params.toString()}`,
      signal,
    );
    const list = Array.isArray(raw) ? raw : [raw];
    const ports: MarinePortStatus[] = [];

    for (let i = 0; i < CAMIGUIN_PORTS.length; i += 1) {
      const spec = CAMIGUIN_PORTS[i];
      const item = list[i] as {
        current?: {
          wave_height?: unknown;
          swell_wave_height?: unknown;
          wave_direction?: unknown;
          wave_period?: unknown;
        };
      } | null;
      const c = item?.current;
      if (!c) continue;
      const waveHeightM = finiteNumber(c.wave_height);
      const swellWaveHeightM = finiteNumber(c.swell_wave_height);
      const waveDirectionDeg = finiteNumber(c.wave_direction);
      const wavePeriodS = finiteNumber(c.wave_period);

      if (
        !Number.isFinite(waveHeightM) ||
        waveHeightM < 0 ||
        !Number.isFinite(swellWaveHeightM) ||
        swellWaveHeightM < 0 ||
        !Number.isFinite(waveDirectionDeg) ||
        !Number.isFinite(wavePeriodS) ||
        wavePeriodS < 0
      ) {
        continue;
      }

      ports.push({
        id: spec.id,
        name: spec.name,
        municipality: spec.municipality,
        lat: spec.lat,
        lng: spec.lng,
        waveHeightM: roundOne(waveHeightM),
        swellWaveHeightM: roundOne(swellWaveHeightM),
        waveDirectionDeg: Math.round(((waveDirectionDeg % 360) + 360) % 360),
        wavePeriodS: roundOne(wavePeriodS),
        seaState: classifySeaState(waveHeightM),
      });
    }

    if (ports.length === 0) {
      throw new Error('empty marine response');
    }

    let maxWaveHeightM = 0;
    let worstSeaState: MarineSeaStateLevel = 'calm';
    for (const port of ports) {
      if (port.waveHeightM > maxWaveHeightM) maxWaveHeightM = port.waveHeightM;
      if (SEA_STATE_RANK[port.seaState] > SEA_STATE_RANK[worstSeaState]) {
        worstSeaState = port.seaState;
      }
    }

    return {
      feed: 'marine',
      status: import.meta.env.DEV ? 'fallback' : 'live',
      fetchedAt,
      source: 'Open-Meteo Marine',
      sourceUrl: LIFELINE_LINKS.OPEN_METEO_MARINE,
      warning: import.meta.env.DEV ? WORKER_OFFLINE_WARNING : null,
      data: {
        ports,
        maxWaveHeightM,
        worstSeaState,
        guidanceNote: MARINE_GUIDANCE_NOTE,
      },
    };
  } catch {
    return makeUnavailableMarine(WORKER_OFFLINE_WARNING);
  }
}

async function fetchGdacsCyclonesFallback(
  signal: AbortSignal,
): Promise<TelemetryEnvelope<CycloneItem[]>> {
  const nowMs = Date.now();
  const fetchedAt = new Date(nowMs).toISOString();
  const activeWindowMs = 7 * 24 * 60 * 60 * 1000;
  try {
    const raw = await fetchJsonWithTimeout(
      'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=TC&alertlevel=Green;Orange;Red&limit=20',
      signal,
    );
    const features = Array.isArray((raw as { features?: unknown })?.features)
      ? ((raw as { features: unknown[] }).features as Array<{
          geometry?: { type?: string; coordinates?: unknown };
          properties?: {
            eventid?: unknown;
            name?: unknown;
            eventname?: unknown;
            alertlevel?: unknown;
            fromdate?: unknown;
            todate?: unknown;
            datemodified?: unknown;
            severitydata?: { severity?: unknown; severityunit?: unknown; severitytext?: unknown };
            url?: { report?: unknown };
          };
        }>)
      : [];

    const items: CycloneItem[] = [];
    const seen = new Set<string>();
    for (const feat of features) {
      if (feat?.geometry?.type !== 'Point' || !Array.isArray(feat.geometry.coordinates)) {
        continue;
      }
      const [lng, lat] = feat.geometry.coordinates as [unknown, unknown];
      if (
        typeof lng !== 'number' ||
        typeof lat !== 'number' ||
        !Number.isFinite(lng) ||
        !Number.isFinite(lat)
      ) {
        continue;
      }
      const props = feat.properties ?? {};
      const dateStr =
        typeof props.todate === 'string'
          ? props.todate
          : typeof props.datemodified === 'string'
            ? props.datemodified
            : typeof props.fromdate === 'string'
              ? props.fromdate
              : null;
      const dateMs = dateStr ? Date.parse(dateStr) : Number.NaN;
      if (Number.isFinite(dateMs) && nowMs - dateMs > activeWindowMs) continue;

      const { distanceKm, bearingDeg, bearingCompass } =
        computeDistanceAndBearingFromCamiguin(lat, lng);
      const inPar = isInsidePar(lat, lng);
      if (!inPar && distanceKm > CYCLONE_MONITOR_RADIUS_KM) continue;

      const name =
        typeof props.eventname === 'string' && props.eventname.trim()
          ? props.eventname.trim()
          : typeof props.name === 'string' && props.name.trim()
            ? props.name.trim()
            : 'Unnamed Cyclone';
      const id = `gdacs-tc-${String(props.eventid ?? name).replace(/\s+/g, '-')}`;
      if (seen.has(id)) continue;
      seen.add(id);

      const rawSev = props.severitydata?.severity;
      const unit =
        typeof props.severitydata?.severityunit === 'string'
          ? props.severitydata.severityunit.toLowerCase()
          : '';
      const maxWindKmh =
        typeof rawSev === 'number' && Number.isFinite(rawSev) && rawSev > 0
          ? unit.includes('kt') || unit.includes('knot')
            ? Math.round(rawSev * 1.852)
            : unit.includes('m/s')
              ? Math.round(rawSev * 3.6)
              : Math.round(rawSev)
          : null;
      const category =
        maxWindKmh !== null
          ? maxWindKmh >= 185
            ? 'Super Typhoon'
            : maxWindKmh >= 118
              ? 'Typhoon'
              : maxWindKmh >= 89
                ? 'Severe Tropical Storm'
                : maxWindKmh >= 62
                  ? 'Tropical Storm'
                  : 'Tropical Depression'
          : 'Tropical Cyclone';
      const alertStr =
        typeof props.alertlevel === 'string' ? props.alertlevel.trim().toLowerCase() : '';
      const alertLevel: CycloneItem['alertLevel'] =
        alertStr === 'red' ? 'red' : alertStr === 'orange' ? 'orange' : 'green';
      const reportUrl =
        typeof props.url?.report === 'string' && /^https?:\/\//i.test(props.url.report)
          ? props.url.report
          : AGENCY_LINKS.PAGASA_TCB;

      items.push({
        id,
        name,
        category,
        alertLevel,
        maxWindKmh,
        lat,
        lng,
        distanceKm,
        bearingDeg,
        bearingCompass,
        inPar,
        proximity: classifyCycloneProximity(distanceKm, inPar),
        updatedAt: Number.isFinite(dateMs) ? new Date(dateMs).toISOString() : fetchedAt,
        source: 'GDACS · Verify DOST-PAGASA',
        url: reportUrl,
      });
    }

    items.sort((a, b) => a.distanceKm - b.distanceKm);
    return {
      feed: 'cyclones',
      status: import.meta.env.DEV ? 'fallback' : 'live',
      fetchedAt,
      source: 'GDACS · Verify DOST-PAGASA',
      sourceUrl: AGENCY_LINKS.PAGASA_TCB,
      warning: null,
      data: items,
    };
  } catch {
    return makeUnavailableCyclones(
      import.meta.env.DEV
        ? WORKER_OFFLINE_WARNING
        : 'Tropical cyclone feed unreachable. Verify bulletins directly on DOST-PAGASA.',
    );
  }
}

export function useTelemetryFeeds(): { refreshAll: () => void } {
  const { setTelemetry } = useTwinStore();
  const mountedRef = useRef(true);
  const controllersRef = useRef<Partial<Record<TelemetryFeedName, AbortController>>>({});
  const seqRef = useRef<Record<TelemetryFeedName, number>>({
    quakes: 0,
    weather: 0,
    thermal: 0,
    volcano: 0,
    marine: 0,
    cyclones: 0,
  });

  const startFeedRequest = useCallback((feed: TelemetryFeedName) => {
    controllersRef.current[feed]?.abort();
    const controller = new AbortController();
    controllersRef.current[feed] = controller;
    const seq = seqRef.current[feed] + 1;
    seqRef.current[feed] = seq;
    return { seq, signal: controller.signal };
  }, []);

  const isCurrentRequest = useCallback(
    (feed: TelemetryFeedName, seq: number, signal: AbortSignal) =>
      mountedRef.current && !signal.aborted && seqRef.current[feed] === seq,
    [],
  );

  const runQuakes = useCallback(async () => {
    const { seq, signal } = startFeedRequest('quakes');
    try {
      const envelope = await fetchProxyEnvelope<QuakeItem[]>('quakes', signal);
      if (isCurrentRequest('quakes', seq, signal)) {
        setTelemetry({ quakes: envelope });
      }
    } catch {
      if (!isCurrentRequest('quakes', seq, signal)) return;
      const envelope = await fetchUsgsQuakesFallback(signal);
      if (!isCurrentRequest('quakes', seq, signal)) return;
      setTelemetry((prev) => {
        if (
          envelope.status === 'unavailable' &&
          prev.quakes &&
          prev.quakes.status !== 'unavailable'
        ) {
          return {
            ...prev,
            quakes: {
              ...prev.quakes,
              status: 'stale',
              warning: envelope.warning,
            },
          };
        }
        return { ...prev, quakes: envelope };
      });
    }
  }, [isCurrentRequest, setTelemetry, startFeedRequest]);

  const runWeather = useCallback(async () => {
    const { seq, signal } = startFeedRequest('weather');
    try {
      const envelope = await fetchProxyEnvelope<WeatherGridData>('weather', signal);
      if (isCurrentRequest('weather', seq, signal)) {
        setTelemetry({ weather: envelope });
      }
    } catch {
      if (!isCurrentRequest('weather', seq, signal)) return;
      const envelope = await fetchOpenMeteoFallback(signal);
      if (!isCurrentRequest('weather', seq, signal)) return;
      setTelemetry((prev) => {
        if (
          envelope.status === 'unavailable' &&
          prev.weather &&
          prev.weather.status !== 'unavailable'
        ) {
          return {
            ...prev,
            weather: {
              ...prev.weather,
              status: 'stale',
              warning: envelope.warning,
            },
          };
        }
        return { ...prev, weather: envelope };
      });
    }
  }, [isCurrentRequest, setTelemetry, startFeedRequest]);

  const runThermal = useCallback(async () => {
    const { seq, signal } = startFeedRequest('thermal');
    try {
      const envelope = await fetchProxyEnvelope<ThermalHotspot[]>('thermal', signal);
      if (isCurrentRequest('thermal', seq, signal)) {
        setTelemetry({ thermal: envelope });
      }
    } catch {
      if (!isCurrentRequest('thermal', seq, signal)) return;
      const warning = import.meta.env.DEV
        ? WORKER_OFFLINE_WARNING
        : 'Thermal hotspot telemetry proxy unreachable.';
      setTelemetry({ thermal: makeUnavailableThermal(warning) });
    }
  }, [isCurrentRequest, setTelemetry, startFeedRequest]);

  const runVolcano = useCallback(async () => {
    const { seq, signal } = startFeedRequest('volcano');
    try {
      const envelope = await fetchProxyEnvelope<VolcanoStatus>('volcano', signal);
      if (isCurrentRequest('volcano', seq, signal)) {
        setTelemetry({ volcano: envelope });
      }
    } catch {
      if (!isCurrentRequest('volcano', seq, signal)) return;
      const warning = import.meta.env.DEV
        ? WORKER_OFFLINE_WARNING
        : 'Volcano status telemetry proxy unreachable. Verify directly on PHIVOLCS.';
      setTelemetry({ volcano: makeUnavailableVolcano(warning) });
    }
  }, [isCurrentRequest, setTelemetry, startFeedRequest]);

  const runMarine = useCallback(async () => {
    const { seq, signal } = startFeedRequest('marine');
    try {
      const envelope = await fetchProxyEnvelope<MarineSeaStateData>('marine', signal);
      if (isCurrentRequest('marine', seq, signal)) {
        setTelemetry({ marine: envelope });
      }
    } catch {
      if (!isCurrentRequest('marine', seq, signal)) return;
      const envelope = await fetchOpenMeteoMarineFallback(signal);
      if (!isCurrentRequest('marine', seq, signal)) return;
      setTelemetry((prev) => {
        if (
          envelope.status === 'unavailable' &&
          prev.marine &&
          prev.marine.status !== 'unavailable'
        ) {
          return {
            ...prev,
            marine: {
              ...prev.marine,
              status: 'stale',
              warning: envelope.warning,
            },
          };
        }
        return { ...prev, marine: envelope };
      });
    }
  }, [isCurrentRequest, setTelemetry, startFeedRequest]);

  const runCyclones = useCallback(async () => {
    const { seq, signal } = startFeedRequest('cyclones');
    try {
      const envelope = await fetchProxyEnvelope<CycloneItem[]>('cyclones', signal);
      if (isCurrentRequest('cyclones', seq, signal)) {
        setTelemetry({ cyclones: envelope });
      }
    } catch {
      if (!isCurrentRequest('cyclones', seq, signal)) return;
      const envelope = await fetchGdacsCyclonesFallback(signal);
      if (!isCurrentRequest('cyclones', seq, signal)) return;
      setTelemetry({ cyclones: envelope });
    }
  }, [isCurrentRequest, setTelemetry, startFeedRequest]);

  const refreshAll = useCallback(() => {
    void runQuakes();
    void runWeather();
    void runThermal();
    void runVolcano();
    void runMarine();
    void runCyclones();
  }, [runCyclones, runMarine, runQuakes, runThermal, runVolcano, runWeather]);

  useEffect(() => {
    mountedRef.current = true;
    refreshAll();

    const quakeTimer = window.setInterval(() => {
      void runQuakes();
    }, QUAKE_POLL_MS);
    const weatherTimer = window.setInterval(() => {
      void runWeather();
    }, WEATHER_POLL_MS);
    const thermalTimer = window.setInterval(() => {
      void runThermal();
    }, THERMAL_POLL_MS);
    const volcanoTimer = window.setInterval(() => {
      void runVolcano();
    }, VOLCANO_POLL_MS);
    const marineTimer = window.setInterval(() => {
      void runMarine();
    }, MARINE_POLL_MS);
    const cyclonesTimer = window.setInterval(() => {
      void runCyclones();
    }, CYCLONES_POLL_MS);

    refreshListeners.add(refreshAll);

    return () => {
      mountedRef.current = false;
      window.clearInterval(quakeTimer);
      window.clearInterval(weatherTimer);
      window.clearInterval(thermalTimer);
      window.clearInterval(volcanoTimer);
      window.clearInterval(marineTimer);
      window.clearInterval(cyclonesTimer);
      refreshListeners.delete(refreshAll);
      for (const feed of [
        'quakes',
        'weather',
        'thermal',
        'volcano',
        'marine',
        'cyclones',
      ] as const) {
        controllersRef.current[feed]?.abort();
        delete controllersRef.current[feed];
      }
    };
  }, [refreshAll, runCyclones, runMarine, runQuakes, runThermal, runVolcano, runWeather]);

  return { refreshAll };
}
