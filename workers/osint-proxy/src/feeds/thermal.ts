import {
  CAMIGUIN_BBOX,
  type TelemetryEnvelope,
  type ThermalHotspot,
} from '@lantaw/core';
import type { WorkerEnv } from '../env';

const NASA_FIRMS_SOURCE_URL = 'https://firms.modaps.eosdis.nasa.gov/';
const FETCH_TIMEOUT_MS = 8_000;

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function formatAcqDateTime(dateStr: string, timeStr: string): string {
  const digits = timeStr.replace(/\D/g, '').padStart(4, '0');
  const hh = digits.slice(0, 2);
  const mm = digits.slice(2, 4);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr) && digits.length >= 4) {
    return `${dateStr}T${hh}:${mm}:00Z`;
  }
  return `${dateStr} ${timeStr}`.trim();
}

export function parseFirmsCsv(csv: string): ThermalHotspot[] {
  const lines = csv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    throw new Error('empty FIRMS response');
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const latIdx = headers.indexOf('latitude');
  const lngIdx = headers.indexOf('longitude');
  if (latIdx === -1 || lngIdx === -1) {
    throw new Error('invalid FIRMS CSV header');
  }

  const brightIdx =
    headers.indexOf('bright_ti4') !== -1
      ? headers.indexOf('bright_ti4')
      : headers.indexOf('brightness');
  const confidenceIdx = headers.indexOf('confidence');
  const dateIdx = headers.indexOf('acq_date');
  const timeIdx = headers.indexOf('acq_time');
  const satIdx = headers.indexOf('satellite');
  const frpIdx = headers.indexOf('frp');

  const [minLng, minLat, maxLng, maxLat] = CAMIGUIN_BBOX;
  const hotspots: ThermalHotspot[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const lat = Number.parseFloat(cols[latIdx] ?? '');
    const lng = Number.parseFloat(cols[lngIdx] ?? '');
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (lng < minLng || lng > maxLng || lat < minLat || lat > maxLat) continue;

    const brightness =
      brightIdx !== -1 ? Number.parseFloat(cols[brightIdx] ?? '') : 0;
    const rawConfidence = confidenceIdx !== -1 ? (cols[confidenceIdx] ?? '') : '';
    const confidence: string | number = /^\d+$/.test(rawConfidence)
      ? Number.parseInt(rawConfidence, 10)
      : rawConfidence || 'n';
    const acqDate = dateIdx !== -1 ? (cols[dateIdx] ?? '') : '';
    const acqTime = timeIdx !== -1 ? (cols[timeIdx] ?? '') : '';
    const acqDateTime = formatAcqDateTime(acqDate, acqTime);
    const satellite = satIdx !== -1 ? (cols[satIdx] || 'VIIRS') : 'VIIRS';
    const frp = frpIdx !== -1 ? Number.parseFloat(cols[frpIdx] ?? '') : 0;

    hotspots.push({
      id: `firms-${satellite}-${acqDateTime}-${lat.toFixed(4)}-${lng.toFixed(4)}`,
      lat,
      lng,
      brightness: Number.isFinite(brightness) ? brightness : 0,
      confidence,
      acqDateTime,
      satellite,
      frp: Number.isFinite(frp) ? frp : 0,
    });
  }

  return hotspots;
}

async function fetchWithTimeout(
  fetcher: typeof fetch,
  url: string,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetcher(url, {
      headers: { Accept: 'text/csv' },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchThermal(
  env: WorkerEnv,
  fetcher: typeof fetch,
  nowMs: number = Date.now(),
): Promise<TelemetryEnvelope<ThermalHotspot[]>> {
  const fetchedAt = new Date(nowMs).toISOString();
  const apiKey = env.NASA_FIRMS_KEY?.trim();

  if (!apiKey) {
    return {
      feed: 'thermal',
      status: 'unavailable',
      fetchedAt,
      source: 'NASA FIRMS',
      sourceUrl: NASA_FIRMS_SOURCE_URL,
      warning:
        'NASA_FIRMS_KEY is not configured; live thermal hotspot detection is disabled in this environment.',
      data: [],
    };
  }

  const bbox = CAMIGUIN_BBOX.join(',');
  const url = `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${encodeURIComponent(apiKey)}/VIIRS_SNPP_NRT/${bbox}/1`;

  try {
    const res = await fetchWithTimeout(fetcher, url);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const csv = await res.text();
    const hotspots = parseFirmsCsv(csv);
    return {
      feed: 'thermal',
      status: 'live',
      fetchedAt,
      source: 'NASA FIRMS (VIIRS)',
      sourceUrl: NASA_FIRMS_SOURCE_URL,
      warning: null,
      data: hotspots,
    };
  } catch (err) {
    // Allow only known safe literals; map all other errors to a generic string so NASA_FIRMS_KEY can never leak.
    let reason = 'Upstream network request failed';
    if (err instanceof Error) {
      const sanitized = err.message
        .split(apiKey)
        .join('[REDACTED]')
        .split(encodeURIComponent(apiKey))
        .join('[REDACTED]');
      if (
        /^HTTP \d{3}$/.test(sanitized) ||
        sanitized === 'empty FIRMS response' ||
        sanitized === 'invalid FIRMS CSV header'
      ) {
        reason = sanitized;
      }
    }
    return {
      feed: 'thermal',
      status: 'unavailable',
      fetchedAt,
      source: 'NASA FIRMS',
      sourceUrl: NASA_FIRMS_SOURCE_URL,
      warning: `NASA FIRMS thermal feed unavailable (${reason}).`,
      data: [],
    };
  }
}
