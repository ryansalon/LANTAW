import {
  CAMIGUIN_PORTS,
  LIFELINE_LINKS,
  type MarinePortStatus,
  type MarineSeaStateData,
  type MarineSeaStateLevel,
  type TelemetryEnvelope,
} from '@lantaw/core';

const OPEN_METEO_MARINE_API_URL = 'https://marine-api.open-meteo.com/v1/marine';
const FETCH_TIMEOUT_MS = 8_000;
const SEA_STATE_GUIDANCE_NOTE =
  'Model wave guidance only — not an official ferry cancellation status. Verify advisories directly with PCG Northern Mindanao.';

const SEA_STATE_RANK: Record<MarineSeaStateLevel, number> = {
  calm: 0,
  moderate: 1,
  rough: 2,
  very_rough: 3,
};

function finiteNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : Number.NaN;
}

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

export function classifySeaState(waveHeightM: number): MarineSeaStateLevel {
  if (waveHeightM < 0.8) return 'calm';
  if (waveHeightM < 1.5) return 'moderate';
  if (waveHeightM < 2.5) return 'rough';
  return 'very_rough';
}

function emptyMarineData(): MarineSeaStateData {
  return {
    ports: [],
    maxWaveHeightM: 0,
    worstSeaState: 'calm',
    guidanceNote: SEA_STATE_GUIDANCE_NOTE,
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

export async function fetchMarine(
  fetcher: typeof fetch,
  nowMs: number = Date.now(),
): Promise<TelemetryEnvelope<MarineSeaStateData>> {
  const fetchedAt = new Date(nowMs).toISOString();
  const params = new URLSearchParams({
    latitude: CAMIGUIN_PORTS.map((port) => port.lat).join(','),
    longitude: CAMIGUIN_PORTS.map((port) => port.lng).join(','),
    current: 'wave_height,swell_wave_height,wave_direction,wave_period',
    timezone: 'Asia/Manila',
  });

  try {
    const res = await fetchWithTimeout(
      fetcher,
      `${OPEN_METEO_MARINE_API_URL}?${params.toString()}`,
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const raw: unknown = await res.json();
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
      const current = item?.current;
      if (!current) continue;

      const waveHeightM = finiteNumber(current.wave_height);
      const swellWaveHeightM = finiteNumber(current.swell_wave_height);
      const waveDirectionDeg = finiteNumber(current.wave_direction);
      const wavePeriodS = finiteNumber(current.wave_period);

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

      const roundedWave = roundOne(waveHeightM);
      ports.push({
        id: spec.id,
        name: spec.name,
        municipality: spec.municipality,
        lat: spec.lat,
        lng: spec.lng,
        waveHeightM: roundedWave,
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
      if (port.waveHeightM > maxWaveHeightM) {
        maxWaveHeightM = port.waveHeightM;
      }
      if (SEA_STATE_RANK[port.seaState] > SEA_STATE_RANK[worstSeaState]) {
        worstSeaState = port.seaState;
      }
    }

    return {
      feed: 'marine',
      status: 'live',
      fetchedAt,
      source: 'Open-Meteo Marine',
      sourceUrl: LIFELINE_LINKS.OPEN_METEO_MARINE,
      warning: null,
      data: {
        ports,
        maxWaveHeightM,
        worstSeaState,
        guidanceNote: SEA_STATE_GUIDANCE_NOTE,
      },
    };
  } catch (err) {
    const rawReason = err instanceof Error ? err.message : '';
    const reason =
      /^HTTP \d{3}$/.test(rawReason) || rawReason === 'empty marine response'
        ? rawReason
        : 'Upstream network request failed';
    return {
      feed: 'marine',
      status: 'unavailable',
      fetchedAt,
      source: 'Open-Meteo Marine',
      sourceUrl: LIFELINE_LINKS.OPEN_METEO_MARINE,
      warning: `Open-Meteo Marine sea-state feed unavailable (${reason}). Verify ferry advisories directly with PCG Northern Mindanao.`,
      data: emptyMarineData(),
    };
  }
}
