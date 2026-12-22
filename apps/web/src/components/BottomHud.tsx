import { DEFAULT_DISCLAIMER } from '@lantaw/core';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react';
import type { BasemapMode, ViewMode } from '../lib/urlState';
import { useTwinStore } from '../state/useTwinStore';

const BASEMAP_OPTIONS: readonly { id: BasemapMode; label: string }[] = [
  { id: 'night', label: 'NIGHT' },
  { id: 'sat', label: 'SAT' },
  { id: 'civic', label: 'CIVIC' },
];

const VIEW_OPTIONS: readonly { id: ViewMode; label: string }[] = [
  { id: '3d', label: '3D' },
  { id: '2d', label: '2D' },
];

const PAN_STEP_PX = 160;

export function BottomHud() {
  const {
    basemap,
    setBasemap,
    viewMode,
    setViewMode,
    cursorInfo,
    mapControllerRef,
    setActiveDrawer,
    datasets,
    telemetry,
  } = useTwinStore();

  const locationLabel = cursorInfo.barangay && cursorInfo.municipality
    ? `${cursorInfo.barangay.toUpperCase()}, ${cursorInfo.municipality.toUpperCase()}`
    : cursorInfo.municipality
      ? cursorInfo.municipality.toUpperCase()
      : 'OFFSHORE / CAMIGUIN';

  const tickerItems: string[] = [
    `CAMIGUIN ISLAND AWARENESS TWIN · ${datasets?.manifest.datasetMode === 'official_extract' ? 'OFFICIAL EXTRACT' : 'DEV FIXTURE DATA'}`,
    telemetry.quakes?.data[0]
      ? `LATEST QUAKE M${telemetry.quakes.data[0].magnitude.toFixed(1)} · ${telemetry.quakes.data[0].place}`
      : 'SEISMIC FEED: USGS 300 KM RADIUS STANDBY',
    telemetry.volcano &&
    telemetry.volcano.status !== 'unavailable' &&
    telemetry.volcano.data.alertLevel !== null
      ? `MT. HIBOK-HIBOK: ALERT LEVEL ${telemetry.volcano.data.alertLevel} (${telemetry.volcano.data.label})`
      : 'MT. HIBOK-HIBOK: VERIFY OFFICIAL STATUS WITH DOST-PHIVOLCS',
    DEFAULT_DISCLAIMER.toUpperCase(),
  ];

  const tickerLine = tickerItems.join('   ◆   ');

  return (
    <>
      {/* Bottom-left mode pills (3D|2D and NIGHT|SAT|CIVIC) */}
      <div className="pointer-events-auto fixed bottom-[62px] left-3.5 z-30 flex items-center gap-2">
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
                className={`font-mono-hud cursor-pointer rounded-md border px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] transition-colors ${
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
                className={`font-mono-hud cursor-pointer rounded-md border px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] transition-colors ${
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
        className="lantaw-glass pointer-events-auto fixed bottom-[62px] right-3.5 z-30 flex items-center gap-1.5 rounded-xl p-1.5"
      >
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => mapControllerRef.current?.zoomIn()}
            aria-label="Zoom in"
            title="Zoom in"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.45)] text-[#e8e6e0] transition-colors hover:border-[#d4af37] hover:text-[#f0d060]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => mapControllerRef.current?.zoomOut()}
            aria-label="Zoom out"
            title="Zoom out"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.45)] text-[#e8e6e0] transition-colors hover:border-[#d4af37] hover:text-[#f0d060]"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-0.5">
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
      <div className="font-mono-hud pointer-events-none fixed bottom-[28px] left-0 right-0 z-30 flex h-[24px] items-center justify-between border-t border-[rgba(212,175,55,0.16)] bg-[rgba(4,4,10,0.82)] px-3.5 text-[9.5px] tracking-[0.09em] backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="text-[#9b978e]">
            CURSOR{' '}
            <span className="text-[#e8e6e0]">
              {cursorInfo.lat.toFixed(4)}, {cursorInfo.lng.toFixed(4)}
            </span>
          </span>
          <span className="text-[#d4af37]/40" aria-hidden="true">
            ·
          </span>
          <span className="truncate font-semibold text-[#00e5ff]">{locationLabel}</span>
          <span className="text-[#d4af37]/40" aria-hidden="true">
            ·
          </span>
          <span className="text-[#9b978e]">
            ELEV{' '}
            <span className="text-[#e8e6e0]">
              {cursorInfo.elevationM !== null ? `${cursorInfo.elevationM}m` : '—'}
            </span>
          </span>
          <span className="text-[#d4af37]/40" aria-hidden="true">
            ·
          </span>
          <span className="text-[#9b978e]">
            ZOOM <span className="text-[#e8e6e0]">{cursorInfo.zoom.toFixed(1)}</span>
          </span>
        </div>

        <div className="hidden shrink-0 items-center gap-1.5 text-[9px] text-[#9b978e] lg:flex">
          <span>Press ? for shortcuts</span>
          <span className="text-[#d4af37]/40">·</span>
          <span>F fullscreen</span>
          <span className="text-[#d4af37]/40">·</span>
          <span>R reset view</span>
        </div>
      </div>

      {/* Bottom-most slim ticker (28px) */}
      <footer className="font-mono-hud fixed bottom-0 left-0 right-0 z-30 flex h-[28px] items-center border-t border-[rgba(212,175,55,0.22)] bg-[rgba(4,4,10,0.94)] text-[9.5px] tracking-[0.12em]">
        <div className="flex h-full shrink-0 items-center border-r border-[rgba(212,175,55,0.2)]">
          <button
            type="button"
            onClick={() => setActiveDrawer('info')}
            className="h-full cursor-pointer px-3 text-[#d4af37] transition-colors hover:bg-[rgba(212,175,55,0.12)] hover:text-[#f0d060]"
          >
            SOURCES
          </button>
          <span className="h-3.5 w-px bg-[rgba(212,175,55,0.18)]" aria-hidden="true" />
          <button
            type="button"
            onClick={() => setActiveDrawer('info')}
            className="h-full cursor-pointer px-3 text-[#e8e6e0]/80 transition-colors hover:bg-[rgba(212,175,55,0.12)] hover:text-[#f5f0e0]"
          >
            DISCLAIMER
          </button>
        </div>

        <div className="lantaw-marquee-viewport relative flex-1 overflow-hidden px-4 text-[#9b978e]">
          <div className="lantaw-marquee-track">
            <span className="pr-12">{tickerLine}</span>
            <span className="pr-12" aria-hidden="true">
              {tickerLine}
            </span>
          </div>
        </div>

        <div className="flex h-full shrink-0 items-center gap-1.5 border-l border-[rgba(212,175,55,0.2)] px-3.5 text-[#00e676]">
          <span
            className="lantaw-live-dot h-1.5 w-1.5 rounded-full bg-[#00e676]"
            aria-hidden="true"
          />
          <span>ONLINE</span>
        </div>
      </footer>
    </>
  );
}
