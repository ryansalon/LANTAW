import {
  AGENCY_LINKS,
  CAMIGUIN_CENTER,
  HIBOK_HIBOK_CRATER,
  SEISMIC_RADIUS_KM,
  type CycloneItem,
  type MarineSeaStateData,
  type MarineSeaStateLevel,
  type QuakeItem,
  type TelemetryEnvelope,
  type TelemetryStatus,
  type ThermalHotspot,
  type VolcanoStatus,
  type WeatherGridData,
} from '@lantaw/core';

export interface TwinTelemetryState {
  quakes: TelemetryEnvelope<QuakeItem[]> | null;
  weather: TelemetryEnvelope<WeatherGridData> | null;
  thermal: TelemetryEnvelope<ThermalHotspot[]> | null;
  volcano: TelemetryEnvelope<VolcanoStatus> | null;
  marine: TelemetryEnvelope<MarineSeaStateData> | null;
  cyclones?: TelemetryEnvelope<CycloneItem[]> | null;
}

export type VolcanoBadgeTone = 'nominal' | 'advisory' | 'alert' | 'unavailable';

export interface VolcanoBadge {
  text: string;
  tone: VolcanoBadgeTone;
  href: string;
  isStale: boolean;
}

export interface QuietIslandStatus {
  isAllClear: boolean;
  tone: 'clear' | 'partial' | 'alert' | 'unavailable';
  headline: string;
  detail: string;
  lastSyncedAt: string | null;
}

export interface TickerItem {
  id: string;
  category: 'quake' | 'weather' | 'volcano' | 'thermal' | 'marine' | 'system';
  label: string;
  tone: 'nominal' | 'info' | 'advisory' | 'alert' | 'unavailable';
  action: 'alerts' | 'fly_quake';
  quake?: {
    id: string;
    lat: number;
    lng: number;
  };
}

export type AlertCategory = 'quake' | 'weather' | 'fire' | 'volcano' | 'lifelines';

export interface AlertFeedItem {
  id: string;
  category: AlertCategory;
  severity: 'nominal' | 'info' | 'advisory' | 'alert' | 'unavailable';
  title: string;
  detail: string;
  timestamp: string;
  source: string;
  sourceUrl: string | null;
  statusBadge: 'LIVE' | 'FALLBACK' | 'STALE' | 'UNAVAILABLE';
  lat?: number;
  lng?: number;
  quakeId?: string;
}

export interface FeedConnectivity {
  label: 'LIVE' | 'DEGRADED' | 'FALLBACK' | 'STALE' | 'OFFLINE' | 'SYNCING';
  tone: 'live' | 'degraded' | 'fallback' | 'stale' | 'offline' | 'syncing';
}

export type AlertFilterTab = 'all' | 'quake' | 'weather' | 'typhoon' | 'fire' | 'lifelines';

export interface EmptyTabStatus {
  tone: 'clear' | 'unavailable' | 'info';
  heading: 'ALL CLEAR' | 'FEED UNAVAILABLE' | 'NO DATA REPORTED';
  message: string;
}

const PHT_TIMESTAMP_FORMATTER = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function sanitizeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatPhtTimestamp(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return `${PHT_TIMESTAMP_FORMATTER.format(new Date(ms))} PHT`;
}

function statusAnnotation(status: TelemetryStatus): string {
  if (status === 'fallback') return ' · FALLBACK';
  if (status === 'stale') return ' · STALE';
  if (status === 'unavailable') return ' · UNAVAILABLE';
  return '';
}

function statusBadgeLabel(
  status: TelemetryStatus,
): 'LIVE' | 'FALLBACK' | 'STALE' | 'UNAVAILABLE' {
  if (status === 'live') return 'LIVE';
  if (status === 'fallback') return 'FALLBACK';
  if (status === 'stale') return 'STALE';
  return 'UNAVAILABLE';
}

function isValidAlertLevel(level: unknown): level is number {
  return typeof level === 'number' && Number.isInteger(level) && level >= 0 && level <= 5;
}

