import {
  classifyPagasaRainRate,
  type RainAdvisoryLevel,
} from '@lantaw/core';
import { useEffect, useState } from 'react';
import {
  deriveFeedConnectivity,
  formatVolcanoBadge,
  type FeedConnectivity,
} from '../lib/telemetryFormat';
import { getUiCopy } from '../lib/uiCopy';
import { useTwinStore } from '../state/useTwinStore';

const PHT_FORMATTER = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function formatPhtClock(date: Date): string {
  return PHT_FORMATTER.format(date);
}

const CONNECTIVITY_STYLE: Record<FeedConnectivity['tone'], { text: string; dot: string }> = {
  live: { text: 'text-[#00e676]', dot: 'bg-[#00e676] lantaw-live-dot' },
  degraded: { text: 'text-[#ff9500]', dot: 'bg-[#ff9500]' },
  fallback: { text: 'text-[#00e5ff]', dot: 'bg-[#00e5ff]' },
  stale: { text: 'text-[#f0d060]', dot: 'bg-[#f0d060]' },
  syncing: { text: 'text-[#f0d060]', dot: 'bg-[#f0d060]' },
  offline: { text: 'text-[#ff3d3d]', dot: 'bg-[#ff3d3d]' },
};

function LantawEmblem() {
  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0 max-md:h-6 max-md:w-6"
    >
      <circle cx="18" cy="18" r="16" stroke="#d4af37" strokeOpacity="0.48" strokeWidth="1" />
      <circle
        cx="18"
        cy="18"
        r="12.5"
        stroke="#d4af37"
        strokeOpacity="0.2"
        strokeWidth="0.75"
        strokeDasharray="2 3"
      />
      <path
        d="M5.5 22.5C9.5 17 13.5 14 18 14C22.5 14 26.5 17 30.5 22.5"
        stroke="#f0d060"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M9.5 23.5L15.2 14.8L18 11L20.8 14.8L26.5 23.5H9.5Z"
        stroke="#d4af37"
        strokeWidth="1.25"
        strokeLinejoin="round"
        fill="rgba(212, 175, 55, 0.12)"
      />
      <line
        x1="15.2"
        y1="14.8"
        x2="20.8"
        y2="14.8"
        stroke="#f0d060"
        strokeWidth="0.9"
        strokeOpacity="0.8"
      />
      <circle cx="18" cy="9.2" r="1.6" fill="#00e5ff" />
      <line x1="7" y1="26" x2="29" y2="26" stroke="#d4af37" strokeOpacity="0.35" strokeWidth="0.9" />
    </svg>
  );
}

