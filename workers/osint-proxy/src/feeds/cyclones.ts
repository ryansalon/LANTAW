import {
  AGENCY_LINKS,
  classifyCycloneProximity,
  computeDistanceAndBearingFromCamiguin,
  CYCLONE_MONITOR_RADIUS_KM,
  isInsidePar,
  type CycloneItem,
  type TelemetryEnvelope,
} from '@lantaw/core';

const GDACS_TC_API_URL =
  'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=TC&alertlevel=Green;Orange;Red&limit=20';
const FETCH_TIMEOUT_MS = 8_000;
const ACTIVE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

interface GdacsFeature {
  geometry?: {
    type?: string;
    coordinates?: unknown;
  };
  properties?: {
    eventid?: unknown;
    name?: unknown;
    eventname?: unknown;
    alertlevel?: unknown;
    fromdate?: unknown;
    todate?: unknown;
    datemodified?: unknown;
    severitydata?: {
      severity?: unknown;
      severityunit?: unknown;
      severitytext?: unknown;
    };
    url?: {
      report?: unknown;
      details?: unknown;
    };
  };
}

function normalizeAlertLevel(raw: unknown): 'green' | 'orange' | 'red' {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (s === 'red') return 'red';
  if (s === 'orange') return 'orange';
  return 'green';
}

function parseMaxWindKmh(
  severitydata: NonNullable<GdacsFeature['properties']>['severitydata'],
): number | null {
  const val = severitydata?.severity;
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return null;
  const unit =
    typeof severitydata?.severityunit === 'string'
      ? severitydata.severityunit.toLowerCase()
      : '';
  if (unit.includes('kt') || unit.includes('knot')) {
    return Math.round(val * 1.852);
  }
  if (unit.includes('m/s')) {
    return Math.round(val * 3.6);
  }
  return Math.round(val);
}

function describeCategory(maxWindKmh: number | null, severityText?: unknown): string {
  if (maxWindKmh !== null) {
    if (maxWindKmh >= 185) return 'Super Typhoon';
    if (maxWindKmh >= 118) return 'Typhoon';
    if (maxWindKmh >= 89) return 'Severe Tropical Storm';
    if (maxWindKmh >= 62) return 'Tropical Storm';
    return 'Tropical Depression';
  }
  if (typeof severityText === 'string' && severityText.trim()) {
    return severityText.trim().slice(0, 48);
  }
  return 'Tropical Cyclone';
}

export function parseGdacsCycloneFeatures(
  raw: unknown,
  nowMs: number = Date.now(),
): CycloneItem[] {
  const record = raw as { features?: unknown } | null;
  const features = Array.isArray(record?.features)
    ? (record.features as GdacsFeature[])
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
    const toDateStr =
      typeof props.todate === 'string'
        ? props.todate
        : typeof props.datemodified === 'string'
          ? props.datemodified
          : typeof props.fromdate === 'string'
            ? props.fromdate
            : null;
    const toDateMs = toDateStr ? Date.parse(toDateStr) : Number.NaN;
    if (Number.isFinite(toDateMs) && nowMs - toDateMs > ACTIVE_WINDOW_MS) {
      continue;
    }

    const { distanceKm, bearingDeg, bearingCompass } =
      computeDistanceAndBearingFromCamiguin(lat, lng);
    const inPar = isInsidePar(lat, lng);
    if (!inPar && distanceKm > CYCLONE_MONITOR_RADIUS_KM) {
      continue;
    }

    const rawName =
      typeof props.eventname === 'string' && props.eventname.trim()
        ? props.eventname.trim()
        : typeof props.name === 'string' && props.name.trim()
          ? props.name.trim()
          : 'Unnamed Cyclone';
    const id = `gdacs-tc-${String(props.eventid ?? rawName).replace(/\s+/g, '-')}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const maxWindKmh = parseMaxWindKmh(props.severitydata);
    const reportUrl =
      typeof props.url?.report === 'string' && /^https?:\/\//i.test(props.url.report)
        ? props.url.report
        : AGENCY_LINKS.PAGASA_TCB;

    items.push({
      id,
      name: rawName,
      category: describeCategory(maxWindKmh, props.severitydata?.severitytext),
      alertLevel: normalizeAlertLevel(props.alertlevel),
      maxWindKmh,
      lat,
      lng,
      distanceKm,
      bearingDeg,
      bearingCompass,
      inPar,
      proximity: classifyCycloneProximity(distanceKm, inPar),
      updatedAt: Number.isFinite(toDateMs)
        ? new Date(toDateMs).toISOString()
        : new Date(nowMs).toISOString(),
      source: 'GDACS · Verify DOST-PAGASA',
      url: reportUrl,
    });
  }

  return items.sort((a, b) => a.distanceKm - b.distanceKm);
}

export async function fetchCyclones(
  fetcher: typeof fetch,
  nowMs: number = Date.now(),
): Promise<TelemetryEnvelope<CycloneItem[]>> {
  const fetchedAt = new Date(nowMs).toISOString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetcher(GDACS_TC_API_URL, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const raw: unknown = await res.json();
    const cyclones = parseGdacsCycloneFeatures(raw, nowMs);

    return {
      feed: 'cyclones',
      status: 'live',
      fetchedAt,
      source: 'GDACS Western Pacific TC Feed',
      sourceUrl: AGENCY_LINKS.PAGASA_TCB,
      warning: null,
      data: cyclones,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'fetch failed';
    return {
      feed: 'cyclones',
      status: 'unavailable',
      fetchedAt,
      source: 'GDACS / DOST-PAGASA',
      sourceUrl: AGENCY_LINKS.PAGASA_TCB,
      warning: `Tropical cyclone feed unavailable (${reason}). Verify bulletins directly on DOST-PAGASA.`,
      data: [],
    };
  } finally {
    clearTimeout(timer);
  }
}
