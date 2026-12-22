import {
  CAMIGUIN_CENTER,
  SEISMIC_RADIUS_KM,
  type QuakeItem,
  type TelemetryEnvelope,
} from '@lantaw/core';

const PHIVOLCS_QUAKES_URL = 'https://earthquake.phivolcs.dost.gov.ph/';
const USGS_SOURCE_URL = 'https://earthquake.usgs.gov/';
const FETCH_TIMEOUT_MS = 8_000;
const DEDUP_TIME_MS = 120_000;
const DEDUP_DISTANCE_KM = 25;

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function buildUsgsUrl(): string {
  const params = new URLSearchParams({
    format: 'geojson',
    latitude: String(CAMIGUIN_CENTER.lat),
    longitude: String(CAMIGUIN_CENTER.lng),
    maxradiuskm: String(SEISMIC_RADIUS_KM),
    orderby: 'time',
    limit: '50',
  });
  return `https://earthquake.usgs.gov/fdsnws/event/1/query?${params.toString()}`;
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
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  return 6371 * c;
}

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&deg;/gi, '°')
    .replace(/&#(\d+);/g, (_match, code: string) =>
      String.fromCharCode(Number.parseInt(code, 10)),
    );
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function parseCoordinate(raw: string, negativeHemisphere: string): number {
  const cleaned = raw.replace(/[°,\s]+/g, ' ').trim();
  const match = cleaned.match(/(-?\d+(?:\.\d+)?)\s*([NSEW])?/i);
  if (!match) return Number.NaN;
  const value = Number.parseFloat(match[1]);
  if (!Number.isFinite(value)) return Number.NaN;
  const hemi = match[2]?.toUpperCase();
  return hemi === negativeHemisphere ? -Math.abs(value) : value;
}

function parseNumber(raw: string): number {
  const match = raw.match(/-?\d+(?:\.\d+)?/);
  return match ? Number.parseFloat(match[0]) : Number.NaN;
}

/** Parse PHIVOLCS Philippine Time (UTC+8) timestamps into UTC epoch milliseconds. */
function parsePhivolcsTimestampMs(raw: string): number {
  const text = raw.replace(/\s+/g, ' ').trim();

  // Example: "22 December 2026 - 03:00 PM" or "22 Dec 2026 - 15:00:12"
  const longMatch = text.match(
    /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\s*[-–]\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i,
  );
  if (longMatch) {
    const day = Number.parseInt(longMatch[1], 10);
    const month = MONTH_INDEX[longMatch[2].toLowerCase()];
    const year = Number.parseInt(longMatch[3], 10);
    let hour = Number.parseInt(longMatch[4], 10);
    const minute = Number.parseInt(longMatch[5], 10);
    const second = longMatch[6] ? Number.parseInt(longMatch[6], 10) : 0;
    const meridiem = longMatch[7]?.toUpperCase();

    if (month !== undefined) {
      if (meridiem === 'AM' && hour === 12) hour = 0;
      if (meridiem === 'PM' && hour < 12) hour += 12;
      // Convert UTC+8 (PHT) to UTC
      return Date.UTC(year, month, day, hour - 8, minute, second);
    }
  }

  // Example: "2026-12-22 15:00:00"
  const isoLocalMatch = text.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/,
  );
  if (isoLocalMatch) {
    const year = Number.parseInt(isoLocalMatch[1], 10);
    const month = Number.parseInt(isoLocalMatch[2], 10) - 1;
    const day = Number.parseInt(isoLocalMatch[3], 10);
    const hour = Number.parseInt(isoLocalMatch[4], 10);
    const minute = Number.parseInt(isoLocalMatch[5], 10);
    const second = isoLocalMatch[6] ? Number.parseInt(isoLocalMatch[6], 10) : 0;
    return Date.UTC(year, month, day, hour - 8, minute, second);
  }

  return Date.parse(text);
}

function resolvePhivolcsHref(cellHtml: string): string | undefined {
  const match = cellHtml.match(/href\s*=\s*["']([^"']+)["']/i);
  if (!match) return undefined;
  try {
    return new URL(decodeHtmlEntities(match[1]), PHIVOLCS_QUAKES_URL).toString();
  } catch {
    return undefined;
  }
}