export function formatVolcanoBadge(
  env: TelemetryEnvelope<VolcanoStatus> | null,
): VolcanoBadge {
  const isStale = env?.status === 'stale';

  if (
    !env ||
    env.status === 'unavailable' ||
    env.data.alertLevel === null ||
    !isValidAlertLevel(env.data.alertLevel)
  ) {
    return {
      text: 'STATUS UNAVAILABLE',
      tone: 'unavailable',
      href: AGENCY_LINKS.PHIVOLCS,
      isStale,
    };
  }

  const href = sanitizeExternalUrl(env.sourceUrl) ?? AGENCY_LINKS.PHIVOLCS;
  const level = env.data.alertLevel;
  const tone: VolcanoBadgeTone =
    level === 0 ? 'nominal' : level === 1 ? 'advisory' : 'alert';
  const suffix =
    env.status === 'stale'
      ? ' · STALE'
      : env.status === 'fallback'
        ? ' · FALLBACK'
        : '';

  return {
    text: `ALERT LEVEL ${level}${suffix}`,
    tone,
    href,
    isStale,
  };
}

function formatSeaStateLabel(level: MarineSeaStateLevel): string {
  switch (level) {
    case 'calm':
      return 'CALM';
    case 'moderate':
      return 'MODERATE';
    case 'rough':
      return 'ROUGH';
    case 'very_rough':
      return 'VERY ROUGH';
  }
}

function seaStateTone(
  level: MarineSeaStateLevel,
): 'nominal' | 'info' | 'advisory' | 'alert' {
  switch (level) {
    case 'calm':
      return 'nominal';
    case 'moderate':
      return 'info';
    case 'rough':
      return 'advisory';
    case 'very_rough':
      return 'alert';
  }
}

function getLatestSyncedIso(telemetry: TwinTelemetryState): string | null {
  let latestMs = Number.NEGATIVE_INFINITY;
  let latestIso: string | null = null;
  const envs = [
    telemetry.quakes,
    telemetry.weather,
    telemetry.thermal,
    telemetry.volcano,
    telemetry.marine,
  ];
  for (const env of envs) {
    if (!env) continue;
    const ms = Date.parse(env.fetchedAt);
    if (Number.isFinite(ms) && ms > latestMs) {
      latestMs = ms;
      latestIso = env.fetchedAt;
    }
  }
  return latestIso;
}

export function buildQuietIslandStatus(
  telemetry: TwinTelemetryState,
): QuietIslandStatus {
  const lastSyncedAt = formatPhtTimestamp(getLatestSyncedIso(telemetry));
  const quakesReporting =
    telemetry.quakes !== null && telemetry.quakes.status !== 'unavailable';
  const thermalReporting =
    telemetry.thermal !== null && telemetry.thermal.status !== 'unavailable';
  const volcanoReporting =
    telemetry.volcano !== null &&
    telemetry.volcano.status !== 'unavailable' &&
    isValidAlertLevel(telemetry.volcano.data.alertLevel);

  const quakesCount = quakesReporting ? telemetry.quakes!.data.length : 0;
  const thermalCount = thermalReporting ? telemetry.thermal!.data.length : 0;
  const volcanoAlertLevel = volcanoReporting
    ? telemetry.volcano!.data.alertLevel
    : null;
  const hasVolcanoAlert = volcanoAlertLevel !== null && volcanoAlertLevel >= 1;

  if (quakesCount > 0 || thermalCount > 0 || hasVolcanoAlert) {
    const parts: string[] = [];
    if (quakesCount > 0) {
      parts.push(`${quakesCount} quake${quakesCount === 1 ? '' : 's'} within ${SEISMIC_RADIUS_KM} km`);
    }
    if (thermalCount > 0) {
      parts.push(`${thermalCount} thermal hotspot${thermalCount === 1 ? '' : 's'}`);
    }
    if (hasVolcanoAlert && volcanoAlertLevel !== null) {
      parts.push(`Hibok-Hibok Alert Level ${volcanoAlertLevel}`);
    }
    return {
      isAllClear: false,
      tone: 'alert',
      headline: 'ACTIVE TELEMETRY SIGNALS',
      detail: `${parts.join(' · ')}. Verify guidance with Camiguin PDRRMO and DOST-PHIVOLCS.`,
      lastSyncedAt,
    };
  }

  const caveats: string[] = [];
  if (telemetry.quakes?.status === 'fallback') {
    caveats.push('seismic via USGS fallback');
  } else if (telemetry.quakes?.status === 'stale') {
    caveats.push('seismic cache stale');
  }
  if (telemetry.thermal?.status === 'stale') {
    caveats.push('thermal cache stale');
  }
  if (telemetry.volcano?.status === 'stale') {
    caveats.push('volcano bulletin stale');
  }

  if (quakesReporting && thermalReporting && volcanoReporting && volcanoAlertLevel === 0) {
    const detail =
      caveats.length > 0
        ? `No active earthquakes within ${SEISMIC_RADIUS_KM} km, thermal hotspots, or volcano unrest reported (${caveats.join('; ')}).`
        : `No earthquakes within ${SEISMIC_RADIUS_KM} km and no active thermal hotspots detected across Camiguin.`;

    return {
      isAllClear: true,
      tone: 'clear',
      headline: lastSyncedAt ? `ALL CLEAR · CHECKED ${lastSyncedAt}` : 'ALL CLEAR',
      detail,
      lastSyncedAt,
    };
  }

  if (quakesReporting || thermalReporting || volcanoReporting) {
    const missingFeeds: string[] = [];
    if (!quakesReporting) missingFeeds.push('seismic (quakes)');
    if (!thermalReporting) missingFeeds.push('NASA FIRMS thermal');
    if (!volcanoReporting) missingFeeds.push('Mt. Hibok-Hibok volcano');
    const caveatSuffix = caveats.length > 0 ? ` (${caveats.join('; ')})` : '';

    return {
      isAllClear: false,
      tone: 'partial',
      headline: 'NO ALERTS IN REPORTING FEEDS · PARTIAL COVERAGE',
      detail: `No active events in reporting feeds. Unavailable: ${missingFeeds.join(', ')}${caveatSuffix}. Verify official advisories with DOST-PHIVOLCS.`,
      lastSyncedAt,
    };
  }

  return {
    isAllClear: false,
    tone: 'unavailable',
    headline: 'LIVE FEEDS UNAVAILABLE',
    detail:
      'Seismic, thermal, and volcano telemetry are currently unavailable. Verify official advisories directly with DOST-PHIVOLCS.',
    lastSyncedAt,
  };
}

