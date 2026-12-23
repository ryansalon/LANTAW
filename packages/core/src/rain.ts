import type {
  MunicipalityRainStatus,
  RainAccumulationTotals,
  RainAccumulationWatchLevel,
  RainAdvisoryLevel,
  RainHourlyPoint,
  RainMonitorSummary,
  WeatherGridPoint,
} from './types';

export interface RainStationRef {
  id: MunicipalityRainStatus['id'];
  name: string;
  municipality: string;
  basinHint: string;
  lat: number;
  lng: number;
}

/**
 * Seven rain monitoring reference points across Camiguin Island: the five
 * municipalities plus Mantigue Island (Mahinog) and White Island (Mambajao).
 * Mahinog anchors near the Hubangon River basin (site of the Nov 2001 flash flood).
 */
export const CAMIGUIN_RAIN_STATIONS: readonly RainStationRef[] = [
  {
    id: 'mahinog',
    name: 'Mahinog · Hubangon',
    municipality: 'Mahinog',
    basinHint: 'Hubangon River & east slopes',
    lat: 9.1676,
    lng: 124.767,
  },
  {
    id: 'mambajao',
    name: 'Mambajao',
    municipality: 'Mambajao',
    basinHint: 'North coast & Hibok-Hibok flank',
    lat: 9.2504,
    lng: 124.7219,
  },
  {
    id: 'catarman',
    name: 'Catarman',
    municipality: 'Catarman',
    basinHint: 'West slopes & Old Vulcan coast',
    lat: 9.131,
    lng: 124.644,
  },
  {
    id: 'sagay',
    name: 'Sagay',
    municipality: 'Sagay',
    basinHint: 'South upland catchments',
    lat: 9.106,
    lng: 124.716,
  },
  {
    id: 'guinsiliban',
    name: 'Guinsiliban',
    municipality: 'Guinsiliban',
    basinHint: 'Southeast coast & port basin',
    lat: 9.099,
    lng: 124.773,
  },
  {
    id: 'mantigue',
    name: 'Mantigue Island',
    municipality: 'Mahinog',
    basinHint: 'Offshore islet · San Roque boat crossing',
    lat: 9.1717,
    lng: 124.8253,
  },
  {
    id: 'white_island',
    name: 'White Island',
    municipality: 'Mambajao',
    basinHint: 'Exposed offshore sandbar · Yumbing / Agoho',
    lat: 9.2578,
    lng: 124.6558,
  },
] as const;

export const PAGASA_RAIN_THRESHOLDS = {
  LIGHT_MIN_MMH: 0.5,
  YELLOW_MIN_MMH: 7.5,
  ORANGE_MIN_MMH: 15,
  RED_MIN_MMH: 30,
  ACCUM_WATCH_3H_MM: 25,
  ACCUM_WATCH_6H_MM: 40,
  ACCUM_WATCH_24H_MM: 60,
  ACCUM_HIGH_3H_MM: 50,
  ACCUM_HIGH_6H_MM: 80,
  ACCUM_HIGH_24H_MM: 120,
} as const;

const ADVISORY_RANK: Record<RainAdvisoryLevel, number> = {
  dry: 0,
  light: 1,
  yellow: 2,
  orange: 3,
  red: 4,
};

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

function safeNonNeg(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : 0;
}

/**
 * Classifies hourly precipitation rate (mm/h) using DOST-PAGASA Heavy Rainfall
 * Warning System intensity thresholds:
 * - Yellow: 7.5 – <15 mm/h
 * - Orange: 15 – <30 mm/h
 * - Red: >=30 mm/h
 */
export function classifyPagasaRainRate(rainMmH: number): RainAdvisoryLevel {
  const rate = safeNonNeg(rainMmH);
  if (rate >= PAGASA_RAIN_THRESHOLDS.RED_MIN_MMH) return 'red';
  if (rate >= PAGASA_RAIN_THRESHOLDS.ORANGE_MIN_MMH) return 'orange';
  if (rate >= PAGASA_RAIN_THRESHOLDS.YELLOW_MIN_MMH) return 'yellow';
  if (rate >= PAGASA_RAIN_THRESHOLDS.LIGHT_MIN_MMH) return 'light';
  return 'dry';
}

/**
 * Evaluates multi-hour accumulated rainfall for flash-flood & landslide saturation
 * risk along Camiguin's steep volcanic catchments.
 */
