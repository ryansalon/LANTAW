import {
  BellRing,
  Camera,
  ChevronDown,
  ChevronUp,
  CloudRain,
  History,
  Info,
  MapPin,
  Route,
  Ruler,
  Search,
  Waves,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DrawerId } from '../lib/urlState';
import { useTwinStore } from '../state/useTwinStore';
import { HistoryDrawer } from './drawers/HistoryDrawer';
import { InfoDrawer } from './drawers/InfoDrawer';
import { LiveAlertsDrawer } from './drawers/LiveAlertsDrawer';
import { MeasureDrawer } from './drawers/MeasureDrawer';
import { RainMonitorDrawer } from './drawers/RainMonitorDrawer';
import { RiskInspectorDrawer } from './drawers/RiskInspectorDrawer';
import { RouteDrawer } from './drawers/RouteDrawer';
import { StreetViewDrawer } from './drawers/StreetViewDrawer';
import { SurgeDrawer } from './drawers/SurgeDrawer';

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
    id: 'street',
    label: 'STREET',
    icon: Camera,
    summary: '3D street-level camera and 360° Google Street View along Camiguin roads and facilities.',
  },
  {
    id: 'alerts',
    label: 'ALERTS',
    shortcut: 'I',
    icon: BellRing,
    summary: 'Live seismic, weather, thermal, and DOST-PHIVOLCS Mt. Hibok-Hibok telemetry feeds.',
  },
  {
    id: 'rain',
    label: 'RAIN',
    icon: CloudRain,
    summary: 'PAGASA-scale rain advisory, 48h past/forecast timeline, and rainfall monitor for all 5 municipalities plus Mantigue & White Island.',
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
    id: 'measure',
    label: 'MEASURE',
    icon: Ruler,
    summary: 'Measure ground distance and inspect live 3D terrain elevation and slope profiles.',
  },
  {
    id: 'history',
    label: 'HISTORY',
    icon: History,
    summary: 'Historical disaster context comparing 2001 Hubangon flood, 1951 Mt. Hibok-Hibok, and 1871 Old Vulcan.',
  },
  {
    id: 'info',
    label: 'INFO',
    icon: Info,
    summary: 'Source agencies, dataset provenance, coverage notes, and official verification policy.',
  },
];

const DRAWER_TITLES: Partial<Record<DrawerId, string>> = {
  pin: 'RISK INSPECTOR',
  street: 'STREET VIEW',
  alerts: 'LIVE ALERTS',
  rain: 'RAIN MONITOR',
  route: 'EVACUATION ROUTE',
  surge: 'SURGE SCENARIO',
  measure: 'TERRAIN MEASURE',
  history: 'ISLAND HISTORY',
  info: 'SOURCES & INFO',
};

