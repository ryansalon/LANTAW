/**
 * Backup PHIVOLCS -> Cloudflare KV sync script (pure Node.js 24 ESM, zero deps).
 *
 * Fetches DOST-PHIVOLCS earthquake bulletins and Mt. Hibok-Hibok volcano status
 * from a GitHub Actions runner (or locally) and pushes Worker-compatible
 * CachedEntry JSON objects to dedicated backup KV keys
 * (`backup:phivolcs:quakes`, `backup:phivolcs:volcano`) when CF_ACCOUNT_ID,
 * CF_KV_NAMESPACE_ID, and CF_API_TOKEN are set.
 *
 * Supports `--dry-run` to fetch/parse and print a safe summary with zero KV writes.
 */

import path from 'node:path';
import { pathToFileURL } from 'node:url';

const CAMIGUIN_CENTER = { lat: 9.17, lng: 124.72 };
const SEISMIC_RADIUS_KM = 300;
const PHIVOLCS_QUAKES_URL = 'https://earthquake.phivolcs.dost.gov.ph/';
const PHIVOLCS_VOLCANO_SOURCE_URL = 'https://www.phivolcs.dost.gov.ph/';
const PHIVOLCS_VOLCANO_URL =
  'https://wovodat.phivolcs.dost.gov.ph/bulletin/list-of-bulletin';
const PHIVOLCS_VOLCANO_FALLBACK_URL =
  'https://www.phivolcs.dost.gov.ph/index.php/volcano-hazard/volcano-alert-level';
const PHIVOLCS_VOLCANO_URLS = [
  PHIVOLCS_VOLCANO_URL,
  PHIVOLCS_VOLCANO_FALLBACK_URL,
];

const FETCH_TIMEOUT_MS = 12_000;
const STALE_RETENTION_SECONDS = 86_400;
const QUAKES_TTL_SECONDS = 900;
const VOLCANO_TTL_SECONDS = 1_800;

