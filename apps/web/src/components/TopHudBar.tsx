import {
  classifyPagasaRainRate,
  isWithinCamiguinBounds,
  type RainAdvisoryLevel,
} from '@lantaw/core';
import { LocateFixed, Search } from 'lucide-react';
import { memo, useEffect, useState } from 'react';
import { formatVolcanoBadge } from '../lib/telemetryFormat';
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

const PhtClock = memo(function PhtClock() {
  const [phtTime, setPhtTime] = useState<string>(() => formatPhtClock(new Date()));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPhtTime(formatPhtClock(new Date()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <span className="hidden text-[#e8e6e0] lg:inline">
      <span className="text-[#9b978e]">PHT </span>
      {phtTime}
    </span>
  );
});

function LantawEmblem() {
  return (
    <svg
      width="32"
      height="32"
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

export const TopHudBar = memo(function TopHudBar() {
  const {
    telemetry,
    setActiveDrawer,
    setSelectedPin,
    setSelectedBoundaryId,
    mapControllerRef,
    lang,
    setLang,
  } = useTwinStore();
  const copy = getUiCopy(lang);
  const [locating, setLocating] = useState(false);
  const [gpsToast, setGpsToast] = useState<string | null>(null);

  useEffect(() => {
    if (!gpsToast) return;
    const timer = window.setTimeout(() => setGpsToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [gpsToast]);

  const handleQuickLocate = () => {
    setGpsToast(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsToast(copy.polish.gpsDenied);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        if (!isWithinCamiguinBounds({ lat, lng })) {
          setGpsToast(copy.polish.gpsOutOfCamiguin);
          return;
        }
        const elevationM = mapControllerRef.current?.queryElevation(lat, lng) ?? null;
        const slopeDeg = mapControllerRef.current?.querySlope(lat, lng) ?? null;
        setSelectedBoundaryId(null);
        setSelectedPin({ lat, lng, elevationM, slopeDeg });
        mapControllerRef.current?.flyTo({ lat, lng, zoom: 14.2, pitch: 52 });
        setActiveDrawer('pin');
      },
      () => {
        setLocating(false);
        setGpsToast(copy.polish.gpsDenied);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    );
  };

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

  return (
    <header className="pointer-events-none fixed left-3.5 right-3.5 top-3 z-30 flex items-center justify-between gap-2.5 max-md:left-2 max-md:right-2 max-md:top-2 max-md:flex-wrap max-md:gap-1.5">
      {/* Top-left brand identity */}
      <div className="lantaw-glass pointer-events-auto flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-1.5 max-md:gap-2 max-md:px-2.5 max-md:py-1">
        <LantawEmblem />
        <div className="flex flex-col leading-none">
          <div className="flex items-baseline gap-2">
            <h1 className="font-mono-hud text-[15px] font-semibold tracking-[0.26em] text-[#f5f0e0] max-md:text-[13px] max-md:tracking-[0.2em]">
              LANTAW
            </h1>
            <span className="font-mono-hud hidden text-[8.5px] font-medium tracking-[0.18em] text-[#d4af37] xl:inline">
              CAMIGUIN AWARENESS TWIN
            </span>
          </div>
          <div className="font-mono-hud mt-1 hidden items-center gap-1 text-[8px] tracking-[0.13em] text-[#9b978e] 2xl:flex">
            <span>VOLCANIC</span>
            <span className="text-[#d4af37]/60">·</span>
            <span>FLOOD</span>
            <span className="text-[#d4af37]/60">·</span>
            <span>LANDSLIDE</span>
            <span className="text-[#d4af37]/60">·</span>
            <span>SURGE</span>
            <span className="text-[#d4af37]/60">·</span>
            <span>EVACUATION</span>
          </div>
        </div>
      </div>

      {/* Top-center Quick Search + 1-tap GPS Locate */}
      <div className="pointer-events-auto relative hidden min-w-0 max-w-[330px] flex-1 md:flex">
        <div className="lantaw-glass flex w-full items-center gap-1 rounded-lg px-2 py-1 transition-colors hover:border-[rgba(212,175,55,0.44)]">
          <button
            type="button"
            onClick={() => setActiveDrawer('search')}
            aria-label={copy.polish.searchTriggerAria}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 bg-transparent py-0.5 text-left text-[11.5px] text-[#9b978e] transition-colors hover:text-[#f5f0e0]"
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-[#d4af37]" aria-hidden="true" />
            <span className="truncate">{copy.polish.searchTriggerPlaceholder}</span>
            <kbd className="font-mono-hud ml-auto hidden shrink-0 rounded border border-[rgba(212,175,55,0.28)] bg-[rgba(4,4,10,0.55)] px-1.5 py-0.5 text-[8px] tracking-[0.08em] text-[#d4af37] lg:inline">
              Ctrl+F
            </kbd>
          </button>
          <span className="h-4 w-px bg-[rgba(212,175,55,0.2)]" aria-hidden="true" />
          <button
            type="button"
            onClick={handleQuickLocate}
            disabled={locating}
            title={copy.polish.gpsLocateTitle}
            aria-label={copy.polish.gpsLocateTitle}
            className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[#00e5ff] transition-colors hover:bg-[rgba(0,229,255,0.14)] disabled:cursor-wait disabled:opacity-60"
          >
            <LocateFixed
              className={`h-3.5 w-3.5 ${locating ? 'animate-pulse' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>

        {gpsToast && (
          <div
            role="status"
            className="lantaw-glass-elevated lantaw-enter-up font-mono-hud absolute left-0 right-0 top-[calc(100%+6px)] rounded-lg border-[rgba(255,149,0,0.46)] px-2.5 py-1.5 text-[9.5px] text-[#ffd180]"
          >
            {gpsToast}
          </div>
        )}
      </div>

      {/* Top-right streamlined telemetry & language cluster */}
      <div className="pointer-events-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={() => setActiveDrawer('alerts')}
          className={`lantaw-glass font-mono-hud inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[9.5px] font-medium tracking-[0.08em] transition-colors hover:brightness-110 max-md:px-2 max-md:py-1 max-md:text-[9px] ${volcanoToneClass}`}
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

        {/* Unified Weather & Rain Advisory Pill */}
        <button
          type="button"
          onClick={() => setActiveDrawer('rain')}
          className={`lantaw-glass font-mono-hud inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[9.5px] font-medium tracking-[0.08em] transition-colors hover:brightness-110 max-md:px-2 max-md:py-1 max-md:text-[9px] ${rainPillToneClass}`}
          title={
            weatherSummary
              ? `${weatherSummary.condition} · ${weatherSummary.rainMmH.toFixed(1)} mm/h · ${Math.round(weatherSummary.temperatureC)}°C · ${Math.round(weatherSummary.windSpeedKmh)} km/h — click to open Rain Monitor`
              : 'Rain & weather telemetry unavailable — click to open Rain Monitor'
          }
          aria-label={`${copy.rain.pillPrefix} ${rainPillShortText}. Open rain monitor drawer.`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${rainPillDotClass}`} aria-hidden="true" />
          <span>
            {copy.rain.pillPrefix} {rainPillShortText}
          </span>
          {weatherSummary && (
            <>
              <span className="hidden text-[#d4af37]/50 sm:inline">·</span>
              <span className="hidden text-[#f5f0e0] sm:inline">
                {Math.round(weatherSummary.temperatureC)}°C
              </span>
              <span className="hidden text-[#d4af37]/50 xl:inline">·</span>
              <span className="hidden text-[#66f5d6] xl:inline">
                {Math.round(weatherSummary.windSpeedKmh)} km/h
              </span>
              {weatherSummary.rainMmH > 0 && (
                <>
                  <span className="hidden text-[#d4af37]/50 lg:inline">·</span>
                  <span className="hidden lg:inline">
                    {weatherSummary.rainMmH.toFixed(1)} mm/h
                  </span>
                </>
              )}
            </>
          )}
        </button>

        {/* Compact Clock + EN|CEB toggle */}
        <div className="lantaw-glass font-mono-hud flex items-center gap-1.5 rounded-lg px-2 py-1 text-[9.5px] tracking-[0.1em]">
          <PhtClock />
          <span className="hidden h-3 w-px bg-[rgba(212,175,55,0.24)] lg:inline" aria-hidden="true" />
          <div
            role="group"
            aria-label={copy.hud.langToggleLabel}
            className="flex items-center gap-0.5 font-semibold"
          >
            {(['en', 'ceb'] as const).map((code) => {
              const active = lang === code;
              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLang(code)}
                  className={`cursor-pointer rounded border px-1.5 py-0.5 leading-none transition-colors ${
                    active
                      ? 'border-[#d4af37] bg-[rgba(212,175,55,0.22)] text-[#f0d060]'
                      : 'border-transparent text-[#9b978e] hover:bg-[rgba(245,240,224,0.06)] hover:text-[#f5f0e0]'
                  }`}
                >
                  {code.toUpperCase()}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </header>
  );
});