export function parsePhivolcsQuakesHtml(html: string): {
  parsedRowCount: number;
  items: QuakeItem[];
} {
  const items: QuakeItem[] = [];
  let parsedRowCount = 0;

  const rowRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRegex.exec(html)) !== null) {
    const cellRegex = /<td\b[^>]*>([\s\S]*?)<\/td>/gi;
    const rawCells: string[] = [];
    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRegex.exec(rowMatch[1])) !== null) {
      rawCells.push(cellMatch[1]);
    }
    if (rawCells.length < 6) continue;

    const timeText = stripTags(rawCells[0]);
    const timeMs = parsePhivolcsTimestampMs(timeText);
    const lat = parseCoordinate(stripTags(rawCells[1]), 'S');
    const lng = parseCoordinate(stripTags(rawCells[2]), 'W');
    const depthKm = parseNumber(stripTags(rawCells[3]));
    const magnitude = parseNumber(stripTags(rawCells[4]));
    const place = stripTags(rawCells[5]);

    if (
      !Number.isFinite(timeMs) ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180 ||
      !Number.isFinite(magnitude) ||
      !place
    ) {
      continue;
    }

    parsedRowCount += 1;
    const distanceKm = haversineKm(CAMIGUIN_CENTER, { lat, lng });
    if (distanceKm > SEISMIC_RADIUS_KM) continue;

    items.push({
      id: `phivolcs-${Math.round(timeMs / 1000)}-${lat.toFixed(2)}-${lng.toFixed(2)}`,
      time: new Date(timeMs).toISOString(),
      magnitude,
      depthKm: Number.isFinite(depthKm) ? depthKm : 0,
      lat,
      lng,
      place,
      distanceKm: roundOne(distanceKm),
      source: 'DOST-PHIVOLCS',
      url: resolvePhivolcsHref(rawCells[0]) ?? PHIVOLCS_QUAKES_URL,
    });
  }

  return { parsedRowCount, items };
}

export function parseUsgsQuakesJson(payload: unknown): QuakeItem[] {
  if (typeof payload !== 'object' || payload === null) {
    throw new Error('USGS response is not a JSON object');
  }
  const features = (payload as { features?: unknown }).features;
  if (!Array.isArray(features)) {
    throw new Error('USGS response missing features array');
  }

  const items: QuakeItem[] = [];
  for (const rawFeature of features) {
    if (typeof rawFeature !== 'object' || rawFeature === null) continue;
    const feature = rawFeature as {
      id?: unknown;
      properties?: {
        mag?: unknown;
        time?: unknown;
        place?: unknown;
        url?: unknown;
      };
      geometry?: {
        coordinates?: unknown;
      };
    };

    const coords = feature.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const rawLng = coords[0];
    const rawLat = coords[1];
    const rawDepth = coords.length >= 3 ? coords[2] : undefined;
    const rawMag = feature.properties?.mag;
    const rawTime = feature.properties?.time;

    if (
      typeof rawLng !== 'number' ||
      typeof rawLat !== 'number' ||
      typeof rawMag !== 'number' ||
      typeof rawTime !== 'number'
    ) {
      continue;
    }

    const lng = rawLng;
    const lat = rawLat;
    const depthKm =
      typeof rawDepth === 'number' && Number.isFinite(rawDepth) ? rawDepth : 0;
    const mag = rawMag;
    const timeMs = rawTime;

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      !Number.isFinite(mag) ||
      !Number.isFinite(timeMs)
    ) {
      continue;
    }

    const distanceKm = haversineKm(CAMIGUIN_CENTER, { lat, lng });
    if (distanceKm > SEISMIC_RADIUS_KM) continue;

    const place =
      typeof feature.properties?.place === 'string' && feature.properties.place.trim()
        ? feature.properties.place.trim()
        : `${lat.toFixed(2)}°N, ${lng.toFixed(2)}°E`;
    const id =
      typeof feature.id === 'string' && feature.id.trim()
        ? `usgs-${feature.id}`
        : `usgs-${Math.round(timeMs / 1000)}-${lat.toFixed(2)}-${lng.toFixed(2)}`;
    const url =
      typeof feature.properties?.url === 'string'
        ? feature.properties.url
        : USGS_SOURCE_URL;

    items.push({
      id,
      time: new Date(timeMs).toISOString(),
      magnitude: mag,
      depthKm: roundOne(depthKm),
      lat,
      lng,
      place,
      distanceKm: roundOne(distanceKm),
      source: 'USGS',
      url,
    });
  }

  return items;
}