export function buildTickerItems(telemetry: TwinTelemetryState): TickerItem[] {
  const items: TickerItem[] = [];

  if (telemetry.quakes) {
    const qSuffix = statusAnnotation(telemetry.quakes.status);
    if (telemetry.quakes.status === 'unavailable') {
      items.push({
        id: 'ticker-quake-unavailable',
        category: 'quake',
        label: 'SEISMIC: UNAVAILABLE · VERIFY DOST-PHIVOLCS',
        tone: 'unavailable',
        action: 'alerts',
      });
    } else if (telemetry.quakes.data.length > 0) {
      const topQuakes = [...telemetry.quakes.data]
        .sort((a, b) => Date.parse(b.time) - Date.parse(a.time))
        .slice(0, 3);
      for (const quake of topQuakes) {
        items.push({
          id: `ticker-quake-${quake.id}`,
          category: 'quake',
          label: `M${quake.magnitude.toFixed(1)} · ${quake.place}${qSuffix}`,
          tone: quake.magnitude >= 5 ? 'alert' : quake.magnitude >= 3.5 ? 'advisory' : 'info',
          action: 'fly_quake',
          quake: { id: quake.id, lat: quake.lat, lng: quake.lng },
        });
      }
    } else {
      items.push({
        id: 'ticker-quake-clear',
        category: 'quake',
        label: `SEISMIC: NO EVENTS WITHIN ${SEISMIC_RADIUS_KM} KM${qSuffix}`,
        tone: 'nominal',
        action: 'alerts',
      });
    }
  } else {
    items.push({
      id: 'ticker-quake-standby',
      category: 'quake',
      label: `SEISMIC: ${SEISMIC_RADIUS_KM} KM RADIUS FEED STANDBY`,
      tone: 'info',
      action: 'alerts',
    });
  }

  if (telemetry.weather) {
    if (
      telemetry.weather.status !== 'unavailable' &&
      telemetry.weather.data.points.length > 0
    ) {
      const s = telemetry.weather.data.islandSummary;
      const wSuffix = statusAnnotation(telemetry.weather.status);
      items.push({
        id: 'ticker-weather',
        category: 'weather',
        label: `WX: Rain ${s.rainMmH.toFixed(1)} mm/h · Wind ${Math.round(s.windSpeedKmh)} km/h · ${Math.round(s.temperatureC)}°C${wSuffix}`,
        tone: s.rainMmH >= 15 || s.windSpeedKmh >= 50 ? 'alert' : s.rainMmH >= 5 ? 'advisory' : 'info',
        action: 'alerts',
      });
    } else {
      items.push({
        id: 'ticker-weather-unavailable',
        category: 'weather',
        label: 'WX: WEATHER GRID UNAVAILABLE',
        tone: 'unavailable',
        action: 'alerts',
      });
    }
  }

  if (telemetry.thermal && telemetry.thermal.status !== 'unavailable') {
    if (telemetry.thermal.data.length > 0) {
      const tSuffix = statusAnnotation(telemetry.thermal.status);
      items.push({
        id: 'ticker-thermal',
        category: 'thermal',
        label: `THERMAL: ${telemetry.thermal.data.length} HOTSPOT${telemetry.thermal.data.length === 1 ? '' : 'S'}${tSuffix}`,
        tone: 'alert',
        action: 'alerts',
      });
    }
  }

  const badge = formatVolcanoBadge(telemetry.volcano);
  items.push({
    id: 'ticker-volcano',
    category: 'volcano',
    label:
      badge.tone === 'unavailable'
        ? 'HIBOK-HIBOK: STATUS UNAVAILABLE · VERIFY DOST-PHIVOLCS'
        : `HIBOK-HIBOK: ${badge.text}`,
    tone: badge.tone,
    action: 'alerts',
  });

  if (telemetry.marine) {
    if (
      telemetry.marine.status !== 'unavailable' &&
      telemetry.marine.data.ports.length > 0
    ) {
      const mSuffix = statusAnnotation(telemetry.marine.status);
      const benoni =
        telemetry.marine.data.ports.find((port) => port.id === 'benoni') ??
        telemetry.marine.data.ports[0];
      const maxSuffix =
        telemetry.marine.data.worstSeaState !== benoni.seaState
          ? ` · Max ${telemetry.marine.data.maxWaveHeightM.toFixed(1)}m ${formatSeaStateLabel(telemetry.marine.data.worstSeaState)}`
          : '';
      items.push({
        id: 'ticker-marine',
        category: 'marine',
        label: `SEA (BENONI–BALINGOAN): ${benoni.waveHeightM.toFixed(1)}m ${formatSeaStateLabel(benoni.seaState)} · Swell ${benoni.swellWaveHeightM.toFixed(1)}m${maxSuffix}${mSuffix}`,
        tone: seaStateTone(telemetry.marine.data.worstSeaState),
        action: 'alerts',
      });
    } else {
      items.push({
        id: 'ticker-marine-unavailable',
        category: 'marine',
        label: 'SEA: MODEL UNAVAILABLE · VERIFY PCG NORTHERN MINDANAO',
        tone: 'unavailable',
        action: 'alerts',
      });
    }
  }

  return items;
}