export function TopHudBar() {
  const {
    activeLayers,
    datasetsLoading,
    datasetsError,
    telemetry,
    setActiveDrawer,
    lang,
    setLang,
  } = useTwinStore();
  const copy = getUiCopy(lang);
  const [phtTime, setPhtTime] = useState<string>(() => formatPhtClock(new Date()));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPhtTime(formatPhtClock(new Date()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const volcanoBadge = formatVolcanoBadge(telemetry.volcano);
  let volcanoToneClass = 'text-[#ff9500] border-[rgba(255,149,0,0.34)]';
  let volcanoDotClass = 'bg-[#ff9500]';
  if (volcanoBadge.tone === 'nominal') {
    volcanoToneClass = 'text-[#00e676] border-[rgba(0,230,118,0.32)]';
    volcanoDotClass = 'bg-[#00e676]';
  } else if (volcanoBadge.tone === 'advisory') {
    volcanoToneClass = 'text-[#f0d060] border-[rgba(240,208,96,0.42)]';
    volcanoDotClass = 'bg-[#f0d060]';
  } else if (volcanoBadge.tone === 'alert') {
    volcanoToneClass = 'text-[#ff3d3d] border-[rgba(255,61,61,0.46)]';
    volcanoDotClass = 'bg-[#ff3d3d]';
  }

  const volcanoLabel = `HIBOK-HIBOK: ${volcanoBadge.text}`;
  const weatherEnv = telemetry.weather;
  const weatherSummary =
    weatherEnv &&
    weatherEnv.status !== 'unavailable' &&
    weatherEnv.data.points.length > 0
      ? weatherEnv.data.islandSummary
      : null;

  const rainLevel: RainAdvisoryLevel | null = weatherSummary
    ? (weatherEnv?.data.rainMonitor?.advisoryLevel ??
        classifyPagasaRainRate(weatherSummary.rainMmH))
    : null;

  let rainPillToneClass = 'text-[#9b978e] border-[rgba(245,240,224,0.18)]';
  let rainPillDotClass = 'bg-[#9b978e]';
  let rainPillShortText = copy.rain.pillUnavailable;
  if (rainLevel === 'dry') {
    rainPillToneClass = 'text-[#00e676] border-[rgba(0,230,118,0.3)]';
    rainPillDotClass = 'bg-[#00e676]';
    rainPillShortText = 'DRY';
  } else if (rainLevel === 'light') {
    rainPillToneClass = 'text-[#00e5ff] border-[rgba(0,229,255,0.38)]';
    rainPillDotClass = 'bg-[#00e5ff]';
    rainPillShortText = 'LIGHT';
  } else if (rainLevel === 'yellow') {
    rainPillToneClass = 'text-[#fde047] border-[rgba(250,204,21,0.55)]';
    rainPillDotClass = 'bg-[#facc15] lantaw-live-dot';
    rainPillShortText = 'YELLOW';
  } else if (rainLevel === 'orange') {
    rainPillToneClass = 'text-[#ffb347] border-[rgba(255,149,0,0.6)]';
    rainPillDotClass = 'bg-[#ff9500] lantaw-live-dot';
    rainPillShortText = 'ORANGE';
  } else if (rainLevel === 'red') {
    rainPillToneClass = 'text-[#ff6b6b] border-[rgba(255,61,61,0.68)]';
    rainPillDotClass = 'bg-[#ff3d3d] lantaw-live-dot';
    rainPillShortText = 'RED';
  }

  const connectivity = deriveFeedConnectivity(
    telemetry,
    datasetsError,
    datasetsLoading,
  );
  const statusStyle = CONNECTIVITY_STYLE[connectivity.tone];
  const statusText = `${copy.hud.statusPrefix} ${connectivity.label}`;

  return (
    <header className="pointer-events-none fixed left-3.5 right-3.5 top-3 z-30 flex items-start justify-between gap-3 max-md:left-2 max-md:right-2 max-md:top-2 max-md:flex-wrap max-md:items-center max-md:gap-1.5">
      {/* Top-left brand identity */}
      <div className="lantaw-glass pointer-events-auto flex items-center gap-3 rounded-lg px-3.5 py-2 max-md:gap-2 max-md:px-2.5 max-md:py-1.5">
        <LantawEmblem />
        <div className="flex flex-col leading-none">
          <div className="flex items-baseline gap-2.5">
            <h1 className="font-mono-hud text-[16px] font-semibold tracking-[0.28em] text-[#f5f0e0] max-md:text-[13px] max-md:tracking-[0.2em]">
              LANTAW
            </h1>
            <span className="font-mono-hud hidden text-[9px] font-medium tracking-[0.2em] text-[#d4af37] sm:inline">
              CAMIGUIN ISLAND AWARENESS TWIN
            </span>
          </div>
          <div className="font-mono-hud mt-1.5 hidden items-center gap-1.5 text-[8.5px] tracking-[0.14em] text-[#9b978e] lg:flex">
            <span>VOLCANIC</span>
            <span className="text-[#d4af37]/60">·</span>
            <span>FLOOD</span>
            <span className="text-[#d4af37]/60">·</span>
            <span>LANDSLIDE</span>
            <span className="text-[#d4af37]/60">·</span>
            <span>STORM SURGE</span>
            <span className="text-[#d4af37]/60">·</span>
            <span>SEISMIC</span>
            <span className="text-[#d4af37]/60">·</span>
            <span>EVACUATION</span>
          </div>
        </div>
      </div>

      {/* Top-right telemetry status strip */}
      <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2 max-md:gap-1.5">
        <div className="lantaw-glass font-mono-hud flex items-center gap-3 rounded-lg px-3 py-1.5 text-[10px] tracking-[0.1em] max-md:gap-2 max-md:px-2 max-md:py-1 max-md:text-[9px]">
          <span className="hidden text-[#e8e6e0] sm:inline">
            <span className="text-[#9b978e]">PHT </span>
            {phtTime}
          </span>
          <span className="hidden h-3 w-px bg-[rgba(212,175,55,0.24)] sm:inline" aria-hidden="true" />
          <span className={`inline-flex items-center gap-1.5 font-medium ${statusStyle.text}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`} aria-hidden="true" />
            {statusText}
          </span>
          <span className="hidden h-3 w-px bg-[rgba(212,175,55,0.24)] sm:inline" aria-hidden="true" />
          <span className="hidden font-medium text-[#00e5ff] sm:inline">
            {activeLayers.size} {copy.hud.layersLabel}
          </span>
        </div>

        <div
          role="group"
          aria-label={copy.hud.langToggleLabel}
          className="lantaw-glass font-mono-hud flex items-center gap-0.5 rounded-lg p-0.5 text-[10px] font-semibold tracking-[0.12em]"
        >
          {(['en', 'ceb'] as const).map((code) => {
            const active = lang === code;
            return (
              <button
                key={code}
                type="button"
                aria-pressed={active}
                onClick={() => setLang(code)}
                className={`cursor-pointer rounded-md border px-2 py-1 leading-none transition-colors ${
                  active
                    ? 'border-[#d4af37] bg-[rgba(212,175,55,0.22)] text-[#f0d060] shadow-[0_0_8px_rgba(212,175,55,0.18)]'
                    : 'border-transparent text-[#9b978e] hover:bg-[rgba(245,240,224,0.06)] hover:text-[#f5f0e0]'
                }`}
              >
                {code.toUpperCase()}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setActiveDrawer('alerts')}
          className={`lantaw-glass font-mono-hud inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-medium tracking-[0.09em] transition-colors hover:brightness-110 max-md:px-2 max-md:py-1 max-md:text-[9px] ${volcanoToneClass}`}
          title={
            volcanoBadge.tone === 'unavailable'
              ? `Mt. Hibok-Hibok status unavailable — open Live Alerts (I) or verify at ${volcanoBadge.href}`
              : `${telemetry.volcano?.data.summary ?? volcanoLabel} — click to open Live Alerts (I)`
          }
          aria-label={`${volcanoLabel}. Open live alerts drawer.`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${volcanoDotClass}`} aria-hidden="true" />
          <span>{volcanoLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveDrawer('rain')}
          className={`lantaw-glass font-mono-hud inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-medium tracking-[0.09em] transition-colors hover:brightness-110 max-md:px-2 max-md:py-1 max-md:text-[9px] ${rainPillToneClass}`}
          title={
            weatherSummary
              ? `Model-derived rain advisory (${rainPillShortText} · ${weatherSummary.rainMmH.toFixed(1)} mm/h) — click to open Rain Monitor`
              : 'Rain telemetry unavailable — click to open Rain Monitor'
          }
          aria-label={`${copy.rain.pillPrefix} ${rainPillShortText}. Open rain monitor drawer.`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${rainPillDotClass}`} aria-hidden="true" />
          <span>
            {copy.rain.pillPrefix} {rainPillShortText}
          </span>
          {weatherSummary && (
            <span className="hidden opacity-85 sm:inline">
              · {weatherSummary.rainMmH.toFixed(1)}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveDrawer('rain')}
          className="lantaw-glass font-mono-hud hidden cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10px] tracking-[0.08em] text-[#e8e6e0] transition-colors hover:border-[rgba(212,175,55,0.45)] lg:inline-flex"
          title={
            weatherSummary
              ? `${weatherSummary.condition}${weatherEnv?.status !== 'live' ? ` (${weatherEnv?.status.toUpperCase()})` : ''} — click to open Rain Monitor`
              : 'Weather telemetry unavailable — open Rain Monitor'
          }
        >
          <span className="text-[#9b978e]">WX</span>
          {weatherSummary ? (
            <>
              <span className="text-[#f5f0e0]">{Math.round(weatherSummary.temperatureC)}°C</span>
              <span className="text-[#d4af37]/50">·</span>
              <span className="text-[#66f5d6]">{Math.round(weatherSummary.windSpeedKmh)} km/h</span>
              <span className="text-[#d4af37]/50">·</span>
              <span className="text-[#00e5ff]">{weatherSummary.rainMmH.toFixed(1)} mm/h</span>
              {weatherEnv?.status === 'fallback' && (
                <span className="ml-0.5 text-[8px] text-[#00e5ff]/85">FB</span>
              )}
              {weatherEnv?.status === 'stale' && (
                <span className="ml-0.5 text-[8px] text-[#f0d060]">STALE</span>
              )}
            </>
          ) : (
            <span className="text-[#9b978e]">UNAV</span>
          )}
        </button>
      </div>
    </header>
  );
}
