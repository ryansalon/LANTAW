import { DEFAULT_DISCLAIMER } from '@lantaw/core';
import {
  BellRing,
  History,
  Info,
  MapPin,
  Route,
  Search,
  Waves,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect } from 'react';
import type { DrawerId } from '../lib/urlState';
import { useTwinStore } from '../state/useTwinStore';

interface DockToolDef {
  id: DrawerId;
  label: string;
  shortcut?: string;
  icon: LucideIcon;
  summary: string;
}

const DOCK_TOOLS: readonly DockToolDef[] = [
  {
    id: 'search',
    label: 'SEARCH',
    shortcut: 'Ctrl+F',
    icon: Search,
    summary: 'Quick search for municipalities, barangays, ports, shelters, and landmarks.',
  },
  {
    id: 'pin',
    label: 'PIN',
    icon: MapPin,
    summary: 'Click anywhere on Camiguin Island to inspect local hazard zones and nearest refuge.',
  },
  {
    id: 'alerts',
    label: 'ALERTS',
    shortcut: 'I',
    icon: BellRing,
    summary: 'Live seismic, weather, thermal, and DOST-PHIVOLCS Mt. Hibok-Hibok telemetry feeds.',
  },
  {
    id: 'route',
    label: 'ROUTE',
    icon: Route,
    summary: 'Evacuation routing along the circumferential ring road with blocked-road simulation.',
  },
  {
    id: 'surge',
    label: 'SURGE',
    icon: Waves,
    summary: 'Interactive coastal storm surge scenario explorer for low-lying shorelines.',
  },
  {
    id: 'history',
    label: 'HISTORY',
    icon: History,
    summary: 'Historical eruptive context comparing 1871 Old Vulcan and 1951 Mt. Hibok-Hibok.',
  },
  {
    id: 'info',
    label: 'INFO',
    icon: Info,
    summary: 'Source agencies, dataset provenance, coverage notes, and official verification policy.',
  },
];

