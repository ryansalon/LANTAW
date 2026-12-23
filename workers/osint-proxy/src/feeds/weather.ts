import {
  buildRainMonitorFromOpenMeteo,
  type OpenMeteoHourlyGridItem,
  type TelemetryEnvelope,
  type WeatherGridData,
  type WeatherGridPoint,
} from '@lantaw/core';

const OPEN_METEO_SOURCE_URL = 'https://open-meteo.com/';
const OPEN_METEO_API_URL = 'https://api.open-meteo.com/v1/forecast';
const FETCH_TIMEOUT_MS = 8_000;

const GRID_MIN_LAT = 9.09;
const GRID_MAX_LAT = 9.26;
const GRID_MIN_LNG = 124.62;
const GRID_MAX_LNG = 124.8;
const GRID_SIZE = 5;

function finiteNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : Number.NaN;
}

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

function buildGridCoords(): Array<{ lat: number; lng: number }> {
  const coords: Array<{ lat: number; lng: number }> = [];
  for (let i = 0; i < GRID_SIZE; i += 1) {
    const lat =
      GRID_MIN_LAT + ((GRID_MAX_LAT - GRID_MIN_LAT) * i) / (GRID_SIZE - 1);
    for (let j = 0; j < GRID_SIZE; j += 1) {
      const lng =
        GRID_MIN_LNG + ((GRID_MAX_LNG - GRID_MIN_LNG) * j) / (GRID_SIZE - 1);
      coords.push({
        lat: Number(lat.toFixed(4)),
        lng: Number(lng.toFixed(4)),
      });
    }
  }
  return coords;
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
  const mean = (Math.atan2(sinSum, cosSum) * 180) / Math.PI;
  return Math.round((mean + 360) % 360);
}

function describeCondition(maxRainMmH: number, maxWindKmh: number): string {
  let rainLabel: string | null = null;
  if (maxRainMmH >= 15) {
    rainLabel = 'Heavy rain';
  } else if (maxRainMmH >= 5) {
    rainLabel = 'Moderate rain';
  } else if (maxRainMmH >= 0.5) {
    rainLabel = 'Light rain';
  } else if (maxRainMmH >= 0.1) {
    rainLabel = 'Passing drizzle';
  }

  let windLabel: string | null = null;
  if (maxWindKmh >= 50) {
    windLabel = 'strong winds';
  } else if (maxWindKmh >= 30) {
    windLabel = 'breezy winds';
  }

  if (rainLabel && windLabel) {
    return `${rainLabel} with ${windLabel}`;
  }
  if (rainLabel) {
    return rainLabel;
  }
  if (windLabel) {
    return windLabel.charAt(0).toUpperCase() + windLabel.slice(1);
  }
  return 'Calm & mostly dry';
}

function summarizeWeather(points: WeatherGridPoint[]): WeatherGridData['islandSummary'] {
  const count = points.length;
  const maxRain = Math.max(...points.map((p) => p.rainMmH));
  const maxWind = Math.max(...points.map((p) => p.windSpeedKmh));
  const meanTemp = points.reduce((sum, p) => sum + p.temperatureC, 0) / count;
  const meanPressure = points.reduce((sum, p) => sum + p.pressureHpa, 0) / count;
  const meanWindDir = circularMeanDeg(points.map((p) => p.windDirDeg));

  return {
    rainMmH: roundOne(maxRain),
    windSpeedKmh: roundOne(maxWind),
    windDirDeg: meanWindDir,
    temperatureC: roundOne(meanTemp),
    pressureHpa: roundOne(meanPressure),
    condition: describeCondition(maxRain, maxWind),
  };
}

function emptyWeatherData(condition: string): WeatherGridData {
  return {
    islandSummary: {
      rainMmH: 0,
      windSpeedKmh: 0,
      windDirDeg: 0,
      temperatureC: 0,
      pressureHpa: 0,
      condition,
    },
    points: [],
  };
}

async function fetchWithTimeout(
  fetcher: typeof fetch,
  url: string,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetcher(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchWeather(
  fetcher: typeof fetch,
  nowMs: number = Date.now(),
): Promise<TelemetryEnvelope<WeatherGridData>> {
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
    const res = await fetchWithTimeout(
      fetcher,
      `${OPEN_METEO_API_URL}?${params.toString()}`,
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const raw: unknown = await res.json();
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

      const current = item?.current;
      if (!current) continue;

      const fallbackCoord = coords[i];
      const lat = Number.isFinite(finiteNumber(item?.latitude))
        ? finiteNumber(item?.latitude)
        : fallbackCoord?.lat;
      const lng = Number.isFinite(finiteNumber(item?.longitude))
        ? finiteNumber(item?.longitude)
        : fallbackCoord?.lng;
      const temperatureC = finiteNumber(current.temperature_2m);
      const rainMmH = finiteNumber(current.precipitation);
      const windSpeedKmh = finiteNumber(current.wind_speed_10m);
      const windDirDeg = finiteNumber(current.wind_direction_10m);
      const pressureHpa = finiteNumber(current.pressure_msl);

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
      throw new Error('Open-Meteo returned no valid grid points');
    }

    const rainMonitor = buildRainMonitorFromOpenMeteo(hourlyGridItems, nowMs);

    return {
      feed: 'weather',
      status: 'live',
      fetchedAt,
      source: 'Open-Meteo',
      sourceUrl: OPEN_METEO_SOURCE_URL,
      warning: null,
      data: {
        islandSummary: summarizeWeather(points),
        points,
        rainMonitor,
      },
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'fetch failed';
    return {
      feed: 'weather',
      status: 'unavailable',
      fetchedAt,
      source: 'Open-Meteo',
      sourceUrl: OPEN_METEO_SOURCE_URL,
      warning: `Open-Meteo weather grid unavailable (${reason}).`,
      data: emptyWeatherData('Weather data unavailable'),
    };
  }
}