export function classifyRainAccumulation(
  totals: Pick<RainAccumulationTotals, 'past3hMm' | 'past6hMm' | 'past24hMm'>,
): RainAccumulationWatchLevel {
  const p3 = safeNonNeg(totals.past3hMm);
  const p6 = safeNonNeg(totals.past6hMm);
  const p24 = safeNonNeg(totals.past24hMm);

  if (
    p3 >= PAGASA_RAIN_THRESHOLDS.ACCUM_HIGH_3H_MM ||
    p6 >= PAGASA_RAIN_THRESHOLDS.ACCUM_HIGH_6H_MM ||
    p24 >= PAGASA_RAIN_THRESHOLDS.ACCUM_HIGH_24H_MM
  ) {
    return 'high';
  }
  if (
    p3 >= PAGASA_RAIN_THRESHOLDS.ACCUM_WATCH_3H_MM ||
    p6 >= PAGASA_RAIN_THRESHOLDS.ACCUM_WATCH_6H_MM ||
    p24 >= PAGASA_RAIN_THRESHOLDS.ACCUM_WATCH_24H_MM
  ) {
    return 'watch';
  }
  return 'normal';
}

/**
 * Ensures sustained heavy accumulation (high watch) raises an overall island
 * advisory to at least Yellow even if the instantaneous rate has paused.
 */
export function resolveRainAdvisoryLevel(
  rateLevel: RainAdvisoryLevel,
  accumulationWatch: RainAccumulationWatchLevel,
): RainAdvisoryLevel {
  if (
    accumulationWatch === 'high' &&
    ADVISORY_RANK[rateLevel] < ADVISORY_RANK.yellow
  ) {
    return 'yellow';
  }
  return rateLevel;
}

export interface OpenMeteoHourlyGridItem {
  lat: number;
  lng: number;
  currentRainMmH: number;
  hourlyTimes: string[];
  hourlyPrecipitation: number[];
  hourlyProbability?: (number | null)[];
}