export function buildAlertFeedItems(telemetry: TwinTelemetryState): AlertFeedItem[] {
  const items: AlertFeedItem[] = [];

  if (telemetry.quakes && telemetry.quakes.status !== 'unavailable') {
    const badge = statusBadgeLabel(telemetry.quakes.status);
    for (const quake of telemetry.quakes.data) {
      const rawUrl = quake.url !== undefined ? quake.url : telemetry.quakes.sourceUrl;
      items.push({
        id: `quake-${quake.id}`,
        category: 'quake',
        severity:
          quake.magnitude >= 5 ? 'alert' : quake.magnitude >= 3.5 ? 'advisory' : 'info',
        title: `M${quake.magnitude.toFixed(1)} · ${quake.place}`,
        detail: `Depth ${quake.depthKm.toFixed(1)} km · ${quake.distanceKm.toFixed(0)} km from Camiguin`,
        timestamp: quake.time,
        source: quake.source,
        sourceUrl: sanitizeExternalUrl(rawUrl),
        statusBadge: badge,
        lat: quake.lat,
        lng: quake.lng,
        quakeId: quake.id,
      });
    }
  }

  if (telemetry.thermal && telemetry.thermal.status !== 'unavailable') {
    const badge = statusBadgeLabel(telemetry.thermal.status);
    const sanitizedSourceUrl = sanitizeExternalUrl(telemetry.thermal.sourceUrl);
    for (const hotspot of telemetry.thermal.data) {
      items.push({
        id: `thermal-${hotspot.id}`,
        category: 'fire',
        severity: hotspot.frp >= 20 ? 'alert' : 'advisory',
        title: `Thermal Hotspot · ${hotspot.satellite}`,
        detail: `FRP ${hotspot.frp.toFixed(1)} MW · Brightness ${hotspot.brightness.toFixed(0)} K · Confidence ${String(hotspot.confidence).toUpperCase()}`,
        timestamp: hotspot.acqDateTime,
        source: telemetry.thermal.source,
        sourceUrl: sanitizedSourceUrl,
        statusBadge: badge,
        lat: hotspot.lat,
        lng: hotspot.lng,
      });
    }
  }

  if (telemetry.weather && telemetry.weather.status !== 'unavailable' && telemetry.weather.data.points.length > 0) {
    const s = telemetry.weather.data.islandSummary;
    items.push({
      id: 'weather-summary',
      category: 'weather',
      severity:
        s.rainMmH >= 15 || s.windSpeedKmh >= 50
          ? 'alert'
          : s.rainMmH >= 5 || s.windSpeedKmh >= 30
            ? 'advisory'
            : 'nominal',
      title: `Camiguin Weather · ${s.condition}`,
      detail: `${s.temperatureC.toFixed(1)}°C · Rain ${s.rainMmH.toFixed(1)} mm/h · Wind ${s.windSpeedKmh.toFixed(1)} km/h @ ${Math.round(s.windDirDeg)}° · ${Math.round(s.pressureHpa)} hPa`,
      timestamp: telemetry.weather.fetchedAt,
      source: telemetry.weather.source,
      sourceUrl: sanitizeExternalUrl(telemetry.weather.sourceUrl),
      statusBadge: statusBadgeLabel(telemetry.weather.status),
      lat: CAMIGUIN_CENTER.lat,
      lng: CAMIGUIN_CENTER.lng,
    });
  }

  if (telemetry.volcano) {
    const badge = formatVolcanoBadge(telemetry.volcano);
    items.push({
      id: 'volcano-hibok-hibok',
      category: 'volcano',
      severity: badge.tone,
      title: `Mt. Hibok-Hibok · ${badge.text}`,
      detail: telemetry.volcano.warning ?? telemetry.volcano.data.summary,
      timestamp: telemetry.volcano.fetchedAt,
      source: telemetry.volcano.source,
      sourceUrl: sanitizeExternalUrl(telemetry.volcano.sourceUrl),
      statusBadge: statusBadgeLabel(telemetry.volcano.status),
      lat: HIBOK_HIBOK_CRATER.lat,
      lng: HIBOK_HIBOK_CRATER.lng,
    });
  }

  if (
    telemetry.marine &&
    telemetry.marine.status !== 'unavailable' &&
    telemetry.marine.data.ports.length > 0
  ) {
    const mBadge = statusBadgeLabel(telemetry.marine.status);
    const mUrl = sanitizeExternalUrl(telemetry.marine.sourceUrl);
    const benoni =
      telemetry.marine.data.ports.find((port) => port.id === 'benoni') ??
      telemetry.marine.data.ports[0];

    items.push({
      id: `marine-${benoni.id}-summary`,
      category: 'lifelines',
      severity: seaStateTone(benoni.seaState),
      title: `${benoni.name} (Benoni–Balingoan) · ${formatSeaStateLabel(benoni.seaState)} (Model)`,
      detail: `Wave ${benoni.waveHeightM.toFixed(1)} m · Swell ${benoni.swellWaveHeightM.toFixed(1)} m · Period ${benoni.wavePeriodS.toFixed(1)} s @ ${benoni.waveDirectionDeg}°. Model guidance only — verify trip status with PCG Northern Mindanao.`,
      timestamp: telemetry.marine.fetchedAt,
      source: telemetry.marine.source,
      sourceUrl: mUrl,
      statusBadge: mBadge,
      lat: benoni.lat,
      lng: benoni.lng,
    });

    for (const port of telemetry.marine.data.ports) {
      if (port.id === benoni.id) continue;
      if (port.seaState !== 'rough' && port.seaState !== 'very_rough') continue;
      items.push({
        id: `marine-${port.id}-alert`,
        category: 'lifelines',
        severity: seaStateTone(port.seaState),
        title: `${port.name} · ${formatSeaStateLabel(port.seaState)} Sea Model Alert`,
        detail: `Wave ${port.waveHeightM.toFixed(1)} m · Swell ${port.swellWaveHeightM.toFixed(1)} m · Period ${port.wavePeriodS.toFixed(1)} s @ ${port.waveDirectionDeg}°. Model guidance only — verify advisories with PCG Northern Mindanao.`,
        timestamp: telemetry.marine.fetchedAt,
        source: telemetry.marine.source,
        sourceUrl: mUrl,
        statusBadge: mBadge,
        lat: port.lat,
        lng: port.lng,
      });
    }
  }

  return items.sort((a, b) => {
    const aMs = Date.parse(a.timestamp);
    const bMs = Date.parse(b.timestamp);
    const aValid = Number.isFinite(aMs);
    const bValid = Number.isFinite(bMs);
    if (aValid && bValid && aMs !== bMs) return bMs - aMs;
    if (aValid && !bValid) return -1;
    if (!aValid && bValid) return 1;
    return a.id.localeCompare(b.id);
  });
}