const MONTH_INDEX = {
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

const ALERT_LEVEL_NAMES = {
  0: 'No alert',
  1: 'Low-level unrest',
  2: 'Moderate unrest',
  3: 'High-level unrest',
  4: 'Hazardous eruption imminent',
  5: 'Hazardous eruption in progress',
};

const ALERT_LEVEL_LABELS = {
  0: 'Alert Level 0 — No alert',
  1: 'Alert Level 1 — Low-level unrest',
  2: 'Alert Level 2 — Moderate unrest',
  3: 'Alert Level 3 — High-level unrest',
  4: 'Alert Level 4 — Hazardous eruption imminent',
  5: 'Alert Level 5 — Hazardous eruption in progress',
};

const OTHER_VOLCANO_REGEX =
  /\b(?:mayon|taal|kanlaon|bulusan|pinatubo|matutum|parker|ragang|iriga|isarog|banahaw|musuan|biliran|cabalian|cagua|makaturing|didicas|mahagnao|balut)\b/i;

function haversineKm(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

function roundOne(value) {
  return Math.round(value * 10) / 10;
}

function decodeHtmlEntities(input) {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&deg;/gi, '°')
    .replace(/&#(\d+);/g, (_match, code) =>
      String.fromCharCode(Number.parseInt(code, 10)),
    );
}

function stripTags(html) {
  return decodeHtmlEntities(
    html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function parseCoordinate(raw, negativeHemisphere) {
  const cleaned = raw.replace(/[°,\s]+/g, ' ').trim();
  const match = cleaned.match(/(-?\d+(?:\.\d+)?)\s*([NSEW])?/i);
  if (!match) return Number.NaN;
  const value = Number.parseFloat(match[1]);
  if (!Number.isFinite(value)) return Number.NaN;
  const hemi = match[2]?.toUpperCase();
  return hemi === negativeHemisphere ? -Math.abs(value) : value;
}

function parseNumber(raw) {
  const match = raw.match(/-?\d+(?:\.\d+)?/);
  return match ? Number.parseFloat(match[0]) : Number.NaN;
}

function parsePhivolcsTimestampMs(raw) {
  const text = raw.replace(/\s+/g, ' ').trim();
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
      return Date.UTC(year, month, day, hour - 8, minute, second);
    }
  }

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

function resolvePhivolcsHref(cellHtml) {
  const match = cellHtml.match(/href\s*=\s*["']([^"']+)["']/i);
  if (!match) return undefined;
  try {
    const parsed = new URL(decodeHtmlEntities(match[1]), PHIVOLCS_QUAKES_URL);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function parsePhivolcsQuakesHtml(html) {
  const items = [];
  let parsedRowCount = 0;

  const rowRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch;
  while ((rowMatch = rowRegex.exec(html)) !== null) {
    const cellRegex = /<td\b[^>]*>([\s\S]*?)<\/td>/gi;
    const rawCells = [];
    let cellMatch;
    while ((cellMatch = cellRegex.exec(rowMatch[1])) !== null) {
      rawCells.push(cellMatch[1]);
    }
    if (rawCells.length < 6) continue;

    const timeMs = parsePhivolcsTimestampMs(stripTags(rawCells[0]));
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

  items.sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
  return { parsedRowCount, items };
}

function extractUpdatedDate(text) {
  const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];
  const longMatch = text.match(
    /\b(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})\b/i,
  );
  return longMatch ? longMatch[1] : null;
}

function extractAlertLevel(segment) {
  const transitionMatches = [
    ...segment.matchAll(/(?:\bto|->|→)\s*alert\s*level\s*([0-5])\b/gi),
  ];
  if (transitionMatches.length > 0) {
    return Number.parseInt(
      transitionMatches[transitionMatches.length - 1][1],
      10,
    );
  }

  const withoutPrevious = segment.replace(
    /\b(?:previously|was|from)\s+alert\s*level\s*[0-5]\b/gi,
    ' ',
  );
  const matches = [...withoutPrevious.matchAll(/\balert\s*level\s*([0-5])\b/gi)];
  if (matches.length === 0) return null;
  return Number.parseInt(matches[matches.length - 1][1], 10);
}

function buildStatusFromSegment(segment) {
  const alertLevel = extractAlertLevel(segment);
  if (alertLevel === null || !Number.isInteger(alertLevel) || alertLevel < 0 || alertLevel > 5) {
    return null;
  }
  return {
    volcano: 'Mt. Hibok-Hibok',
    alertLevel,
    label: ALERT_LEVEL_LABELS[alertLevel] ?? `Alert Level ${alertLevel}`,
    summary: segment.slice(0, 240),
    updatedAt: extractUpdatedDate(segment),
  };
}

function parseWovodatScrollText(html, fetchedAtIso) {
  const scrollMatch = html.match(
    /<div\b[^>]*\bid=["']scroll-text["'][^>]*>([\s\S]*?)<\/div>/i,
  );
  if (!scrollMatch) return null;

  const itemRegex =
    /<span\b[^>]*\bclass=["'][^"']*\bscroll-item\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/gi;
  const entriesByKey = new Map();
  let hibokEntry = null;
  let itemMatch;

  while ((itemMatch = itemRegex.exec(scrollMatch[1])) !== null) {
    const text = stripTags(itemMatch[1]);
    const pairMatch = text.match(
      /^([A-Za-z][A-Za-z\s.'-]{1,40}?)\s*[-–—]\s*([0-5])$/,
    );
    if (!pairMatch) continue;

    const name = pairMatch[1].replace(/\s+/g, ' ').trim();
    const level = Number.parseInt(pairMatch[2], 10);
    if (!Number.isInteger(level) || level < 0 || level > 5) continue;

    if (/hibok[\s-]*hibok/i.test(name)) {
      if (!hibokEntry || level > hibokEntry.level) {
        hibokEntry = { name, level };
      }
      continue;
    }

    const key = name.toLowerCase();
    const existing = entriesByKey.get(key);
    if (!existing || level > existing.level) {
      entriesByKey.set(key, { name, level });
    }
  }

  if (hibokEntry) {
    const levelName = ALERT_LEVEL_NAMES[hibokEntry.level] ?? 'Active bulletin';
    return {
      volcano: 'Mt. Hibok-Hibok',
      alertLevel: hibokEntry.level,
      label: `Alert Level ${hibokEntry.level} (${levelName})`,
      summary: `DOST-PHIVOLCS WOVODAT reports ${hibokEntry.name} at Alert Level ${hibokEntry.level}. Verify directly on DOST-PHIVOLCS.`,
      updatedAt: fetchedAtIso ?? null,
    };
  }

  const entries = [...entriesByKey.values()];
  const monitoredCount = entries.filter((entry) =>
    OTHER_VOLCANO_REGEX.test(entry.name),
  ).length;
  if (monitoredCount >= 2) {
    const activeList = entries
      .map((entry) => `${entry.name} - ${entry.level}`)
      .join(', ');
    return {
      volcano: 'Mt. Hibok-Hibok',
      alertLevel: 0,
      label: 'Alert Level 0 (No elevated bulletin)',
      summary: `Not listed among DOST-PHIVOLCS elevated-alert volcanoes on WOVODAT (active: ${activeList}). Verify directly on DOST-PHIVOLCS.`,
      updatedAt: fetchedAtIso ?? null,
    };
  }

  return null;
}

/**
 * Parses an explicit Mt. Hibok-Hibok alert level from PHIVOLCS HTML.
 * Supports WOVODAT's scroll-text ticker first, then falls back to table/line
 * parsing for legacy PHIVOLCS bulletin pages. Strictly returns null when
 * status cannot be established so callers never default unknown state to 0.
 */
export function parseHibokHibokVolcanoHtml(html, fetchedAtIso) {
  const wovodat = parseWovodatScrollText(html, fetchedAtIso);
  if (wovodat) return wovodat;

  const rowRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch;
  while ((rowMatch = rowRegex.exec(html)) !== null) {
    const rowText = stripTags(rowMatch[1]);
    if (!/\bhibok[- ]?hibok\b/i.test(rowText)) continue;
    if (OTHER_VOLCANO_REGEX.test(rowText)) continue;
    const parsed = buildStatusFromSegment(rowText);
    if (parsed) return parsed;
  }

  const textWithLines = decodeHtmlEntities(
    html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<\/(?:p|div|li|tr|h[1-6])>|<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  );

  for (const rawLine of textWithLines.split('\n')) {
    const line = rawLine.replace(/\s+/g, ' ').trim();
    const nameMatch = line.match(/\bhibok[- ]?hibok\b/i);
    if (!nameMatch || nameMatch.index === undefined) continue;
    const afterName = line.slice(nameMatch.index, nameMatch.index + 240);
    const bounded = afterName.split(OTHER_VOLCANO_REGEX)[0];
    const parsed = buildStatusFromSegment(bounded);
    if (parsed) return parsed;
  }

  return null;
}

export function redactSecrets(input, secrets = []) {
  let output = String(input ?? '');
  for (const secret of secrets) {
    if (typeof secret !== 'string') continue;
    const trimmed = secret.trim();
    if (!trimmed) continue;
    output = output.split(trimmed).join('[REDACTED]');
    const encoded = encodeURIComponent(trimmed);
    if (encoded !== trimmed) {
      output = output.split(encoded).join('[REDACTED]');
    }
  }
  return output.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]');
}

export function buildKvEntry(_feed, envelope, ttlSeconds, nowMs = Date.now()) {
  return {
    envelope,
    storedAtMs: nowMs,
    ttlSeconds,
  };
}

export function buildPhivolcsEnvelopes({
  quakesHtml,
  volcanoHtml,
  nowMs = Date.now(),
}) {
  const fetchedAt = new Date(nowMs).toISOString();

  let quakes = { entry: null, skippedReason: 'No earthquake HTML returned' };
  if (typeof quakesHtml === 'string' && quakesHtml.trim().length > 0) {
    const parsed = parsePhivolcsQuakesHtml(quakesHtml);
    if (parsed.parsedRowCount > 0) {
      const envelope = {
        feed: 'quakes',
        status: 'live',
        fetchedAt,
        source: 'DOST-PHIVOLCS',
        sourceUrl: PHIVOLCS_QUAKES_URL,
        warning: null,
        data: parsed.items,
      };
      quakes = {
        entry: buildKvEntry('quakes', envelope, QUAKES_TTL_SECONDS, nowMs),
        skippedReason: null,
      };
    } else {
      quakes = {
        entry: null,
        skippedReason: 'PHIVOLCS earthquake HTML contained zero parseable rows',
      };
    }
  }

  let volcano = { entry: null, skippedReason: 'No volcano HTML returned' };
  if (typeof volcanoHtml === 'string' && volcanoHtml.trim().length > 0) {
    const parsed = parseHibokHibokVolcanoHtml(volcanoHtml, fetchedAt);
    if (
      parsed &&
      Number.isInteger(parsed.alertLevel) &&
      parsed.alertLevel >= 0 &&
      parsed.alertLevel <= 5
    ) {
      const envelope = {
        feed: 'volcano',
        status: 'live',
        fetchedAt,
        source: 'DOST-PHIVOLCS',
        sourceUrl: PHIVOLCS_VOLCANO_SOURCE_URL,
        warning: null,
        data: parsed,
      };
      volcano = {
        entry: buildKvEntry('volcano', envelope, VOLCANO_TTL_SECONDS, nowMs),
        skippedReason: null,
      };
    } else {
      volcano = {
        entry: null,
        skippedReason:
          'No explicit Mt. Hibok-Hibok Alert Level [0-5] found; refusing to overwrite KV',
      };
    }
  }

  return { quakes, volcano };
}

async function fetchWithTimeout(fetcher, url, init = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetcher(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchHtml(fetcher, url) {
  const res = await fetchWithTimeout(fetcher, url, {
    headers: {
      Accept: 'text/html',
      'User-Agent': 'LANTAW-Camiguin-Sync/1.0',
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return await res.text();
}

async function putKvValue({
  fetcher,
  accountId,
  namespaceId,
  apiToken,
  key,
  entry,
}) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/storage/kv/namespaces/${encodeURIComponent(namespaceId)}/values/${encodeURIComponent(key)}?expiration_ttl=${STALE_RETENTION_SECONDS}`;
  const res = await fetchWithTimeout(fetcher, url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${apiToken}`,
      'Content-Type': 'application/json; charset=utf-8',
    },
    body: JSON.stringify(entry),
  });
  if (!res.ok) {
    throw new Error(`Cloudflare KV PUT HTTP ${res.status}`);
  }
  const body = await res.json().catch(() => null);
  if (body && typeof body === 'object' && 'success' in body && body.success === false) {
    throw new Error('Cloudflare KV PUT returned success=false');
  }
}

async function fetchVolcanoHtml(fetcher, fetchedAt) {
  const failures = [];
  let lastHtml = null;

  for (const url of PHIVOLCS_VOLCANO_URLS) {
    try {
      const html = await fetchHtml(fetcher, url);
      lastHtml = html;
      if (parseHibokHibokVolcanoHtml(html, fetchedAt)) {
        return html;
      }
      failures.push('no explicit Mt. Hibok-Hibok alert level found');
    } catch (err) {
      failures.push(err instanceof Error ? err.message : 'fetch failed');
    }
  }

  if (lastHtml !== null) {
    return lastHtml;
  }
  throw new Error(failures.join('; ') || 'fetch failed');
}

export async function syncPhivolcsToKv({
  env = process.env,
  args = [],
  fetcher = globalThis.fetch,
  logger = console,
  nowMs = Date.now(),
} = {}) {
  const dryRun = args.includes('--dry-run');
  const accountId = typeof env.CF_ACCOUNT_ID === 'string' ? env.CF_ACCOUNT_ID.trim() : '';
  const namespaceId =
    typeof env.CF_KV_NAMESPACE_ID === 'string' ? env.CF_KV_NAMESPACE_ID.trim() : '';
  const apiToken = typeof env.CF_API_TOKEN === 'string' ? env.CF_API_TOKEN.trim() : '';
  const firmsKey = typeof env.NASA_FIRMS_KEY === 'string' ? env.NASA_FIRMS_KEY.trim() : '';
  const secrets = [apiToken, firmsKey, accountId, namespaceId];

  const safeLog = (level, message) => {
    logger[level](redactSecrets(message, secrets));
  };

  if (!dryRun && (!accountId || !namespaceId || !apiToken)) {
    safeLog(
      'log',
      'Cloudflare KV credentials not configured; skipping PHIVOLCS KV sync cleanly.',
    );
    return {
      ok: true,
      dryRun: false,
      skipped: true,
      reason: 'missing_credentials',
      payloads: { quakes: null, volcano: null },
      results: [],
      errors: [],
    };
  }

  const fetchedAt = new Date(nowMs).toISOString();
  const [quakesFetch, volcanoFetch] = await Promise.allSettled([
    fetchHtml(fetcher, PHIVOLCS_QUAKES_URL),
    fetchVolcanoHtml(fetcher, fetchedAt),
  ]);

  const errors = [];
  const quakesHtml = quakesFetch.status === 'fulfilled' ? quakesFetch.value : null;
  if (quakesFetch.status === 'rejected') {
    const msg = quakesFetch.reason instanceof Error ? quakesFetch.reason.message : 'fetch failed';
    errors.push(redactSecrets(`quakes fetch failed: ${msg}`, secrets));
  }
  const volcanoHtml = volcanoFetch.status === 'fulfilled' ? volcanoFetch.value : null;
  if (volcanoFetch.status === 'rejected') {
    const msg = volcanoFetch.reason instanceof Error ? volcanoFetch.reason.message : 'fetch failed';
    errors.push(redactSecrets(`volcano fetch failed: ${msg}`, secrets));
  }

  const built = buildPhivolcsEnvelopes({ quakesHtml, volcanoHtml, nowMs });
  const payloads = {
    quakes: built.quakes.entry,
    volcano: built.volcano.entry,
  };

  if (built.quakes.skippedReason) {
    safeLog('warn', `Skipped backup:phivolcs:quakes — ${built.quakes.skippedReason}`);
  }
  if (built.volcano.skippedReason) {
    safeLog('warn', `Skipped backup:phivolcs:volcano — ${built.volcano.skippedReason}`);
  }

  if (dryRun) {
    safeLog(
      'log',
      JSON.stringify(
        {
          dryRun: true,
          fetchedAt: new Date(nowMs).toISOString(),
          quakes: payloads.quakes
            ? {
                count: payloads.quakes.envelope.data.length,
                ttlSeconds: payloads.quakes.ttlSeconds,
              }
            : null,
          volcano: payloads.volcano
            ? {
                alertLevel: payloads.volcano.envelope.data.alertLevel,
                updatedAt: payloads.volcano.envelope.data.updatedAt,
                ttlSeconds: payloads.volcano.ttlSeconds,
              }
            : null,
          errors,
        },
        null,
        2,
      ),
    );
    return {
      ok: errors.length === 0,
      dryRun: true,
      skipped: false,
      payloads,
      results: [],
      errors,
    };
  }

  const results = [];
  for (const feed of ['quakes', 'volcano']) {
    const entry = payloads[feed];
    if (!entry) {
      results.push({ feed, updated: false, skipped: true });
      continue;
    }
    const key = `backup:phivolcs:${feed}`;
    try {
      await putKvValue({
        fetcher,
        accountId,
        namespaceId,
        apiToken,
        key,
        entry,
      });
      safeLog('log', `Synced ${key} (${entry.envelope.status}, ttl=${entry.ttlSeconds}s)`);
      results.push({ feed, updated: true, skipped: false });
    } catch (err) {
      const safeReason =
        err instanceof Error && /^Cloudflare KV PUT /.test(err.message)
          ? err.message
          : 'KV network request failed';
      const redactedError = redactSecrets(`${key} upload failed: ${safeReason}`, secrets);
      safeLog('error', redactedError);
      errors.push(redactedError);
      results.push({ feed, updated: false, skipped: false, error: redactedError });
    }
  }

  return {
    ok: errors.length === 0,
    dryRun: false,
    skipped: false,
    payloads,
    results,
    errors,
  };
}

const isCliEntry =
  typeof process.argv[1] === 'string' &&
  process.argv[1].length > 0 &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isCliEntry) {
  syncPhivolcsToKv({ args: process.argv.slice(2) })
    .then((outcome) => {
      if (!outcome.ok) {
        process.exitCode = 1;
      }
    })
    .catch((err) => {
      const safe = redactSecrets(
        err instanceof Error ? err.message : 'sync failed',
        [
          process.env.CF_API_TOKEN ?? '',
          process.env.NASA_FIRMS_KEY ?? '',
          process.env.CF_ACCOUNT_ID ?? '',
          process.env.CF_KV_NAMESPACE_ID ?? '',
        ],
      );
      console.error(`PHIVOLCS KV sync failed: ${safe}`);
      process.exitCode = 1;
    });
}