function DrawerShell({ drawerId, onClose }: { drawerId: DrawerId; onClose: () => void }) {
  const { selectedPin, datasets, surgeMeters, historicalEra } = useTwinStore();
  const meta = DOCK_TOOLS.find((tool) => tool.id === drawerId) ?? DOCK_TOOLS[0];

  return (
    <aside
      aria-label={`${meta.label} drawer`}
      className="lantaw-glass-elevated fixed right-[66px] top-1/2 z-30 flex max-h-[calc(100vh-196px)] w-[336px] -translate-y-1/2 flex-col overflow-hidden rounded-xl"
    >
      <div className="flex items-center justify-between border-b border-[rgba(212,175,55,0.22)] px-4 py-3">
        <div className="flex items-center gap-2">
          <meta.icon className="h-4 w-4 text-[#d4af37]" strokeWidth={1.8} />
          <h2 className="font-mono-hud text-[11px] font-semibold tracking-[0.2em] text-[#f5f0e0]">
            {meta.label}
          </h2>
          {meta.shortcut && (
            <span className="font-mono-hud rounded border border-[rgba(212,175,55,0.24)] px-1.5 py-0.5 text-[8.5px] text-[#9b978e]">
              {meta.shortcut}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={`Close ${meta.label} drawer`}
          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#9b978e] transition-colors hover:bg-[rgba(245,240,224,0.08)] hover:text-[#f5f0e0]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="lantaw-scroll flex-1 space-y-3 overflow-y-auto p-4 text-[12.5px] leading-relaxed text-[#e8e6e0]">
        <p className="text-[#e8e6e0]/90">{meta.summary}</p>

        {drawerId === 'pin' && selectedPin && (
          <div className="rounded-lg border border-[rgba(0,229,255,0.25)] bg-[rgba(0,229,255,0.05)] p-3">
            <div className="font-mono-hud text-[9.5px] tracking-[0.16em] text-[#00e5ff]">
              SELECTED COORDINATE
            </div>
            <div className="font-mono-hud mt-1.5 text-[12px] text-[#f5f0e0]">
              {selectedPin.lat.toFixed(4)}° N, {selectedPin.lng.toFixed(4)}° E
            </div>
            <div className="font-mono-hud mt-1 text-[10px] text-[#9b978e]">
              ELEV {selectedPin.elevationM !== null ? `${selectedPin.elevationM} m` : '—'}
            </div>
          </div>
        )}

        {drawerId === 'surge' && (
          <div className="rounded-lg border border-[rgba(212,175,55,0.2)] bg-[rgba(4,4,10,0.5)] p-3">
            <div className="font-mono-hud text-[9.5px] tracking-[0.16em] text-[#f0d060]">
              CURRENT SURGE SCENARIO
            </div>
            <div className="font-mono-hud mt-1 text-[13px] text-[#f5f0e0]">
              +{surgeMeters.toFixed(1)} m above baseline
            </div>
          </div>
        )}

        {drawerId === 'history' && (
          <div className="rounded-lg border border-[rgba(212,175,55,0.2)] bg-[rgba(4,4,10,0.5)] p-3">
            <div className="font-mono-hud text-[9.5px] tracking-[0.16em] text-[#f0d060]">
              ACTIVE ERA
            </div>
            <div className="font-mono-hud mt-1 text-[12px] uppercase text-[#f5f0e0]">
              {historicalEra}
            </div>
          </div>
        )}

        {drawerId === 'info' && datasets && (
          <div className="space-y-2 rounded-lg border border-[rgba(212,175,55,0.2)] bg-[rgba(4,4,10,0.5)] p-3">
            <div className="font-mono-hud text-[9.5px] tracking-[0.16em] text-[#f0d060]">
              DATASET PROVENANCE ({datasets.manifest.datasetMode.toUpperCase()})
            </div>
            <ul className="space-y-1 text-[11px] text-[#e8e6e0]/85">
              {Object.entries(datasets.manifest.categories).map(([key, cat]) => (
                <li key={key} className="flex items-center justify-between gap-2">
                  <span className="font-mono-hud text-[10px] uppercase text-[#9b978e]">
                    {key.replace('_', ' ')}
                  </span>
                  <span className="font-mono-hud text-[10px] text-[#f5f0e0]">
                    {cat.status === 'available' ? cat.agencies.join(' · ') : 'UNAVAILABLE'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="rounded-lg border border-[rgba(245,240,224,0.08)] bg-[rgba(4,4,10,0.42)] p-3 text-[11px] leading-relaxed text-[#9b978e]">
          {DEFAULT_DISCLAIMER}
        </div>
      </div>
    </aside>
  );
}

export function RightToolDock() {
  const { activeDrawer, toggleDrawer, setActiveDrawer } = useTwinStore();

  useEffect(() => {
    if (!activeDrawer) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveDrawer(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDrawer, setActiveDrawer]);

  return (
    <>
      <nav
        aria-label="Tactical tool dock"
        className="fixed right-3.5 top-1/2 z-30 -translate-y-1/2"
      >
        <div className="lantaw-glass flex w-[44px] flex-col items-center gap-1 rounded-xl py-1.5">
          {DOCK_TOOLS.map((tool) => {
            const Icon = tool.icon;
            const active = activeDrawer === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => toggleDrawer(tool.id)}
                aria-label={tool.label}
                aria-pressed={active}
                className={`group relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg transition-colors ${
                  active
                    ? 'bg-[rgba(212,175,55,0.16)] text-[#f0d060]'
                    : 'text-[#e8e6e0]/80 hover:bg-[rgba(245,240,224,0.08)] hover:text-[#f5f0e0]'
                }`}
              >
                {active && (
                  <span
                    className="absolute right-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-[#d4af37] shadow-[0_0_8px_#d4af37]"
                    aria-hidden="true"
                  />
                )}
                <Icon className="h-[17px] w-[17px]" strokeWidth={1.75} />
                <span className="lantaw-glass font-mono-hud pointer-events-none invisible absolute right-[50px] flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-[9.5px] tracking-[0.14em] text-[#f5f0e0] opacity-0 transition-opacity group-hover:visible group-hover:opacity-100">
                  <span>{tool.label}</span>
                  {tool.shortcut && (
                    <span className="text-[#d4af37]">{tool.shortcut}</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {activeDrawer && (
        <DrawerShell drawerId={activeDrawer} onClose={() => setActiveDrawer(null)} />
      )}
    </>
  );
}