export function describeEmptyTabStatus(
  tab: AlertFilterTab,
  telemetry: TwinTelemetryState,
): EmptyTabStatus {
  if (tab === 'quake') {
    if (!telemetry.quakes || telemetry.quakes.status === 'unavailable') {
      return {
        tone: 'unavailable',
        heading: 'FEED UNAVAILABLE',
        message:
          'Seismic telemetry is currently unavailable. Verify directly with DOST-PHIVOLCS.',
      };
    }
    return {
      tone: 'clear',
      heading: 'ALL CLEAR',
      message: `No earthquakes currently reported within ${SEISMIC_RADIUS_KM} km of Camiguin.`,
    };
  }

  if (tab === 'fire') {
    if (!telemetry.thermal || telemetry.thermal.status === 'unavailable') {
      return {
        tone: 'unavailable',
        heading: 'FEED UNAVAILABLE',
        message:
          'NASA FIRMS thermal hotspot telemetry is currently unavailable in this environment.',
      };
    }
    return {
      tone: 'clear',
      heading: 'ALL CLEAR',
      message: 'No active thermal hotspots reported in this feed.',
    };
  }

  if (tab === 'weather') {
    if (
      !telemetry.weather ||
      telemetry.weather.status === 'unavailable' ||
      telemetry.weather.data.points.length === 0
    ) {
      return {
        tone: 'unavailable',
        heading: 'FEED UNAVAILABLE',
        message: 'Weather grid telemetry is currently unavailable.',
      };
    }
    return {
      tone: 'info',
      heading: 'NO DATA REPORTED',
      message: 'No weather advisory currently reported.',
    };
  }

  if (tab === 'lifelines') {
    if (
      !telemetry.marine ||
      telemetry.marine.status === 'unavailable' ||
      telemetry.marine.data.ports.length === 0
    ) {
      return {
        tone: 'unavailable',
        heading: 'FEED UNAVAILABLE',
        message:
          'Marine sea-state model telemetry is currently unavailable. Verify ferry advisories directly with PCG Northern Mindanao.',
      };
    }
    return {
      tone: 'info',
      heading: 'NO DATA REPORTED',
      message: 'No marine sea-state guidance currently reported.',
    };
  }

  const quiet = buildQuietIslandStatus(telemetry);
  if (quiet.isAllClear) {
    return {
      tone: 'clear',
      heading: 'ALL CLEAR',
      message: quiet.detail,
    };
  }
  return {
    tone: 'unavailable',
    heading: 'FEED UNAVAILABLE',
    message:
      quiet.tone === 'partial' ? quiet.detail : 'Awaiting live telemetry bulletins.',
  };
}

