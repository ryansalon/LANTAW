import { useEffect, useState } from 'react';
import { useTwinStore } from '../state/useTwinStore';

const PHT_FORMATTER = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function formatPhtClock(date: Date): string {
  return PHT_FORMATTER.format(date);
}

function LantawEmblem() {
  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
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
  const { activeLayers, datasetsLoading, datasetsError, telemetry } = useTwinStore();
  const [phtTime, setPhtTime] = useState<string>(() => formatPhtClock(new Date()));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPhtTime(formatPhtClock(new Date()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const volcanoEnv = telemetry.volcano;
  let volcanoLabel = 'HIBOK-HIBOK: SYNCING';
  let volcanoToneClass = 'text-[#9b978e] border-[rgba(245,240,224,0.14)]';
  let volcanoDotClass = 'bg-[#9b978e]';

  if (volcanoEnv) {
    const level = volcanoEnv.data.alertLevel;
    if (volcanoEnv.status === 'unavailable' || level === null) {
      volcanoLabel = 'HIBOK-HIBOK: UNAVAILABLE';
      volcanoToneClass = 'text-[#ff9500] border-[rgba(255,149,0,0.34)]';
      volcanoDotClass = 'bg-[#ff9500]';
    } else if (level === 0) {
      volcanoLabel = 'HIBOK-HIBOK: AL 0';
      volcanoToneClass = 'text-[#00e676] border-[rgba(0,230,118,0.32)]';
      volcanoDotClass = 'bg-[#00e676]';
    } else if (level === 1) {
      volcanoLabel = 'HIBOK-HIBOK: AL 1';
      volcanoToneClass = 'text-[#f0d060] border-[rgba(240,208,96,0.42)]';
      volcanoDotClass = 'bg-[#f0d060]';
    } else {
      volcanoLabel = `HIBOK-HIBOK: AL ${level}`;
      volcanoToneClass = 'text-[#ff3d3d] border-[rgba(255,61,61,0.46)]';
      volcanoDotClass = 'bg-[#ff3d3d]';
    }
  }

  const weatherSummary = telemetry.weather?.data.islandSummary;
  const statusText = datasetsError
    ? 'STATUS: DEGRADED'
    : datasetsLoading
      ? 'STATUS: SYNCING'
      : 'STATUS: LIVE';
  const statusColor = datasetsError
    ? 'text-[#ff3d3d]'
    : datasetsLoading
      ? 'text-[#f0d060]'
      : 'text-[#00e676]';
  const statusDot = datasetsError
    ? 'bg-[#ff3d3d]'
    : datasetsLoading
      ? 'bg-[#f0d060]'
      : 'bg-[#00e676] lantaw-live-dot';

  return (
    <header className="pointer-events-none fixed left-3.5 right-3.5 top-3 z-30 flex items-start justify-between gap-3">
      {/* Top-left brand identity */}
      <div className="lantaw-glass pointer-events-auto flex items-center gap-3 rounded-lg px-3.5 py-2">
        <LantawEmblem />
        <div className="flex flex-col leading-none">
          <div className="flex items-baseline gap-2.5">
            <h1 className="font-mono-hud text-[16px] font-semibold tracking-[0.28em] text-[#f5f0e0]">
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
      <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
        <div className="lantaw-glass font-mono-hud flex items-center gap-3 rounded-lg px-3 py-1.5 text-[10px] tracking-[0.1em]">
          <span className="text-[#e8e6e0]">
            <span className="text-[#9b978e]">PHT </span>
            {phtTime}
          </span>
          <span className="h-3 w-px bg-[rgba(212,175,55,0.24)]" aria-hidden="true" />
          <span className={`inline-flex items-center gap-1.5 font-medium ${statusColor}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${statusDot}`} aria-hidden="true" />
            {statusText}
          </span>
          <span className="h-3 w-px bg-[rgba(212,175,55,0.24)]" aria-hidden="true" />
          <span className="font-medium text-[#00e5ff]">{activeLayers.size} LAYERS</span>
        </div>

        <div
          className={`lantaw-glass font-mono-hud inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-medium tracking-[0.09em] ${volcanoToneClass}`}
          title={volcanoEnv?.data.summary ?? 'Awaiting DOST-PHIVOLCS status feed'}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${volcanoDotClass}`} aria-hidden="true" />
          <span>{volcanoLabel}</span>
        </div>

        <div
          className="lantaw-glass font-mono-hud hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10px] tracking-[0.08em] text-[#e8e6e0] xl:inline-flex"
          title={weatherSummary?.condition ?? 'Awaiting Open-Meteo weather summary'}
        >
          <span className="text-[#9b978e]">WX</span>
          {weatherSummary ? (
            <>
              <span className="text-[#f5f0e0]">{Math.round(weatherSummary.temperatureC)}°C</span>
              <span className="text-[#d4af37]/50">·</span>
              <span className="text-[#00e5ff]">{weatherSummary.rainMmH.toFixed(1)}mm/h</span>
            </>
          ) : (
            <span className="text-[#9b978e]">—</span>
          )}
        </div>
      </div>
    </header>
  );
}
