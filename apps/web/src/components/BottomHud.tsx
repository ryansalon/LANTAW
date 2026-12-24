import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Info,
  Minus,
  Orbit,
  Pause,
  Play,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { setFocusedQuakeId } from '../hooks/useTelemetryFeeds';
import {
  buildInformationalTickerItems,
  type InformationalTickerItem,
  type InformationalTickerTone,
} from '../lib/informationalTicker';
import {
  deriveFeedConnectivity,
  type FeedConnectivity,
} from '../lib/telemetryFormat';
import type { BasemapMode, ViewMode } from '../lib/urlState';
import { useCursorInfo, useTwinStore } from '../state/useTwinStore';

const BASEMAP_OPTIONS: readonly { id: BasemapMode; label: string }[] = [
  { id: 'night', label: 'NIGHT' },
  { id: 'sat', label: 'SAT' },
  { id: 'civic', label: 'CIVIC' },
];

const VIEW_OPTIONS: readonly { id: ViewMode; label: string }[] = [
  { id: '3d', label: '3D' },
  { id: '2d', label: '2D' },
];

const INFO_BADGE_CLASS: Record<InformationalTickerTone, string> = {
  gold: 'border-[rgba(212,175,55,0.45)] bg-[rgba(212,175,55,0.14)] text-[#f0d060]',
  cyan: 'border-[rgba(0,229,255,0.4)] bg-[rgba(0,229,255,0.12)] text-[#00e5ff]',
  nominal: 'border-[rgba(0,230,118,0.42)] bg-[rgba(0,230,118,0.12)] text-[#00e676]',
  advisory: 'border-[rgba(255,149,0,0.45)] bg-[rgba(255,149,0,0.14)] text-[#ffb347]',
  alert: 'border-[rgba(255,61,61,0.5)] bg-[rgba(255,61,61,0.16)] text-[#ff6b6b]',
};

const CONNECTIVITY_PILL_CLASS: Record<FeedConnectivity['tone'], { text: string; dot: string }> = {
  live: { text: 'text-[#00e676]', dot: 'bg-[#00e676] lantaw-live-dot' },
  degraded: { text: 'text-[#ff9500]', dot: 'bg-[#ff9500]' },
  fallback: { text: 'text-[#00e5ff]', dot: 'bg-[#00e5ff]' },
  stale: { text: 'text-[#f0d060]', dot: 'bg-[#f0d060]' },
  syncing: { text: 'text-[#f0d060]', dot: 'bg-[#f0d060]' },
  offline: { text: 'text-[#ff3d3d]', dot: 'bg-[#ff3d3d]' },
};

const PAN_STEP_PX = 160;

const CursorTelemetryReadout = memo(function CursorTelemetryReadout() {
  const cursorInfo = useCursorInfo();
  const locationLabel =
    cursorInfo.barangay && cursorInfo.municipality
      ? `${cursorInfo.barangay.toUpperCase()}, ${cursorInfo.municipality.toUpperCase()}`
      : cursorInfo.municipality
        ? cursorInfo.municipality.toUpperCase()
        : 'OFFSHORE / CAMIGUIN';

  return (
    <div className="flex min-w-0 items-center gap-2.5 max-md:gap-1.5">
      <span className="hidden text-[#9b978e] sm:inline">
        CURSOR{' '}
        <span className="text-[#e8e6e0]">
          {cursorInfo.lat.toFixed(4)}, {cursorInfo.lng.toFixed(4)}
        </span>
      </span>
      <span className="hidden text-[#d4af37]/40 sm:inline" aria-hidden="true">
        ·
      </span>
      <span className="truncate font-semibold text-[#00e5ff]">{locationLabel}</span>
      <span className="text-[#d4af37]/40" aria-hidden="true">
        ·
      </span>
      <span className="shrink-0 text-[#9b978e]">
        ELEV{' '}
        <span className="text-[#e8e6e0]">
          {cursorInfo.elevationM !== null ? `${cursorInfo.elevationM}m` : '—'}
        </span>
      </span>
      <span className="hidden text-[#d4af37]/40 sm:inline" aria-hidden="true">
        ·
      </span>
      <span className="hidden shrink-0 text-[#9b978e] sm:inline">
        ZOOM <span className="text-[#e8e6e0]">{cursorInfo.zoom.toFixed(1)}</span>
      </span>
    </div>
  );
});