export function deriveFeedConnectivity(
  telemetry: TwinTelemetryState,
  datasetsError: string | null,
  _datasetsLoading: boolean,
): FeedConnectivity {
  if (datasetsError) {
    return { label: 'OFFLINE', tone: 'offline' };
  }

  const envs = [
    telemetry.quakes,
    telemetry.weather,
    telemetry.thermal,
    telemetry.volcano,
    telemetry.marine,
  ].filter((env): env is NonNullable<typeof env> => env !== null);

  if (envs.length === 0) {
    return { label: 'SYNCING', tone: 'syncing' };
  }

  const statuses = envs.map((env) => env.status);
  if (statuses.every((s) => s === 'unavailable')) {
    return { label: 'OFFLINE', tone: 'offline' };
  }
  // Never hide stale or partial outages behind FALLBACK or LIVE.
  if (statuses.includes('stale')) {
    return { label: 'STALE', tone: 'stale' };
  }
  if (statuses.includes('unavailable')) {
    return { label: 'DEGRADED', tone: 'degraded' };
  }
  if (statuses.includes('fallback')) {
    return { label: 'FALLBACK', tone: 'fallback' };
  }
  if (statuses.includes('live')) {
    return { label: 'LIVE', tone: 'live' };
  }
  return { label: 'OFFLINE', tone: 'offline' };
}