export function mergeQuakes(
  phivolcsItems: QuakeItem[],
  usgsItems: QuakeItem[],
): QuakeItem[] {
  const merged: QuakeItem[] = [...phivolcsItems];

  for (const usgsItem of usgsItems) {
    const usgsTimeMs = Date.parse(usgsItem.time);
    const isDuplicate = phivolcsItems.some((pItem) => {
      const timeDiff = Math.abs(Date.parse(pItem.time) - usgsTimeMs);
      if (timeDiff > DEDUP_TIME_MS) return false;
      const distKm = haversineKm(
        { lat: pItem.lat, lng: pItem.lng },
        { lat: usgsItem.lat, lng: usgsItem.lng },
      );
      return distKm <= DEDUP_DISTANCE_KM;
    });
    if (!isDuplicate) {
      merged.push(usgsItem);
    }
  }

  return merged.sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
}

async function fetchWithTimeout(
  fetcher: typeof fetch,
  url: string,
  init: RequestInit = {},
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetcher(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchQuakes(
  fetcher: typeof fetch,
  nowMs: number = Date.now(),
): Promise<TelemetryEnvelope<QuakeItem[]>> {
  const fetchedAt = new Date(nowMs).toISOString();

  const [phivolcsOutcome, usgsOutcome] = await Promise.allSettled([
    (async () => {
      const res = await fetchWithTimeout(fetcher, PHIVOLCS_QUAKES_URL, {
        headers: { Accept: 'text/html' },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const html = await res.text();
      const parsed = parsePhivolcsQuakesHtml(html);
      if (parsed.parsedRowCount === 0) {
        throw new Error('unparseable bulletin HTML');
      }
      return parsed.items;
    })(),
    (async () => {
      const res = await fetchWithTimeout(fetcher, buildUsgsUrl(), {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json: unknown = await res.json();
      return parseUsgsQuakesJson(json);
    })(),
  ]);

  if (phivolcsOutcome.status === 'fulfilled' && usgsOutcome.status === 'fulfilled') {
    return {
      feed: 'quakes',
      status: 'live',
      fetchedAt,
      source: 'DOST-PHIVOLCS + USGS',
      sourceUrl: PHIVOLCS_QUAKES_URL,
      warning: null,
      data: mergeQuakes(phivolcsOutcome.value, usgsOutcome.value),
    };
  }

  if (phivolcsOutcome.status === 'rejected' && usgsOutcome.status === 'fulfilled') {
    const reason =
      phivolcsOutcome.reason instanceof Error
        ? phivolcsOutcome.reason.message
        : 'fetch failed';
    return {
      feed: 'quakes',
      status: 'fallback',
      fetchedAt,
      source: 'USGS Earthquake Hazards Program',
      sourceUrl: USGS_SOURCE_URL,
      warning: `PHIVOLCS bulletin unavailable (${reason}); showing USGS earthquakes within ${SEISMIC_RADIUS_KM} km of Camiguin.`,
      data: mergeQuakes([], usgsOutcome.value),
    };
  }

  if (phivolcsOutcome.status === 'fulfilled' && usgsOutcome.status === 'rejected') {
    const reason =
      usgsOutcome.reason instanceof Error ? usgsOutcome.reason.message : 'fetch failed';
    return {
      feed: 'quakes',
      status: 'live',
      fetchedAt,
      source: 'DOST-PHIVOLCS',
      sourceUrl: PHIVOLCS_QUAKES_URL,
      warning: `USGS backup feed unavailable (${reason}); showing DOST-PHIVOLCS bulletins only.`,
      data: mergeQuakes(phivolcsOutcome.value, []),
    };
  }

  return {
    feed: 'quakes',
    status: 'unavailable',
    fetchedAt,
    source: 'DOST-PHIVOLCS + USGS',
    sourceUrl: PHIVOLCS_QUAKES_URL,
    warning:
      'Both DOST-PHIVOLCS and USGS earthquake feeds are currently unavailable. Verify directly on PHIVOLCS.',
    data: [],
  };
}