function findNearestIndex(
  lat: number,
  lng: number,
  coords: readonly { lat: number; lng: number }[],
): number {
  let bestIdx = 0;
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (let i = 0; i < coords.length; i += 1) {
    const dLat = coords[i].lat - lat;
    const dLng = coords[i].lng - lng;
    const distSq = dLat * dLat + dLng * dLng;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function parseManilaTimestampMs(isoLike: string): number {
  if (!isoLike) return Number.NaN;
  const trimmed = isoLike.trim();
  // Open-Meteo with timezone=Asia/Manila returns local strings like "2026-12-23T13:00"
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    return Date.parse(trimmed);
  }
  return Date.parse(`${trimmed}+08:00`);
}

function sumWindow(values: readonly number[], startInclusive: number, endExclusive: number): number {
  const from = Math.max(0, startInclusive);
  const to = Math.min(values.length, endExclusive);
  let total = 0;
  for (let i = from; i < to; i += 1) {
    total += safeNonNeg(values[i]);
  }
  return roundOne(total);
}

/**
 * Aggregates Open-Meteo 5×5 Camiguin grid hourly data (past 24h + forecast 24h)
 * into a compact RainMonitorSummary suitable for worker JSON responses and
 * direct browser fallbacks.
 */
export function buildRainMonitorFromOpenMeteo(
  items: readonly OpenMeteoHourlyGridItem[],
  nowMs: number = Date.now(),
): RainMonitorSummary {
  if (items.length === 0) {
    return {
      advisoryLevel: 'dry',
      rateLevel: 'dry',
      accumulationWatch: 'normal',
      currentMaxMmH: 0,
      totals: {
        past1hMm: 0,
        past3hMm: 0,
        past6hMm: 0,
        past24hMm: 0,
        next24hMm: 0,
      },
      peakForecastMmH: 0,
      peakForecastTime: null,
      hourly: [],
      municipalities: CAMIGUIN_RAIN_STATIONS.map((station) => ({
        ...station,
        currentMmH: 0,
        past3hMm: 0,
        past24hMm: 0,
        next24hMm: 0,
        advisoryLevel: 'dry',
      })),
    };
  }

  const currentMaxMmH = roundOne(
    Math.max(...items.map((item) => safeNonNeg(item.currentRainMmH))),
  );

  // Pick the richest hourly time axis available across grid points.
  const refTimes = items.reduce<string[]>(
    (best, item) =>
      item.hourlyTimes.length > best.length ? item.hourlyTimes : best,
    [],
  );

  // Locate the boundary index between past/current hours (<= nowMs) and future forecast hours (> nowMs).
  let pastEndExclusive = 0;
  for (let i = 0; i < refTimes.length; i += 1) {
    const ts = parseManilaTimestampMs(refTimes[i]);
    if (Number.isFinite(ts) && ts <= nowMs) {
      pastEndExclusive = i + 1;
    }
  }
  // If timestamps could not be parsed cleanly, split evenly (24h past / 24h forecast).
  if (pastEndExclusive === 0 && refTimes.length > 0) {
    pastEndExclusive = Math.min(24, Math.floor(refTimes.length / 2));
  }

  const hourly: RainHourlyPoint[] = [];
  let peakForecastMmH = 0;
  let peakForecastTime: string | null = null;

  for (let h = 0; h < refTimes.length; h += 1) {
    let maxMm = 0;
    let maxProb: number | null = null;
    for (const item of items) {
      const mm = safeNonNeg(item.hourlyPrecipitation[h]);
      if (mm > maxMm) maxMm = mm;
      const prob = item.hourlyProbability?.[h];
      if (typeof prob === 'number' && Number.isFinite(prob)) {
        const clamped = Math.max(0, Math.min(100, Math.round(prob)));
        if (maxProb === null || clamped > maxProb) {
          maxProb = clamped;
        }
      }
    }

    const roundedMm = roundOne(maxMm);
    const isForecast = h >= pastEndExclusive;
    if (isForecast && roundedMm > peakForecastMmH) {
      peakForecastMmH = roundedMm;
      peakForecastTime = refTimes[h];
    }

    hourly.push({
      time: refTimes[h],
      rainMmH: roundedMm,
      probPct: maxProb,
      isForecast,
    });
  }

  // Island-worst-point rolling totals (taking the maximum accumulated total across all grid cells
  // so localized convective downpours over Hubangon or Hibok-Hibok slopes aren't diluted).
  let past1hMm = currentMaxMmH;
  let past3hMm = 0;
  let past6hMm = 0;
  let past24hMm = 0;
  let next24hMm = 0;

  for (const item of items) {
    const series = item.hourlyPrecipitation;
    if (series.length === 0) continue;
    past1hMm = Math.max(
      past1hMm,
      sumWindow(series, pastEndExclusive - 1, pastEndExclusive),
    );
    past3hMm = Math.max(
      past3hMm,
      sumWindow(series, pastEndExclusive - 3, pastEndExclusive),
    );
    past6hMm = Math.max(
      past6hMm,
      sumWindow(series, pastEndExclusive - 6, pastEndExclusive),
    );
    past24hMm = Math.max(
      past24hMm,
      sumWindow(series, pastEndExclusive - 24, pastEndExclusive),
    );
    next24hMm = Math.max(
      next24hMm,
      sumWindow(series, pastEndExclusive, pastEndExclusive + 24),
    );
  }

  const totals: RainAccumulationTotals = {
    past1hMm: roundOne(past1hMm),
    past3hMm: roundOne(past3hMm),
    past6hMm: roundOne(past6hMm),
    past24hMm: roundOne(past24hMm),
    next24hMm: roundOne(next24hMm),
  };

  const municipalities: MunicipalityRainStatus[] = CAMIGUIN_RAIN_STATIONS.map(
    (station) => {
      const idx = findNearestIndex(station.lat, station.lng, items);
      const cell = items[idx];
      const currentMmH = roundOne(safeNonNeg(cell.currentRainMmH));
      const p3 = sumWindow(
        cell.hourlyPrecipitation,
        pastEndExclusive - 3,
        pastEndExclusive,
      );
      const p6 = sumWindow(
        cell.hourlyPrecipitation,
        pastEndExclusive - 6,
        pastEndExclusive,
      );
      const p24 = sumWindow(
        cell.hourlyPrecipitation,
        pastEndExclusive - 24,
        pastEndExclusive,
      );
      const n24 = sumWindow(
        cell.hourlyPrecipitation,
        pastEndExclusive,
        pastEndExclusive + 24,
      );
      const cellRateLevel = classifyPagasaRainRate(currentMmH);
      const cellWatch = classifyRainAccumulation({
        past3hMm: p3,
        past6hMm: p6,
        past24hMm: p24,
      });

      return {
        ...station,
        currentMmH,
        past3hMm: p3,
        past24hMm: p24,
        next24hMm: n24,
        advisoryLevel: resolveRainAdvisoryLevel(cellRateLevel, cellWatch),
      };
    },
  );

  const rateLevel = classifyPagasaRainRate(currentMaxMmH);
  const accumulationWatch = classifyRainAccumulation(totals);
  const advisoryLevel = resolveRainAdvisoryLevel(rateLevel, accumulationWatch);

  return {
    advisoryLevel,
    rateLevel,
    accumulationWatch,
    currentMaxMmH,
    totals,
    peakForecastMmH,
    peakForecastTime,
    hourly,
    municipalities,
  };
}

/**
 * Fallback helper when only instantaneous WeatherGridPoints exist (no hourly series).
 */
export function buildRainMonitorFromCurrentPoints(
  points: readonly WeatherGridPoint[],
): RainMonitorSummary {
  const items: OpenMeteoHourlyGridItem[] = points.map((p) => ({
    lat: p.lat,
    lng: p.lng,
    currentRainMmH: p.rainMmH,
    hourlyTimes: [],
    hourlyPrecipitation: [],
  }));
  return buildRainMonitorFromOpenMeteo(items);
}

/**
 * Clearly tagged simulation summary for previewing PAGASA Yellow, Orange, or Red
 * rainfall advisories on dry days. Always sets `isSimulated: true`.
 */
export function buildSimulatedRainMonitor(
  level: 'yellow' | 'orange' | 'red',
  nowMs: number = Date.now(),
): RainMonitorSummary {
  const scale = level === 'red' ? 36.4 : level === 'orange' ? 21.8 : 10.6;
  const basePast = [
    0.0, 0.2, 0.4, 0.8, 1.2, 1.6, 2.0, 2.5, 3.1, 3.8, 4.4, 5.2,
    6.0, 6.8, 7.5, 8.2, 9.0, 10.4, 12.2, 14.8, 18.0, 22.5, 29.0, 36.4,
  ];
  const baseFuture = [
    32.0, 27.5, 22.0, 17.5, 14.0, 11.2, 9.0, 7.2, 5.8, 4.5, 3.4, 2.6,
    2.0, 1.6, 1.2, 0.9, 0.6, 0.4, 0.2, 0.0, 0.0, 0.0, 0.0, 0.0,
  ];
  const mult = scale / 36.4;

  const hourFloorMs = Math.floor(nowMs / 3_600_000) * 3_600_000;
  const hourly: RainHourlyPoint[] = [];

  for (let i = 0; i < 24; i += 1) {
    const tMs = hourFloorMs - (23 - i) * 3_600_000;
    const rainMmH = roundOne(basePast[i] * mult);
    hourly.push({
      time: new Date(tMs).toISOString(),
      rainMmH,
      probPct: Math.min(100, Math.round(45 + i * 2.3)),
      isForecast: false,
    });
  }

  let peakForecastMmH = 0;
  let peakForecastTime: string | null = null;
  for (let i = 0; i < 24; i += 1) {
    const tMs = hourFloorMs + (i + 1) * 3_600_000;
    const rainMmH = roundOne(baseFuture[i] * mult);
    const time = new Date(tMs).toISOString();
    if (rainMmH > peakForecastMmH) {
      peakForecastMmH = rainMmH;
      peakForecastTime = time;
    }
    hourly.push({
      time,
      rainMmH,
      probPct: Math.max(15, Math.round(95 - i * 3.2)),
      isForecast: true,
    });
  }

  const pastSeries = hourly.slice(0, 24).map((h) => h.rainMmH);
  const futureSeries = hourly.slice(24).map((h) => h.rainMmH);
  const totals: RainAccumulationTotals = {
    past1hMm: roundOne(pastSeries[23]),
    past3hMm: sumWindow(pastSeries, 21, 24),
    past6hMm: sumWindow(pastSeries, 18, 24),
    past24hMm: sumWindow(pastSeries, 0, 24),
    next24hMm: sumWindow(futureSeries, 0, 24),
  };

  const stationFactors: Record<MunicipalityRainStatus['id'], number> = {
    mahinog: 1.0,
    mantigue: 0.9,
    mambajao: 0.84,
    white_island: 0.78,
    sagay: 0.72,
    guinsiliban: 0.68,
    catarman: 0.56,
  };

  const municipalities: MunicipalityRainStatus[] = CAMIGUIN_RAIN_STATIONS.map(
    (station) => {
      const f = stationFactors[station.id];
      const currentMmH = roundOne(scale * f);
      const past3hMm = roundOne(totals.past3hMm * f);
      const past24hMm = roundOne(totals.past24hMm * f);
      const next24hMm = roundOne(totals.next24hMm * f);
      const rLevel = classifyPagasaRainRate(currentMmH);
      const wLevel = classifyRainAccumulation({
        past3hMm,
        past6hMm: roundOne(totals.past6hMm * f),
        past24hMm,
      });
      return {
        ...station,
        currentMmH,
        past3hMm,
        past24hMm,
        next24hMm,
        advisoryLevel: resolveRainAdvisoryLevel(rLevel, wLevel),
      };
    },
  );

  const rateLevel = classifyPagasaRainRate(scale);
  const accumulationWatch = classifyRainAccumulation(totals);

  return {
    advisoryLevel: resolveRainAdvisoryLevel(rateLevel, accumulationWatch),
    rateLevel,
    accumulationWatch,
    currentMaxMmH: roundOne(scale),
    totals,
    peakForecastMmH,
    peakForecastTime,
    hourly,
    municipalities,
    isSimulated: true,
  };
}
