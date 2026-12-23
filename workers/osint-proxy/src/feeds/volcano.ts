import type { TelemetryEnvelope, VolcanoStatus } from '@lantaw/core';

const PHIVOLCS_SOURCE_URL = 'https://www.phivolcs.dost.gov.ph/';
const PHIVOLCS_VOLCANO_URL =
  'https://wovodat.phivolcs.dost.gov.ph/bulletin/list-of-bulletin';
const PHIVOLCS_VOLCANO_FALLBACK_URL =
  'https://www.phivolcs.dost.gov.ph/index.php/volcano-hazard/volcano-alert-level';
const PHIVOLCS_VOLCANO_URLS = [
  PHIVOLCS_VOLCANO_URL,
  PHIVOLCS_VOLCANO_FALLBACK_URL,
];
const FETCH_TIMEOUT_MS = 8_000;

const ALERT_LEVEL_NAMES: Record<number, string> = {
  0: 'No alert',
  1: 'Low-level unrest',
  2: 'Moderate unrest',
  3: 'High-level unrest',
  4: 'Hazardous eruption imminent',
  5: 'Hazardous eruption in progress',
};

const ALERT_LEVEL_LABELS: Record<number, string> = {
  0: 'Alert Level 0 — No alert',
  1: 'Alert Level 1 — Low-level unrest',
  2: 'Alert Level 2 — Moderate unrest',
  3: 'Alert Level 3 — High-level unrest',
  4: 'Alert Level 4 — Hazardous eruption imminent',
  5: 'Alert Level 5 — Hazardous eruption in progress',
};

const OTHER_VOLCANO_REGEX =
  /\b(?:mayon|taal|kanlaon|bulusan|pinatubo|matutum|parker|ragang|iriga|isarog|banahaw|musuan|biliran|cabalian|cagua|makaturing|didicas|mahagnao|balut)\b/i;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function extractUpdatedDate(text: string): string | null {
  const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];
  const longMatch = text.match(
    /\b(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})\b/i,
  );
  return longMatch ? longMatch[1] : null;
}

function extractAlertLevel(segment: string): number | null {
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

function buildStatusFromSegment(segment: string): VolcanoStatus | null {
  const alertLevel = extractAlertLevel(segment);
  if (alertLevel === null) return null;
  const label = ALERT_LEVEL_LABELS[alertLevel] ?? `Alert Level ${alertLevel}`;
  return {
    volcano: 'Mt. Hibok-Hibok',
    alertLevel,
    label,
    summary: segment.slice(0, 240),
    updatedAt: extractUpdatedDate(segment),
  };
}

function parseWovodatScrollText(
  html: string,
  fetchedAtIso?: string,
): VolcanoStatus | null {
  const scrollMatch = html.match(
    /<div\b[^>]*\bid=["']scroll-text["'][^>]*>([\s\S]*?)<\/div>/i,
  );
  if (!scrollMatch) return null;

  const itemRegex =
    /<span\b[^>]*\bclass=["'][^"']*\bscroll-item\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/gi;
  const entriesByKey = new Map<string, { name: string; level: number }>();
  let hibokEntry: { name: string; level: number } | null = null;
  let itemMatch: RegExpExecArray | null;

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
export function parseHibokHibokVolcanoHtml(
  html: string,
  fetchedAtIso?: string,
): VolcanoStatus | null {
  const wovodat = parseWovodatScrollText(html, fetchedAtIso);
  if (wovodat) return wovodat;

  const rowRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRegex.exec(html)) !== null) {
    const rowText = stripTags(rowMatch[1]);
    if (!/\bhibok[- ]?hibok\b/i.test(rowText)) continue;
    // Skip multi-volcano summary/ticker rows or malformed nested markup so
    // another volcano's alert level cannot bleed onto Mt. Hibok-Hibok.
    if (OTHER_VOLCANO_REGEX.test(rowText)) continue;
    const parsed = buildStatusFromSegment(rowText);
    if (parsed) return parsed;
  }

  // Fallback for non-table markup: restrict strictly to text following Hibok-Hibok
  // before a line break or another named volcano so neighboring alerts cannot bleed in.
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

function unavailableVolcanoEnvelope(
  fetchedAt: string,
  warning: string,
): TelemetryEnvelope<VolcanoStatus> {
  return {
    feed: 'volcano',
    status: 'unavailable',
    fetchedAt,
    source: 'DOST-PHIVOLCS',
    sourceUrl: PHIVOLCS_SOURCE_URL,
    warning,
    data: {
      volcano: 'Mt. Hibok-Hibok',
      alertLevel: null,
      label: 'Status unavailable — verify on PHIVOLCS',
      summary:
        'Could not verify the current Mt. Hibok-Hibok alert level from DOST-PHIVOLCS.',
      updatedAt: null,
    },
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
      headers: { Accept: 'text/html' },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchVolcano(
  fetcher: typeof fetch,
  nowMs: number = Date.now(),
): Promise<TelemetryEnvelope<VolcanoStatus>> {
  const fetchedAt = new Date(nowMs).toISOString();
  const failures: string[] = [];

  for (const url of PHIVOLCS_VOLCANO_URLS) {
    try {
      const res = await fetchWithTimeout(fetcher, url);
      if (!res.ok) {
        failures.push(`HTTP ${res.status}`);
        continue;
      }

      const html = await res.text();
      const parsed = parseHibokHibokVolcanoHtml(html, fetchedAt);
      if (parsed) {
        return {
          feed: 'volcano',
          status: 'live',
          fetchedAt,
          source: 'DOST-PHIVOLCS',
          sourceUrl: PHIVOLCS_SOURCE_URL,
          warning: null,
          data: parsed,
        };
      }

      failures.push('no explicit Mt. Hibok-Hibok alert level found');
    } catch (err) {
      failures.push(err instanceof Error ? err.message : 'fetch failed');
    }
  }

  return unavailableVolcanoEnvelope(
    fetchedAt,
    `PHIVOLCS volcano bulletin could not be verified (${failures.join('; ')}). Verify Mt. Hibok-Hibok status directly on PHIVOLCS.`,
  );
}