function DrawerShell({
  drawerId,
  onClose,
  collapsed,
  onToggleCollapse,
}: {
  drawerId: DrawerId;
  onClose: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const { telemetry } = useTwinStore();
  const meta = DOCK_TOOLS.find((tool) => tool.id === drawerId) ?? DOCK_TOOLS[0];
  const isAlertsDrawer = drawerId === 'alerts';
  const title = DRAWER_TITLES[drawerId] ?? meta.label;
  const quakesAvailable =
    telemetry.quakes !== null && telemetry.quakes.status !== 'unavailable';
  const thermalAvailable =
    telemetry.thermal !== null && telemetry.thermal.status !== 'unavailable';
  const activeSignalCount =
    quakesAvailable || thermalAvailable
      ? String(
          (quakesAvailable ? telemetry.quakes!.data.length : 0) +
            (thermalAvailable ? telemetry.thermal!.data.length : 0),
        )
      : '—';

  return (
    <aside
      key={drawerId}
      aria-label={`${meta.label} drawer`}
      className={`lantaw-glass-elevated lantaw-enter-right fixed z-30 flex flex-col overflow-hidden rounded-xl transition-[max-height] md:right-[66px] max-md:inset-x-2 max-md:bottom-9 max-md:top-auto max-md:z-40 ${
        isAlertsDrawer && collapsed
          ? 'md:top-[68px] md:w-[300px]'
          : 'md:top-1/2 md:max-h-[calc(100vh-188px)] md:w-[356px] md:-translate-y-1/2 max-md:max-h-[62vh]'
      }`}
    >
      <div
        className={`flex items-center justify-between px-4 py-3 ${
          isAlertsDrawer && collapsed ? '' : 'border-b border-[rgba(212,175,55,0.22)]'
        }`}
      >
        <div className="flex items-center gap-2">
          <meta.icon className="h-4 w-4 text-[#d4af37]" strokeWidth={1.8} />
          <h2 className="font-mono-hud text-[11px] font-semibold tracking-[0.2em] text-[#f5f0e0]">
            {title}
          </h2>
          {isAlertsDrawer && (
            <span className="font-mono-hud rounded border border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.1)] px-1.5 py-0.5 text-[8.5px] font-semibold text-[#00e5ff]">
              {activeSignalCount}
            </span>
          )}
          {meta.shortcut && (
            <span className="font-mono-hud rounded border border-[rgba(212,175,55,0.24)] px-1.5 py-0.5 text-[8.5px] text-[#9b978e]">
              {meta.shortcut}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {isAlertsDrawer && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand alerts drawer' : 'Collapse alerts drawer'}
              title={collapsed ? 'Expand alerts drawer' : 'Collapse to slim header'}
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#9b978e] transition-colors hover:bg-[rgba(245,240,224,0.08)] hover:text-[#f5f0e0]"
            >
              {collapsed ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${meta.label} drawer`}
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#9b978e] transition-colors hover:bg-[rgba(245,240,224,0.08)] hover:text-[#f5f0e0]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {!(isAlertsDrawer && collapsed) && (
        <div className="lantaw-scroll flex-1 space-y-3 overflow-y-auto p-4 text-[12.5px] leading-relaxed text-[#e8e6e0]">
          {drawerId === 'pin' ? (
            <RiskInspectorDrawer />
          ) : drawerId === 'street' ? (
            <StreetViewDrawer />
          ) : drawerId === 'alerts' ? (
            <LiveAlertsDrawer />
          ) : drawerId === 'rain' ? (
            <RainMonitorDrawer />
          ) : drawerId === 'route' ? (
            <RouteDrawer />
          ) : drawerId === 'surge' ? (
            <SurgeDrawer />
          ) : drawerId === 'measure' ? (
            <MeasureDrawer />
          ) : drawerId === 'history' ? (
            <HistoryDrawer />
          ) : drawerId === 'info' ? (
            <InfoDrawer />
          ) : null}
        </div>
      )}
    </aside>
  );
}

export function RightToolDock() {
  const { activeDrawer, toggleDrawer, setActiveDrawer, telemetry } = useTwinStore();
  const [alertsCollapsed, setAlertsCollapsed] = useState(false);

  const rainLevel = telemetry.weather?.data.rainMonitor?.advisoryLevel;
  const rainDotColor =
    rainLevel === 'red'
      ? 'bg-[#ff3d3d]'
      : rainLevel === 'orange'
        ? 'bg-[#ff9500]'
        : rainLevel === 'yellow'
          ? 'bg-[#facc15]'
          : null;

  useEffect(() => {
    if (activeDrawer !== 'alerts') {
      setAlertsCollapsed(false);
    }
  }, [activeDrawer]);

  return (
    <>
      <nav
        aria-label="Tactical tool dock"
        className="fixed right-3.5 top-1/2 z-30 md:-translate-y-1/2 max-md:right-2 max-md:top-[104px]"
      >
        <div className="lantaw-glass flex w-[44px] flex-col items-center gap-1 rounded-xl py-1.5 max-md:w-[40px] max-md:py-1">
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
                className={`group relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg transition-colors max-md:h-9 max-md:w-8 ${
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
                {tool.id === 'rain' && rainDotColor && (
                  <span
                    className={`lantaw-live-dot absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full ${rainDotColor}`}
                    aria-hidden="true"
                  />
                )}
                <span className="lantaw-glass font-mono-hud pointer-events-none invisible absolute right-[50px] flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-[9.5px] tracking-[0.14em] text-[#f5f0e0] opacity-0 transition-opacity group-hover:visible group-hover:opacity-100 max-md:hidden">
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

      {activeDrawer && activeDrawer !== 'search' && (
        <DrawerShell
          drawerId={activeDrawer}
          onClose={() => setActiveDrawer(null)}
          collapsed={activeDrawer === 'alerts' && alertsCollapsed}
          onToggleCollapse={() => setAlertsCollapsed((prev) => !prev)}
        />
      )}
    </>
  );
}