export const BottomHud = memo(function BottomHud() {
  const {
    basemap,
    setBasemap,
    viewMode,
    setViewMode,
    mapControllerRef,
    setActiveDrawer,
    setShortcutsOpen,
    datasetsLoading,
    datasetsError,
    orbitActive,
    setOrbitActive,
    telemetry,
    lang,
  } = useTwinStore();

  const [tickerPaused, setTickerPaused] = useState(false);
  const infoTickerItems = useMemo(
    () => buildInformationalTickerItems(telemetry, lang),
    [telemetry, lang],
  );
  const connectivity = deriveFeedConnectivity(telemetry, datasetsError, datasetsLoading);
  const pillStyle = CONNECTIVITY_PILL_CLASS[connectivity.tone];

  const handleInfoTickerClick = (item: InformationalTickerItem) => {
    if (item.quake) {
      setFocusedQuakeId(item.quake.id);
      mapControllerRef.current?.flyToRegional(
        item.quake.lat,
        item.quake.lng,
        10.6,
      );
    }
    setActiveDrawer(item.targetDrawer);
  };

  return (
    <>
      {/* Bottom-left mode pills (3D|2D and NIGHT|SAT|CIVIC) */}
      <div className="pointer-events-auto fixed bottom-[62px] left-3.5 z-30 flex items-center gap-2 max-md:bottom-[58px] max-md:left-2 max-md:gap-1">
        <div
          role="group"
          aria-label="Camera projection mode"
          className="lantaw-glass flex items-center rounded-lg p-0.5"
        >
          {VIEW_OPTIONS.map((option) => {
            const active = viewMode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setViewMode(option.id)}
                aria-pressed={active}
                className={`font-mono-hud cursor-pointer rounded-md border px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] transition-colors max-md:px-2 max-md:text-[9px] ${
                  active
                    ? 'border-[#d4af37] bg-[rgba(212,175,55,0.16)] text-[#f0d060]'
                    : 'border-transparent text-[#9b978e] hover:text-[#f5f0e0]'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="Basemap style"
          className="lantaw-glass flex items-center rounded-lg p-0.5"
        >
          {BASEMAP_OPTIONS.map((option) => {
            const active = basemap === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setBasemap(option.id)}
                aria-pressed={active}
                className={`font-mono-hud cursor-pointer rounded-md border px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] transition-colors max-md:px-2 max-md:text-[9px] ${
                  active
                    ? 'border-[#d4af37] bg-[rgba(212,175,55,0.16)] text-[#f0d060]'
                    : 'border-transparent text-[#9b978e] hover:text-[#f5f0e0]'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom-right compact navigation pad (+/−, 4-way pan, R reset) */}
      <div
        aria-label="Map navigation controls"
        className="lantaw-glass pointer-events-auto fixed bottom-[62px] right-3.5 z-30 flex items-center gap-1.5 rounded-xl p-1.5 max-md:bottom-[58px] max-md:right-2 max-md:gap-1 max-md:p-1"
      >
        <div className="flex flex-col gap-1 max-md:flex-row">
          <button
            type="button"
            onClick={() => mapControllerRef.current?.zoomIn()}
            aria-label="Zoom in"
            title="Zoom in"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.45)] text-[#e8e6e0] transition-colors hover:border-[#d4af37] hover:text-[#f0d060] max-md:h-7 max-md:w-7"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => mapControllerRef.current?.zoomOut()}
            aria-label="Zoom out"
            title="Zoom out"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.45)] text-[#e8e6e0] transition-colors hover:border-[#d4af37] hover:text-[#f0d060] max-md:h-7 max-md:w-7"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => mapControllerRef.current?.resetIslandView()}
            aria-label="Reset island view"
            title="Reset island view (R)"
            className="font-mono-hud flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-[rgba(212,175,55,0.34)] bg-[rgba(212,175,55,0.1)] text-[9px] font-bold text-[#f0d060] transition-colors hover:border-[#f0d060] hover:bg-[rgba(212,175,55,0.22)] md:hidden"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => setOrbitActive(!orbitActive)}
            aria-label="Toggle 360° island orbit"
            aria-pressed={orbitActive}
            title={orbitActive ? 'Stop 360° island orbit' : 'Start 360° island orbit'}
            className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded border transition-colors md:hidden ${
              orbitActive
                ? 'border-[#00e5ff] bg-[rgba(0,229,255,0.2)] text-[#00e5ff]'
                : 'border-[rgba(245,240,224,0.14)] bg-[rgba(4,4,10,0.45)] text-[#e8e6e0] hover:border-[#d4af37] hover:text-[#f0d060]'
            }`}
          >
            <Orbit className="h-3 w-3" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setOrbitActive(!orbitActive)}
          aria-label="Toggle 360° island orbit"
          aria-pressed={orbitActive}
          title={orbitActive ? 'Stop 360° island orbit' : 'Start 360° island orbit'}
          className={`hidden h-6 w-6 cursor-pointer items-center justify-center rounded border transition-colors md:flex ${
            orbitActive
              ? 'border-[#00e5ff] bg-[rgba(0,229,255,0.2)] text-[#00e5ff]'
              : 'border-[rgba(245,240,224,0.12)] bg-[rgba(4,4,10,0.45)] text-[#e8e6e0] hover:border-[#d4af37] hover:text-[#f0d060]'
          }`}
        >
          <Orbit className="h-3.5 w-3.5" />
        </button>

        <div className="hidden grid-cols-3 gap-0.5 md:grid">
          <span />
          <button
            type="button"
            onClick={() => mapControllerRef.current?.panBy(0, -PAN_STEP_PX)}
            aria-label="Pan north"
            title="Pan north"
            className="flex h-5 w-5 cursor-pointer items-center justify-center rounded text-[#e8e6e0]/85 transition-colors hover:bg-[rgba(212,175,55,0.16)] hover:text-[#f0d060]"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <span />
          <button
            type="button"
            onClick={() => mapControllerRef.current?.panBy(-PAN_STEP_PX, 0)}
            aria-label="Pan west"
            title="Pan west"
            className="flex h-5 w-5 cursor-pointer items-center justify-center rounded text-[#e8e6e0]/85 transition-colors hover:bg-[rgba(212,175,55,0.16)] hover:text-[#f0d060]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => mapControllerRef.current?.resetIslandView()}
            aria-label="Reset island view"
            title="Reset island view (R)"
            className="font-mono-hud flex h-5 w-5 cursor-pointer items-center justify-center rounded border border-[rgba(212,175,55,0.34)] bg-[rgba(212,175,55,0.1)] text-[9px] font-bold text-[#f0d060] transition-colors hover:border-[#f0d060] hover:bg-[rgba(212,175,55,0.22)]"
          >
            <RotateCcw className="h-2.5 w-2.5" />
          </button>
          <button
            type="button"
            onClick={() => mapControllerRef.current?.panBy(PAN_STEP_PX, 0)}
            aria-label="Pan east"
            title="Pan east"
            className="flex h-5 w-5 cursor-pointer items-center justify-center rounded text-[#e8e6e0]/85 transition-colors hover:bg-[rgba(212,175,55,0.16)] hover:text-[#f0d060]"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <span />
          <button
            type="button"
            onClick={() => mapControllerRef.current?.panBy(0, PAN_STEP_PX)}
            aria-label="Pan south"
            title="Pan south"
            className="flex h-5 w-5 cursor-pointer items-center justify-center rounded text-[#e8e6e0]/85 transition-colors hover:bg-[rgba(212,175,55,0.16)] hover:text-[#f0d060]"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          <span />
        </div>
      </div>

      {/* Telemetry readout strip directly above the slim ticker */}
      <div className="font-mono-hud pointer-events-none fixed bottom-[28px] left-0 right-0 z-30 flex h-[24px] items-center justify-between overflow-hidden border-t border-[rgba(212,175,55,0.16)] bg-[rgba(4,4,10,0.88)] px-3.5 text-[9.5px] tracking-[0.09em] max-md:px-2 max-md:text-[8.5px]">
        <CursorTelemetryReadout />

        <div className="pointer-events-auto hidden shrink-0 items-center gap-1.5 text-[9px] text-[#9b978e] lg:flex">
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            aria-label="Open keyboard shortcuts"
            className="cursor-pointer transition-colors hover:text-[#f0d060]"
          >
            Press ? for shortcuts
          </button>
          <span className="text-[#d4af37]/40">·</span>
          <span>F fullscreen</span>
          <span className="text-[#d4af37]/40">·</span>
          <span>R reset view</span>
        </div>
      </div>

      {/* Bottom-most informational awareness & briefing strip (28px) */}
      <footer className="font-mono-hud fixed bottom-0 left-0 right-0 z-30 flex h-[28px] items-center border-t border-[rgba(212,175,55,0.22)] bg-[rgba(4,4,10,0.94)] text-[9.5px] tracking-[0.09em]">
        <div className="flex h-full shrink-0 items-center border-r border-[rgba(212,175,55,0.2)]">
          <button
            type="button"
            onClick={() => setActiveDrawer('info')}
            className="flex h-full cursor-pointer items-center gap-1.5 px-3 text-[#d4af37] transition-colors hover:bg-[rgba(212,175,55,0.12)] hover:text-[#f0d060] max-md:px-2 max-md:text-[8.5px]"
            title="Sources, hazard guide & official disclaimers"
          >
            <Info className="h-3 w-3 shrink-0" />
            <span>{lang === 'ceb' ? 'GIYA' : 'BRIEFING'}</span>
          </button>
          <span className="h-3.5 w-px bg-[rgba(212,175,55,0.18)]" aria-hidden="true" />
          <button
            type="button"
            onClick={() => setTickerPaused((prev) => !prev)}
            aria-label={tickerPaused ? 'Resume briefing ticker' : 'Pause briefing ticker'}
            aria-pressed={tickerPaused}
            title={tickerPaused ? 'Resume briefing ticker' : 'Pause briefing ticker'}
            className="flex h-full cursor-pointer items-center px-2 text-[#9b978e] transition-colors hover:bg-[rgba(212,175,55,0.12)] hover:text-[#f0d060]"
          >
            {tickerPaused ? (
              <Play className="h-2.5 w-2.5" />
            ) : (
              <Pause className="h-2.5 w-2.5" />
            )}
          </button>
        </div>

        <div className="lantaw-marquee-viewport relative flex-1 overflow-hidden px-4 text-[#e8e6e0]">
          <div
            className={`lantaw-marquee-track ${tickerPaused ? 'lantaw-marquee-paused' : ''}`}
          >
            <span className="inline-flex items-center pr-10">
              {infoTickerItems.map((item, idx) => (
                <span key={item.id} className="inline-flex items-center">
                  {idx > 0 && (
                    <span className="px-4 text-[#d4af37]/50" aria-hidden="true">
                      ◆
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleInfoTickerClick(item)}
                    className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap bg-transparent p-0 text-left transition-opacity hover:opacity-100"
                  >
                    <span
                      className={`rounded border px-1.5 py-[1px] text-[8.5px] font-semibold tracking-[0.12em] ${INFO_BADGE_CLASS[item.tone]}`}
                    >
                      {item.badge}
                    </span>
                    <span className="font-sans text-[11px] tracking-[0.01em] text-[#e8e6e0]/92 hover:text-[#f5f0e0] hover:underline">
                      {item.text}
                    </span>
                  </button>
                </span>
              ))}
            </span>
            <span className="inline-flex items-center pr-10" aria-hidden="true">
              {infoTickerItems.map((item, idx) => (
                <span key={`${item.id}-dup`} className="inline-flex items-center">
                  {idx > 0 && <span className="px-4 text-[#d4af37]/50">◆</span>}
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    <span
                      className={`rounded border px-1.5 py-[1px] text-[8.5px] font-semibold tracking-[0.12em] ${INFO_BADGE_CLASS[item.tone]}`}
                    >
                      {item.badge}
                    </span>
                    <span className="font-sans text-[11px] tracking-[0.01em] text-[#e8e6e0]/92">
                      {item.text}
                    </span>
                  </span>
                </span>
              ))}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setActiveDrawer('info')}
          className="hidden h-full shrink-0 cursor-pointer items-center border-l border-[rgba(212,175,55,0.2)] px-2.5 text-[9px] text-[#9b978e] transition-colors hover:bg-[rgba(212,175,55,0.08)] hover:text-[#f0d060] sm:flex"
          title="Sources & Disclaimers"
        >
          SOURCES
        </button>

        <button
          type="button"
          onClick={() => setActiveDrawer('alerts')}
          className={`flex h-full shrink-0 cursor-pointer items-center gap-1.5 border-l border-[rgba(212,175,55,0.2)] px-3.5 transition-colors hover:bg-[rgba(212,175,55,0.08)] max-md:px-2 max-md:text-[8.5px] ${pillStyle.text}`}
          title="Open live telemetry alerts (I)"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${pillStyle.dot}`}
            aria-hidden="true"
          />
          <span>{connectivity.label}</span>
        </button>
      </footer>
    </>
  );
});
