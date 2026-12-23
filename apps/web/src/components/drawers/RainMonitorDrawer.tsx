import {
  AGENCY_LINKS,
  buildRainMonitorFromCurrentPoints,
  buildSimulatedRainMonitor,
  getDisclaimer,
  PAGASA_RAIN_THRESHOLDS,
  type MunicipalityRainStatus,
  type RainAccumulationWatchLevel,
  type RainAdvisoryLevel,
  type RainHourlyPoint,
  type RainMonitorSummary,
} from '@lantaw/core';
import {
  AlertTriangle,
  CloudRain,
  Droplets,
  ExternalLink,
  MapPin,
  Radar,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { triggerTelemetryRefresh } from '../../hooks/useTelemetryFeeds';
import { formatPhtTimestamp } from '../../lib/telemetryFormat';
import { getUiCopy, type UiCopy } from '../../lib/uiCopy';
import { useTwinStore } from '../../state/useTwinStore';

type PreviewMode = 'live' | 'yellow' | 'orange' | 'red';

const ADVISORY_CARD_STYLES: Record<
  RainAdvisoryLevel,
  {
    border: string;
    bg: string;
    accent: string;
    badge: string;
    dot: string;
  }
> = {
  dry: {
    border: 'border-[rgba(0,230,118,0.34)]',
    bg: 'bg-[rgba(0,230,118,0.06)]',
    accent: 'text-[#00e676]',
    badge: 'border-[rgba(0,230,118,0.4)] bg-[rgba(0,230,118,0.12)] text-[#00e676]',
    dot: 'bg-[#00e676]',
  },
  light: {
    border: 'border-[rgba(0,229,255,0.4)]',
    bg: 'bg-[rgba(0,229,255,0.08)]',
    accent: 'text-[#00e5ff]',
    badge: 'border-[rgba(0,229,255,0.42)] bg-[rgba(0,229,255,0.14)] text-[#80f2ff]',
    dot: 'bg-[#00e5ff]',
  },
  yellow: {
    border: 'border-[rgba(250,204,21,0.55)]',
    bg: 'bg-[rgba(250,204,21,0.1)]',
    accent: 'text-[#facc15]',
    badge: 'border-[rgba(250,204,21,0.52)] bg-[rgba(250,204,21,0.18)] text-[#fde047]',
    dot: 'bg-[#facc15]',
  },
  orange: {
    border: 'border-[rgba(255,149,0,0.62)]',
    bg: 'bg-[rgba(255,149,0,0.12)]',
    accent: 'text-[#ff9500]',
    badge: 'border-[rgba(255,149,0,0.58)] bg-[rgba(255,149,0,0.2)] text-[#ffb347]',
    dot: 'bg-[#ff9500]',
  },
  red: {
    border: 'border-[rgba(255,61,61,0.68)]',
    bg: 'bg-[rgba(255,61,61,0.14)]',
    accent: 'text-[#ff5252]',
    badge: 'border-[rgba(255,61,61,0.65)] bg-[rgba(255,61,61,0.22)] text-[#ff8a80]',
    dot: 'bg-[#ff3d3d]',
  },
};

const WATCH_BADGE_STYLES: Record<RainAccumulationWatchLevel, string> = {
  normal: 'border-[rgba(0,230,118,0.34)] bg-[rgba(0,230,118,0.1)] text-[#00e676]',
  watch: 'border-[rgba(250,204,21,0.46)] bg-[rgba(250,204,21,0.14)] text-[#fde047]',
  high: 'border-[rgba(255,61,61,0.56)] bg-[rgba(255,61,61,0.18)] text-[#ff6b6b]',
};

function getLevelMeta(level: RainAdvisoryLevel, copy: UiCopy['rain']) {
  switch (level) {
    case 'red':
      return { label: copy.levelRedLabel, guidance: copy.levelRedGuidance };
    case 'orange':
      return { label: copy.levelOrangeLabel, guidance: copy.levelOrangeGuidance };
    case 'yellow':
      return { label: copy.levelYellowLabel, guidance: copy.levelYellowGuidance };
    case 'light':
      return { label: copy.levelLightLabel, guidance: copy.levelLightGuidance };
    default:
      return { label: copy.levelDryLabel, guidance: copy.levelDryGuidance };
  }
}

function getWatchMeta(level: RainAccumulationWatchLevel, copy: UiCopy['rain']) {
  switch (level) {
    case 'high':
      return { label: copy.watchHigh, note: copy.watchHighNote };
    case 'watch':
      return { label: copy.watchElevated, note: copy.watchElevatedNote };
    default:
      return { label: copy.watchNormal, note: copy.watchNormalNote };
  }
}

function formatShortHour(isoLike: string): string {
  const match = /T(\d{2}:\d{2})/.exec(isoLike);
  if (match) return `${match[1]} PHT`;
  return formatPhtTimestamp(isoLike) ?? isoLike;
}

function barColorForRate(mmH: number, isForecast: boolean): string {
  if (mmH >= PAGASA_RAIN_THRESHOLDS.RED_MIN_MMH) {
    return isForecast ? 'rgba(255, 61, 61, 0.72)' : '#ff3d3d';
  }
  if (mmH >= PAGASA_RAIN_THRESHOLDS.ORANGE_MIN_MMH) {
    return isForecast ? 'rgba(255, 149, 0, 0.72)' : '#ff9500';
  }
  if (mmH >= PAGASA_RAIN_THRESHOLDS.YELLOW_MIN_MMH) {
    return isForecast ? 'rgba(250, 204, 21, 0.72)' : '#facc15';
  }
  if (mmH >= PAGASA_RAIN_THRESHOLDS.LIGHT_MIN_MMH) {
    return isForecast ? 'rgba(0, 229, 255, 0.56)' : '#00e5ff';
  }
  return isForecast ? 'rgba(155, 151, 142, 0.22)' : 'rgba(155, 151, 142, 0.34)';
}

function RainTimelineChart({
  hourly,
  copy,
}: {
  hourly: readonly RainHourlyPoint[];
  copy: UiCopy['rain'];
}) {
  if (hourly.length === 0) return null;

  const width = 304;
  const height = 84;
  const padTop = 8;
  const padBottom = 16;
  const plotH = height - padTop - padBottom;

  const maxData = Math.max(
    10,
    ...hourly.map((pt) => pt.rainMmH),
  );
  // Keep chart scaled cleanly to at least 16 mm/h so Yellow (7.5) & Orange (15) guides are legible.
  const yMax = Math.max(16, Math.ceil(maxData / 5) * 5);

  const firstForecastIdx = hourly.findIndex((pt) => pt.isForecast);
  const barStep = width / hourly.length;
  const barW = Math.max(2.5, barStep - 1.4);

  const yFor = (mm: number) => padTop + plotH - Math.min(1, mm / yMax) * plotH;

  const thresholdGuides = [
    { mm: PAGASA_RAIN_THRESHOLDS.YELLOW_MIN_MMH, color: 'rgba(250, 204, 21, 0.45)', label: '7.5' },
    { mm: PAGASA_RAIN_THRESHOLDS.ORANGE_MIN_MMH, color: 'rgba(255, 149, 0, 0.45)', label: '15' },
    { mm: PAGASA_RAIN_THRESHOLDS.RED_MIN_MMH, color: 'rgba(255, 61, 61, 0.5)', label: '30' },
  ].filter((guide) => guide.mm <= yMax);

  const nowX =
    firstForecastIdx > 0 ? firstForecastIdx * barStep : width / 2;

  return (
    <div className="space-y-1">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[88px] w-full overflow-visible"
        role="img"
        aria-label={copy.timelineHeading}
      >
        {/* PAGASA threshold reference lines */}
        {thresholdGuides.map((guide) => {
          const y = yFor(guide.mm);
          return (
            <g key={guide.label}>
              <line
                x1={0}
                x2={width}
                y1={y}
                y2={y}
                stroke={guide.color}
                strokeWidth="0.75"
                strokeDasharray="2.5 2.5"
              />
              <text
                x={width - 2}
                y={y - 2}
                textAnchor="end"
                fill={guide.color}
                fontSize="7"
                fontFamily="monospace"
              >
                {guide.label}
              </text>
            </g>
          );
        })}

        {/* Baseline */}
        <line
          x1={0}
          x2={width}
          y1={padTop + plotH}
          y2={padTop + plotH}
          stroke="rgba(245, 240, 224, 0.16)"
          strokeWidth="0.8"
        />

        {/* Hourly precipitation bars */}
        {hourly.map((pt, idx) => {
          const barH = Math.max(
            pt.rainMmH > 0 ? 2 : 1,
            (Math.min(pt.rainMmH, yMax) / yMax) * plotH,
          );
          const x = idx * barStep + 0.5;
          const y = padTop + plotH - barH;
          return (
            <rect
              key={`${pt.time}-${idx}`}
              x={x}
              y={y}
              width={barW}
              height={barH}
              rx={1}
              fill={barColorForRate(pt.rainMmH, pt.isForecast)}
            >
              <title>
                {`${formatShortHour(pt.time)} · ${pt.rainMmH.toFixed(1)} mm/h${pt.probPct !== null ? ` (${pt.probPct}%)` : ''}`}
              </title>
            </rect>
          );
        })}

        {/* NOW vertical divider */}
        <line
          x1={nowX}
          x2={nowX}
          y1={padTop - 2}
          y2={padTop + plotH + 2}
          stroke="#d4af37"
          strokeWidth="1"
          strokeDasharray="2 2"
        />

        {/* Axis labels */}
        <text
          x={2}
          y={height - 3}
          fill="#9b978e"
          fontSize="7.5"
          fontFamily="monospace"
        >
          {copy.timelinePastLabel}
        </text>
        <text
          x={nowX}
          y={height - 3}
          textAnchor="middle"
          fill="#f0d060"
          fontSize="7.5"
          fontWeight="600"
          fontFamily="monospace"
        >
          {copy.timelineNowLabel}
        </text>
        <text
          x={width - 2}
          y={height - 3}
          textAnchor="end"
          fill="#80f2ff"
          fontSize="7.5"
          fontFamily="monospace"
        >
          {copy.timelineForecastLabel}
        </text>
      </svg>
    </div>
  );
}

export function RainMonitorDrawer() {
  const {
    telemetry,
    activeLayers,
    toggleLayer,
    mapControllerRef,
    lang,
  } = useTwinStore();
  const copy = getUiCopy(lang).rain;
  const [previewMode, setPreviewMode] = useState<PreviewMode>('live');

  const weatherEnv = telemetry.weather;
  const liveAvailable =
    weatherEnv !== null &&
    weatherEnv.status !== 'unavailable' &&
    weatherEnv.data.points.length > 0;

  const liveMonitor: RainMonitorSummary | null = useMemo(() => {
    if (!liveAvailable || !weatherEnv) return null;
    return (
      weatherEnv.data.rainMonitor ??
      buildRainMonitorFromCurrentPoints(weatherEnv.data.points)
    );
  }, [liveAvailable, weatherEnv]);

  const activeMonitor: RainMonitorSummary | null = useMemo(() => {
    if (previewMode !== 'live') {
      return buildSimulatedRainMonitor(previewMode);
    }
    return liveMonitor;
  }, [liveMonitor, previewMode]);

  const sortedMunicipalities: MunicipalityRainStatus[] = useMemo(() => {
    if (!activeMonitor) return [];
    return [...activeMonitor.municipalities].sort((a, b) => {
      if (b.currentMmH !== a.currentMmH) return b.currentMmH - a.currentMmH;
      if (b.past24hMm !== a.past24hMm) return b.past24hMm - a.past24hMm;
      return 0;
    });
  }, [activeMonitor]);

  const radarOn = activeLayers.has('weather_rain');

  const handleFlyToMunicipality = (station: MunicipalityRainStatus) => {
    const isOffshoreIslet =
      station.id === 'mantigue' || station.id === 'white_island';
    mapControllerRef.current?.flyTo({
      lat: station.lat,
      lng: station.lng,
      zoom: isOffshoreIslet ? 14.5 : station.id === 'mahinog' ? 13.4 : 13.0,
      pitch: isOffshoreIslet ? 50 : 54,
      bearing:
        station.id === 'mahinog'
          ? -105
          : station.id === 'mantigue'
            ? -45
            : station.id === 'white_island'
              ? 20
              : -20,
    });
  };

  const advisoryStyle = activeMonitor
    ? ADVISORY_CARD_STYLES[activeMonitor.advisoryLevel]
    : ADVISORY_CARD_STYLES.dry;
  const levelMeta = activeMonitor
    ? getLevelMeta(activeMonitor.advisoryLevel, copy)
    : null;
  const watchMeta = activeMonitor
    ? getWatchMeta(activeMonitor.accumulationWatch, copy)
    : null;

  return (
    <div className="space-y-3">
      {/* Simulation preview warning banner */}
      {previewMode !== 'live' && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-[#ff9500] bg-[rgba(48,22,4,0.9)] px-2.5 py-1.5 text-[9.5px] font-semibold text-[#ffd180]"
        >
          <span className="font-mono-hud tracking-[0.08em]">
            {copy.simulatedBanner}
          </span>
          <button
            type="button"
            onClick={() => setPreviewMode('live')}
            className="font-mono-hud inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-[rgba(255,149,0,0.55)] bg-[rgba(255,149,0,0.18)] px-1.5 py-0.5 text-[8.5px] text-[#fff3e0] transition-colors hover:bg-[rgba(255,149,0,0.3)]"
          >
            <X className="h-2.5 w-2.5" />
            <span>{copy.simulatedExit}</span>
          </button>
        </div>
      )}

      {/* Primary PAGASA-scale Rain Advisory Card */}
      {activeMonitor && levelMeta ? (
        <section
          className={`space-y-2.5 rounded-lg border p-3 ${advisoryStyle.border} ${advisoryStyle.bg}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${advisoryStyle.dot} ${
                    activeMonitor.advisoryLevel === 'yellow' ||
                    activeMonitor.advisoryLevel === 'orange' ||
                    activeMonitor.advisoryLevel === 'red'
                      ? 'lantaw-live-dot'
                      : ''
                  }`}
                  aria-hidden="true"
                />
                <span
                  className={`font-mono-hud text-[10.5px] font-bold tracking-[0.12em] ${advisoryStyle.accent}`}
                >
                  {levelMeta.label}
                </span>
              </div>
              <span className="font-mono-hud inline-block rounded border border-[rgba(245,240,224,0.18)] bg-[rgba(4,4,10,0.5)] px-1.5 py-0.5 text-[8px] font-semibold tracking-[0.1em] text-[#e8e6e0]/85">
                {activeMonitor.isSimulated
                  ? 'SIMULATION · NOT LIVE'
                  : copy.modelDerivedBadge}
              </span>
            </div>

            <div className="shrink-0 text-right">
              <div
                className={`font-mono-hud text-[18px] font-bold leading-none ${advisoryStyle.accent}`}
              >
                {activeMonitor.currentMaxMmH.toFixed(1)}
              </div>
              <div className="font-mono-hud mt-0.5 text-[8px] tracking-[0.12em] text-[#9b978e]">
                mm/h PEAK
              </div>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-[#e8e6e0]/90">
            {levelMeta.guidance}
          </p>

          {/* Action row: Radar toggle + Refresh */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[rgba(245,240,224,0.1)] pt-2">
            <button
              type="button"
              onClick={() => toggleLayer('weather_rain')}
              aria-pressed={radarOn}
              className={`font-mono-hud inline-flex cursor-pointer items-center gap-1.5 rounded border px-2 py-1 text-[8.5px] font-semibold tracking-[0.1em] transition-colors ${
                radarOn
                  ? 'border-[#00e5ff] bg-[rgba(0,229,255,0.18)] text-[#80f2ff]'
                  : 'border-[rgba(212,175,55,0.34)] bg-[rgba(4,4,10,0.45)] text-[#f0d060] hover:border-[#f0d060]'
              }`}
            >
              <Radar className="h-3 w-3" />
              <span>{radarOn ? copy.radarToggleOn : copy.radarToggleOff}</span>
            </button>

            <button
              type="button"
              onClick={triggerTelemetryRefresh}
              className="font-mono-hud inline-flex cursor-pointer items-center gap-1 rounded border border-[rgba(245,240,224,0.16)] bg-[rgba(4,4,10,0.45)] px-2 py-1 text-[8.5px] font-semibold tracking-[0.1em] text-[#e8e6e0] transition-colors hover:border-[#d4af37] hover:text-[#f0d060]"
            >
              <RefreshCw className="h-2.5 w-2.5" />
              <span>{copy.refreshLabel}</span>
            </button>
          </div>
        </section>
      ) : (
        <section className="space-y-2 rounded-lg border border-[rgba(255,149,0,0.4)] bg-[rgba(255,149,0,0.08)] p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[#ffb347]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span className="font-mono-hud text-[9.5px] font-semibold tracking-[0.12em]">
                {copy.unavailableTitle}
              </span>
            </div>
            <button
              type="button"
              onClick={triggerTelemetryRefresh}
              className="font-mono-hud inline-flex cursor-pointer items-center gap-1 rounded border border-[rgba(212,175,55,0.34)] px-1.5 py-0.5 text-[8.5px] text-[#f0d060]"
            >
              <RefreshCw className="h-2.5 w-2.5" />
              <span>{copy.refreshLabel}</span>
            </button>
          </div>
          <p className="text-[11px] leading-relaxed text-[#e8e6e0]/85">
            {copy.unavailableBody}
          </p>
        </section>
      )}

      {/* Accumulation & Flash-Flood / Landslide Watch */}
      {activeMonitor && watchMeta && (
        <section className="space-y-2 rounded-lg border border-[rgba(212,175,55,0.22)] bg-[rgba(4,4,10,0.52)] p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[#f0d060]">
              <Droplets className="h-3.5 w-3.5 shrink-0 text-[#00e5ff]" />
              <span className="font-mono-hud text-[9px] font-semibold tracking-[0.14em]">
                {copy.accumulationHeading}
              </span>
            </div>
            <span
              className={`font-mono-hud rounded border px-1.5 py-0.5 text-[8px] font-semibold tracking-[0.08em] ${WATCH_BADGE_STYLES[activeMonitor.accumulationWatch]}`}
            >
              {watchMeta.label}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-1">
            {[
              { label: copy.past1hLabel, val: activeMonitor.totals.past1hMm },
              { label: copy.past3hLabel, val: activeMonitor.totals.past3hMm },
              { label: copy.past6hLabel, val: activeMonitor.totals.past6hMm },
              { label: copy.past24hLabel, val: activeMonitor.totals.past24hMm },
              {
                label: copy.next24hLabel,
                val: activeMonitor.totals.next24hMm,
                forecast: true,
              },
            ].map((tile) => (
              <div
                key={tile.label}
                className="rounded border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.62)] px-1 py-1.5 text-center"
              >
                <div className="font-mono-hud text-[7px] tracking-[0.08em] text-[#9b978e]">
                  {tile.label}
                </div>
                <div
                  className={`font-mono-hud mt-0.5 text-[10.5px] font-semibold ${
                    tile.forecast ? 'text-[#80f2ff]' : 'text-[#f5f0e0]'
                  }`}
                >
                  {tile.val.toFixed(1)}
                </div>
                <div className="font-mono-hud text-[6.5px] text-[#9b978e]/80">
                  mm
                </div>
              </div>
            ))}
          </div>

          <p className="text-[10.5px] leading-snug text-[#e8e6e0]/80">
            {watchMeta.note}
          </p>
        </section>
      )}

      {/* 48-Hour Rain Timeline */}
      {activeMonitor && activeMonitor.hourly.length > 0 && (
        <section className="space-y-2 rounded-lg border border-[rgba(212,175,55,0.2)] bg-[rgba(4,4,10,0.52)] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-hud text-[9px] font-semibold tracking-[0.14em] text-[#f0d060]">
              {copy.timelineHeading}
            </span>
          </div>

          <RainTimelineChart hourly={activeMonitor.hourly} copy={copy} />

          <div className="flex items-center justify-between gap-2 border-t border-[rgba(245,240,224,0.08)] pt-1.5 text-[10px] text-[#9b978e]">
            {activeMonitor.peakForecastMmH > 0 && activeMonitor.peakForecastTime ? (
              <span>
                {copy.peakForecastPrefix}{' '}
                <strong className="font-mono-hud text-[#80f2ff]">
                  {activeMonitor.peakForecastMmH.toFixed(1)} mm/h
                </strong>{' '}
                ({formatShortHour(activeMonitor.peakForecastTime)})
              </span>
            ) : (
              <span>{copy.noForecastPeak}</span>
            )}
            <span className="font-mono-hud text-[8px] text-[#9b978e]/80">
              mm/h
            </span>
          </div>
        </section>
      )}

      {/* 5-Municipality Live Rain Monitor */}
      {sortedMunicipalities.length > 0 && (
        <section className="space-y-1.5 rounded-lg border border-[rgba(212,175,55,0.2)] bg-[rgba(4,4,10,0.52)] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-hud text-[9px] font-semibold tracking-[0.14em] text-[#f0d060]">
              {copy.municipalitiesHeading}
            </span>
            <CloudRain className="h-3.5 w-3.5 text-[#00e5ff]" />
          </div>

          <div className="space-y-1.5">
            {sortedMunicipalities.map((station) => {
              const stStyle = ADVISORY_CARD_STYLES[station.advisoryLevel];
              return (
                <button
                  key={station.id}
                  type="button"
                  onClick={() => handleFlyToMunicipality(station)}
                  title={copy.municipalityFlyHint}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.62)] px-2.5 py-2 text-left transition-colors hover:border-[rgba(212,175,55,0.46)] hover:bg-[rgba(212,175,55,0.07)]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${stStyle.dot}`}
                        aria-hidden="true"
                      />
                      <span className="truncate text-[11.5px] font-semibold text-[#f5f0e0]">
                        {station.name}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[9.5px] text-[#9b978e]">
                      <MapPin className="h-2.5 w-2.5 shrink-0 text-[#d4af37]/70" />
                      <span className="truncate">{station.basinHint}</span>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <div className={`font-mono-hud text-[11px] font-semibold ${stStyle.accent}`}>
                      {station.currentMmH.toFixed(1)} mm/h
                    </div>
                    <div className="font-mono-hud text-[8.5px] text-[#9b978e]">
                      3h {station.past3hMm.toFixed(0)} · 24h {station.past24hMm.toFixed(0)} mm
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* PAGASA Scale Legend + Preview Toggle */}
      <section className="space-y-2 rounded-lg border border-[rgba(245,240,224,0.12)] bg-[rgba(4,4,10,0.48)] p-3">
        <div className="font-mono-hud text-[8.5px] font-semibold tracking-[0.14em] text-[#9b978e]">
          {copy.thresholdLegendHeading}
        </div>
        <div className="grid grid-cols-3 gap-1.5 font-mono-hud text-[8.5px]">
          <div className="rounded border border-[rgba(250,204,21,0.4)] bg-[rgba(250,204,21,0.1)] px-1.5 py-1 text-center text-[#fde047]">
            <div className="font-bold">YELLOW</div>
            <div className="text-[7.5px] opacity-85">7.5–15 mm/h</div>
          </div>
          <div className="rounded border border-[rgba(255,149,0,0.45)] bg-[rgba(255,149,0,0.12)] px-1.5 py-1 text-center text-[#ffb347]">
            <div className="font-bold">ORANGE</div>
            <div className="text-[7.5px] opacity-85">15–30 mm/h</div>
          </div>
          <div className="rounded border border-[rgba(255,61,61,0.5)] bg-[rgba(255,61,61,0.14)] px-1.5 py-1 text-center text-[#ff8a80]">
            <div className="font-bold">RED</div>
            <div className="text-[7.5px] opacity-85">≥ 30 mm/h</div>
          </div>
        </div>

        {/* Preview Advisory Tiers selector */}
        <div className="border-t border-[rgba(245,240,224,0.08)] pt-2">
          <div className="font-mono-hud mb-1.5 text-[8px] font-semibold tracking-[0.14em] text-[#9b978e]">
            {copy.previewHeading}
          </div>
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: 'live', label: copy.previewLive },
                { id: 'yellow', label: 'YELLOW' },
                { id: 'orange', label: 'ORANGE' },
                { id: 'red', label: 'RED' },
              ] as const
            ).map((opt) => {
              const active = previewMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPreviewMode(opt.id)}
                  className={`font-mono-hud cursor-pointer rounded border px-1.5 py-1 text-[8px] font-semibold tracking-[0.08em] transition-colors ${
                    active
                      ? 'border-[#d4af37] bg-[rgba(212,175,55,0.22)] text-[#f0d060]'
                      : 'border-[rgba(245,240,224,0.12)] text-[#9b978e] hover:border-[rgba(212,175,55,0.36)] hover:text-[#f5f0e0]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Official PAGASA verification links */}
      <section className="space-y-1.5 rounded-lg border border-[rgba(212,175,55,0.22)] bg-[rgba(4,4,10,0.48)] p-3">
        <div className="flex items-center gap-1.5 text-[#f0d060]">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          <span className="font-mono-hud text-[9px] font-semibold tracking-[0.14em]">
            {copy.officialLinksHeading}
          </span>
        </div>

        <div className="space-y-1">
          {[
            {
              label: copy.pagasaMindanaoLabel,
              href: AGENCY_LINKS.PAGASA_MINDANAO_PRSD,
            },
            {
              label: copy.pagasaRainfallLabel,
              href: AGENCY_LINKS.PAGASA_RAINFALL,
            },
          ].map((link) => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-2 rounded border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.58)] px-2.5 py-1.5 text-[10.5px] text-[#e8e6e0] transition-colors hover:border-[rgba(212,175,55,0.45)] hover:text-[#f0d060]"
            >
              <span className="truncate">{link.label}</span>
              <span className="font-mono-hud inline-flex shrink-0 items-center gap-1 text-[8.5px] text-[#f0d060]">
                {copy.openLabel}
                <ExternalLink className="h-2.5 w-2.5" />
              </span>
            </a>
          ))}
        </div>

        {weatherEnv?.fetchedAt && (
          <div className="font-mono-hud pt-1 text-[8.5px] text-[#9b978e]">
            {copy.updatedPrefix} {formatPhtTimestamp(weatherEnv.fetchedAt)}
          </div>
        )}
      </section>

      <div className="rounded-lg border border-[rgba(245,240,224,0.08)] bg-[rgba(4,4,10,0.42)] p-2.5 text-[10px] leading-relaxed text-[#9b978e]">
        {getDisclaimer(lang)}
      </div>
    </div>
  );
}
