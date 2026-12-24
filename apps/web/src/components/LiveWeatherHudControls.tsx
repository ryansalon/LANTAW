import { AGENCY_LINKS, CAMIGUIN_CENTER } from '@lantaw/core';
import {
  ChevronDown,
  ChevronUp,
  CloudRain,
  ExternalLink,
  Flame,
  Pause,
  Play,
  Wind,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { getUiCopy } from '../lib/uiCopy';
import {
  bearingToCompass,
  classifyPagasaRainVisual,
  classifyPagasaWind,
  detectPhilippineWindRegime,
  formatRadarTimePht,
  interpolateWindAt,
  NASA_FIRMS_CAMIGUIN_URL,
} from '../lib/weatherVisuals';
import { useTwinStore } from '../state/useTwinStore';

function formatRelativeRadarOffset(frameTimeSec: number, latestTimeSec: number, nowLabel: string): string {
  const diffMin = Math.round((latestTimeSec - frameTimeSec) / 60);
  if (diffMin <= 0) return nowLabel;
  if (diffMin < 60) return `-${diffMin}m`;
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return mins > 0 ? `-${hrs}h${mins}m` : `-${hrs}h`;
}

export function LiveWeatherHudControls() {
  const {
    activeLayers,
    telemetry,
    lang,
    rainRadarPlaying,
    setRainRadarPlaying,
    rainRadarFrames,
    rainRadarIndex,
    setRainRadarIndex,
    rainRadarStatus,
    thermalDemoMode,
    setThermalDemoMode,
    setActiveDrawer,
  } = useTwinStore();

  const [collapsed, setCollapsed] = useState(false);

  const copy = getUiCopy(lang).weatherHud;
  const rainOn = activeLayers.has('weather_rain');
  const windOn = activeLayers.has('weather_wind');
  const thermalOn = activeLayers.has('thermal');

  const weatherAvailable =
    telemetry.weather !== null &&
    telemetry.weather.status !== 'unavailable' &&
    telemetry.weather.data.points.length > 0;

  const rainMmH = weatherAvailable ? telemetry.weather!.data.islandSummary.rainMmH : null;

  const meanWind = useMemo(() => {
    if (!weatherAvailable) return null;
    const pts = telemetry.weather!.data.points;
    return interpolateWindAt(CAMIGUIN_CENTER.lat, CAMIGUIN_CENTER.lng, pts);
  }, [telemetry.weather, weatherAvailable]);

  if (!rainOn && !windOn && !thermalOn) {
    return null;
  }

  const clampedRadarIndex =
    rainRadarFrames.length > 0
      ? Math.min(Math.max(0, rainRadarIndex), rainRadarFrames.length - 1)
      : 0;
  const activeFrame = rainRadarFrames[clampedRadarIndex] ?? null;
  const latestFrame = rainRadarFrames[rainRadarFrames.length - 1] ?? null;

  const liveThermalAvailable =
    telemetry.thermal !== null && telemetry.thermal.status !== 'unavailable';
  const liveHotspotCount = liveThermalAvailable ? telemetry.thermal!.data.length : 0;
  const showDemoBanner = thermalOn && liveHotspotCount === 0 && thermalDemoMode;

  return (
    <section
      aria-label={copy.regionAria}
      className="pointer-events-none fixed bottom-[56px] left-1/2 z-30 flex w-full max-w-[min(540px,calc(100vw-480px))] -translate-x-1/2 flex-col items-center gap-1 max-lg:bottom-[100px] max-lg:max-w-[calc(100vw-160px)] max-md:bottom-[128px] max-md:max-w-[calc(100vw-16px)]"
    >
      <button
        type="button"
        onClick={() => setCollapsed((prev) => !prev)}
        aria-expanded={!collapsed}
        className="lantaw-glass font-mono-hud pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[rgba(212,175,55,0.34)] px-2.5 py-0.5 text-[8.5px] font-semibold tracking-[0.14em] text-[#f0d060] transition-colors hover:border-[#f0d060] hover:bg-[rgba(212,175,55,0.14)]"
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            liveHotspotCount > 0
              ? 'bg-[#ff3d3d]'
              : rainOn && rainMmH !== null && rainMmH >= 0.1
                ? 'bg-[#00e5ff]'
                : 'bg-[#00e676]'
          }`}
          aria-hidden="true"
        />
        <span>WEATHER HUD</span>
        {collapsed ? (
          <ChevronUp className="h-3 w-3" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3 w-3" aria-hidden="true" />
        )}
      </button>

      {/* Thermal Sensor Status Pill */}
      {!collapsed && thermalOn && (
        <div className="pointer-events-auto flex w-full max-w-[520px] flex-col gap-1">
          <div
            className={`lantaw-glass font-mono-hud flex flex-wrap items-center justify-between gap-1.5 rounded-lg px-2 py-1 text-[9px] tracking-[0.1em] ${
              liveHotspotCount > 0
                ? 'border-[rgba(255,61,61,0.52)] bg-[rgba(28,8,10,0.88)]'
                : liveThermalAvailable
                  ? 'border-[rgba(0,230,118,0.42)] bg-[rgba(6,18,14,0.86)]'
                  : 'border-[rgba(255,149,0,0.46)] bg-[rgba(24,14,4,0.88)]'
            }`}
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <Flame
                className={`h-3 w-3 shrink-0 ${
                  liveHotspotCount > 0
                    ? 'text-[#ff3d3d]'
                    : liveThermalAvailable
                      ? 'text-[#00e676]'
                      : 'text-[#ff9500]'
                }`}
              />
              <span
                className={`truncate font-semibold ${
                  liveHotspotCount > 0
                    ? 'text-[#ff6b6b]'
                    : liveThermalAvailable
                      ? 'text-[#00e676]'
                      : 'text-[#ffb347]'
                }`}
              >
                {liveHotspotCount > 0
                  ? liveHotspotCount === 1
                    ? copy.thermalActiveSingle
                    : `${liveHotspotCount} ${copy.thermalActivePlural}`
                  : liveThermalAvailable
                    ? copy.thermalLiveClear
                    : copy.thermalKeyNotSet}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <a
                href={NASA_FIRMS_CAMIGUIN_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded border border-[rgba(245,240,224,0.18)] px-1.5 py-0.5 text-[8.5px] font-semibold text-[#e8e6e0] transition-colors hover:border-[#d4af37] hover:text-[#f0d060]"
              >
                <span>{copy.thermalOpenFirms}</span>
                <ExternalLink className="h-2.5 w-2.5" />
              </a>

              {liveHotspotCount === 0 && (
                <button
                  type="button"
                  onClick={() => setThermalDemoMode(!thermalDemoMode)}
                  aria-pressed={thermalDemoMode}
                  className={`cursor-pointer rounded border px-1.5 py-0.5 text-[8.5px] font-semibold tracking-[0.12em] transition-colors ${
                    thermalDemoMode
                      ? 'border-[#ff9500] bg-[rgba(255,149,0,0.22)] text-[#f0d060]'
                      : 'border-[rgba(212,175,55,0.42)] bg-[rgba(212,175,55,0.12)] text-[#f0d060] hover:border-[#f0d060] hover:bg-[rgba(212,175,55,0.2)]'
                  }`}
                >
                  {copy.thermalDemoPreview}
                </button>
              )}
            </div>
          </div>

          {showDemoBanner && (
            <div
              role="status"
              className="font-mono-hud flex items-center justify-between gap-2 rounded-lg border border-[#ff9500] bg-[rgba(48,22,4,0.92)] px-2 py-0.5 text-[8.5px] font-semibold tracking-[0.12em] text-[#ffd180] shadow-lg"
            >
              <span className="truncate">{copy.thermalDemoBanner}</span>
              <button
                type="button"
                onClick={() => setThermalDemoMode(false)}
                aria-label={copy.thermalDemoDismiss}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-[rgba(255,149,0,0.55)] bg-[rgba(255,149,0,0.16)] px-1.5 py-0.5 text-[8px] font-bold text-[#fff3e0] transition-colors hover:bg-[rgba(255,149,0,0.3)]"
              >
                <X className="h-2.5 w-2.5" />
                <span>{copy.thermalDemoDismiss}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* PAGASA-Scale Wind Field Legend Pill */}
      {!collapsed && windOn && (() => {
        const windClass = meanWind ? classifyPagasaWind(meanWind.speedKmh) : null;
        const windRegime = meanWind
          ? detectPhilippineWindRegime(meanWind.dirDeg, meanWind.speedKmh)
          : null;
        return (
          <div className="lantaw-glass font-mono-hud pointer-events-auto flex w-full max-w-[540px] flex-col gap-1 rounded-lg px-2.5 py-1.5 text-[8.5px] tracking-[0.08em]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 font-semibold text-[#00e676]">
                  <Wind className="h-3 w-3" />
                  {copy.windFieldLabel}
                </span>
                {windRegime && (
                  <span className="rounded border border-[rgba(0,229,255,0.38)] bg-[rgba(0,229,255,0.12)] px-1.5 py-px text-[8px] font-semibold text-[#80f2ff]">
                    {windRegime.code}
                  </span>
                )}
                {windClass?.tcwsHint && (
                  <span
                    className="rounded border px-1.5 py-px text-[8px] font-bold"
                    style={{
                      color: windClass.color,
                      borderColor: windClass.color,
                      backgroundColor: 'rgba(255,149,0,0.14)',
                    }}
                  >
                    {windClass.tcwsHint}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span
                  className="shrink-0 font-semibold"
                  style={{ color: windClass?.color ?? '#00e5ff' }}
                >
                  {meanWind && windClass
                    ? `${Math.round(meanWind.speedKmh)} km/h ${bearingToCompass(meanWind.dirDeg)} · ${windClass.label}`
                    : copy.windUnavailable}
                </span>
                <a
                  href={AGENCY_LINKS.PAGASA_WEATHER}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 rounded border border-[rgba(212,175,55,0.34)] px-1.5 py-px text-[8px] font-semibold text-[#f0d060] transition-colors hover:border-[#f0d060] hover:bg-[rgba(212,175,55,0.14)]"
                  title="Verify official DOST-PAGASA Wind & TCWS Advisories"
                >
                  <span>PAGASA</span>
                  <ExternalLink className="h-2 w-2" />
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-t border-[rgba(245,240,224,0.08)] pt-1 text-[8px] text-[#e8e6e0]/80">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#00e676]" aria-hidden="true" />
                  {copy.windCalm}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#00e5ff]" aria-hidden="true" />
                  {copy.windBreeze}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#facc15]" aria-hidden="true" />
                  {copy.windStrong}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#ff9500]" aria-hidden="true" />
                  {copy.windGale}
                </span>
              </div>
              <span className="text-[7.5px] text-[#9b978e]">MODEL · PAGASA SCALE</span>
            </div>
          </div>
        );
      })()}

      {/* PAGASA-Scale Doppler Rainfall Radar & Heavy Rainfall Warning Strip */}
      {!collapsed && rainOn && (() => {
        const rainVisual = rainMmH !== null ? classifyPagasaRainVisual(rainMmH) : null;
        return (
          <div className="lantaw-glass font-mono-hud pointer-events-auto flex w-full max-w-[540px] flex-col gap-1 rounded-lg px-2.5 py-1.5 text-[8.5px] tracking-[0.08em]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={rainRadarFrames.length <= 1}
                onClick={() => setRainRadarPlaying(!rainRadarPlaying)}
                aria-label={rainRadarPlaying ? copy.pauseRadar : copy.playRadar}
                aria-pressed={rainRadarPlaying}
                className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded border border-[rgba(0,229,255,0.42)] bg-[rgba(0,229,255,0.14)] text-[#00e5ff] transition-colors hover:border-[#00e5ff] hover:bg-[rgba(0,229,255,0.24)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {rainRadarPlaying ? (
                  <Pause className="h-2.5 w-2.5" />
                ) : (
                  <Play className="h-2.5 w-2.5 translate-x-px" />
                )}
              </button>

              <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#38bdf8] max-sm:hidden">
                <CloudRain className="h-3 w-3" />
                {copy.rainRadarLabel}
              </span>

              {rainRadarFrames.length > 0 && activeFrame && latestFrame ? (
                <>
                  <input
                    type="range"
                    min={0}
                    max={rainRadarFrames.length - 1}
                    step={1}
                    value={clampedRadarIndex}
                    aria-label={copy.radarScrubberAria}
                    onChange={(event) => {
                      setRainRadarPlaying(false);
                      setRainRadarIndex(Number(event.target.value));
                    }}
                    className="lantaw-slider min-w-[60px] flex-1"
                  />
                  <span className="shrink-0 whitespace-nowrap text-[#f5f0e0]">
                    {formatRadarTimePht(activeFrame.time)}
                  </span>
                  <span
                    className={`shrink-0 rounded border px-1 py-px text-[8px] font-semibold ${
                      clampedRadarIndex === rainRadarFrames.length - 1
                        ? 'border-[rgba(0,229,255,0.42)] bg-[rgba(0,229,255,0.14)] text-[#00e5ff]'
                        : 'border-[rgba(245,240,224,0.18)] text-[#9b978e]'
                    }`}
                  >
                    {formatRelativeRadarOffset(activeFrame.time, latestFrame.time, copy.radarNow)}
                  </span>
                </>
              ) : (
                <span className="flex-1 truncate text-[#9b978e]">
                  {rainRadarStatus === 'offline' ? copy.radarOffline : copy.radarLoading}
                </span>
              )}

              <span
                className="shrink-0 whitespace-nowrap border-l border-[rgba(212,175,55,0.2)] pl-2 font-semibold"
                style={{ color: rainVisual?.color ?? '#9b978e' }}
              >
                {rainMmH !== null && rainVisual
                  ? `${rainMmH.toFixed(1)} mm/h · ${rainVisual.label}`
                  : '— mm/h'}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-t border-[rgba(245,240,224,0.08)] pt-1 text-[8px] text-[#e8e6e0]/80">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#38bdf8]" aria-hidden="true" />
                  LIGHT 0.5+
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" aria-hidden="true" />
                  MOD 2.5+
                </span>
                <span className="inline-flex items-center gap-1 text-[#fde047]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#facc15]" aria-hidden="true" />
                  YELLOW 7.5+
                </span>
                <span className="inline-flex items-center gap-1 text-[#ffb347]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#ff9500]" aria-hidden="true" />
                  ORANGE 15+
                </span>
                <span className="inline-flex items-center gap-1 text-[#ff8a80]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#ff3d3d]" aria-hidden="true" />
                  RED 30+
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveDrawer('rain')}
                  className="cursor-pointer rounded border border-[rgba(0,229,255,0.38)] bg-[rgba(0,229,255,0.1)] px-1.5 py-px text-[8px] font-semibold text-[#80f2ff] transition-colors hover:border-[#00e5ff] hover:bg-[rgba(0,229,255,0.2)]"
                >
                  48H RAIN
                </button>
                <a
                  href={AGENCY_LINKS.PAGASA_RAINFALL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 rounded border border-[rgba(212,175,55,0.34)] px-1.5 py-px text-[8px] font-semibold text-[#f0d060] transition-colors hover:border-[#f0d060] hover:bg-[rgba(212,175,55,0.14)]"
                  title="Verify official DOST-PAGASA Heavy Rainfall Warning"
                >
                  <span>PAGASA</span>
                  <ExternalLink className="h-2 w-2" />
                </a>
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
