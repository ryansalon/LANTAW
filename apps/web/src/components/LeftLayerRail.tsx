import {
  Activity,
  Box,
  Building2,
  Clock,
  CloudRain,
  ShieldAlert,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getUiCopy } from '../lib/uiCopy';
import {
  detectActiveSituationPreset,
  SITUATION_PRESETS,
  type SituationPresetId,
} from '../lib/uiPresets';
import type { LayerId } from '../lib/urlState';
import { useTwinStore } from '../state/useTwinStore';

type CategoryId =
  | 'hazards'
  | 'seismic'
  | 'weather'
  | 'lifelines'
  | 'history'
  | 'display';

interface LayerItemDef {
  id: LayerId;
  label: string;
  description: string;
  swatch: string;
}

interface LayerCategoryDef {
  id: CategoryId;
  title: string;
  shortLabel: string;
  icon: LucideIcon;
  layers: LayerItemDef[];
}

const LAYER_CATEGORIES: readonly LayerCategoryDef[] = [
  {
    id: 'hazards',
    title: 'OFFICIAL HAZARDS',
    shortLabel: 'Hazards',
    icon: ShieldAlert,
    layers: [
      {
        id: 'flood',
        label: 'Flood Susceptibility',
        description: '5 / 25 / 100-year runoff zones',
        swatch: '#00b8d4',
      },
      {
        id: 'landslide',
        label: 'Landslide Zones',
        description: 'UP NOAH & MGB slope hazard',
        swatch: '#ff9500',
      },
      {
        id: 'storm_surge',
        label: 'Storm Surge',
        description: 'Coastal advisory levels 1–4',
        swatch: '#e040fb',
      },
      {
        id: 'volcanic',
        label: 'Volcanic Hazards',
        description: 'Pyroclastic, lahar & tephra',
        swatch: '#ff3d3d',
      },
    ],
  },
  {
    id: 'seismic',
    title: 'SEISMIC & VOLCANO',
    shortLabel: 'Seismic',
    icon: Activity,
    layers: [
      {
        id: 'quakes',
        label: 'Recent Earthquakes',
        description: 'DOST-PHIVOLCS & USGS (300 km radius)',
        swatch: '#f0d060',
      },
      {
        id: 'hibok_zone',
        label: 'Hibok-Hibok Danger Ring',
        description: 'Crater proximity reference',
        swatch: '#ff5252',
      },
    ],
  },
  {
    id: 'weather',
    title: 'WEATHER & THERMAL',
    shortLabel: 'Weather',
    icon: CloudRain,
    layers: [
      {
        id: 'weather_rain',
        label: 'Rainfall Overlay',
        description: 'Live precipitation intensity',
        swatch: '#00e5ff',
      },
      {
        id: 'weather_wind',
        label: 'Wind Vectors',
        description: 'Surface wind direction & speed',
        swatch: '#66f5d6',
      },
      {
        id: 'thermal',
        label: 'Thermal Hotspots',
        description: 'NASA FIRMS fire detections',
        swatch: '#ff6d00',
      },
    ],
  },
  {
    id: 'lifelines',
    title: 'LIFELINES & FACILITIES',
    shortLabel: 'Lifelines',
    icon: Building2,
    layers: [
      {
        id: 'facilities',
        label: 'Emergency Facilities',
        description: 'Hospitals, schools & refuges',
        swatch: '#00e676',
      },
      {
        id: 'lifelines',
        label: 'Ports & Airport',
        description: 'Benoni, Balbagon & RPMH',
        swatch: '#d4af37',
      },
      {
        id: 'roads',
        label: 'Evacuation Roads',
        description: 'Circumferential & inland spurs',
        swatch: '#e8e6e0',
      },
    ],
  },
  {
    id: 'history',
    title: 'ISLAND HISTORY',
    shortLabel: 'History',
    icon: Clock,
    layers: [
      {
        id: 'history_2001',
        label: '2001 Hubangon Flood',
        description: 'TS Nanang flash flood & debris',
        swatch: '#00e5ff',
      },
      {
        id: 'history_1951',
        label: '1951 Eruption Zone',
        description: 'Illustrative Hibok-Hibok extent',
        swatch: '#ff7043',
      },
      {
        id: 'history_1871',
        label: '1871 Old Vulcan',
        description: 'Sunken Cemetery subsidence',
        swatch: '#b388ff',
      },
    ],
  },
  {
    id: 'display',
    title: '3D DISPLAY',
    shortLabel: '3D Display',
    icon: Box,
    layers: [
      {
        id: 'terrain_3d',
        label: '3D Terrain Mesh',
        description: 'Elevated volcanic topography',
        swatch: '#d4af37',
      },
      {
        id: 'buildings_3d',
        label: 'Building Footprints',
        description: 'Extruded island structures',
        swatch: '#90caf9',
      },
      {
        id: 'boundaries',
        label: 'Barangay Boundaries',
        description: 'Municipal & barangay lines',
        swatch: '#f0d060',
      },
      {
        id: 'lgu_labels',
        label: 'LGU / Municipality Names',
        description: 'All 5 Camiguin LGUs on map',
        swatch: '#d4af37',
      },
      {
        id: 'barangay_labels',
        label: 'Barangay Names (All 58)',
        description: 'Every barangay name on map',
        swatch: '#e8f6ff',
      },
      {
        id: 'street_labels',
        label: 'Street & Place Names',
        description: 'All OSM streets, sitios & places',
        swatch: '#f5e6b3',
      },
    ],
  },
];

export function LeftLayerRail() {
  const {
    datasets,
    datasetsError,
    activeLayers,
    toggleLayer,
    setLayerGroup,
    applyLayerPreset,
    hazardOpacity,
    setHazardOpacity,
    liveNoahEnabled,
    setLiveNoahEnabled,
    liveNoahStatus,
    terrainExaggeration,
    setTerrainExaggeration,
    lang,
  } = useTwinStore();

  const polishCopy = getUiCopy(lang).polish;
  const activePreset = detectActiveSituationPreset(activeLayers);
  const presetLabel = (id: SituationPresetId): string => {
    switch (id) {
      case 'typhoon':
        return polishCopy.presetTyphoon;
      case 'volcano':
        return polishCopy.presetVolcano;
      case 'clean':
        return polishCopy.presetClean;
      default:
        return polishCopy.presetAll;
    }
  };

  const [openCategory, setOpenCategory] = useState<CategoryId | null>(null);

  useEffect(() => {
    if (!openCategory) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenCategory(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openCategory]);

  const currentCategory = LAYER_CATEGORIES.find((cat) => cat.id === openCategory) ?? null;

  return (
    <>
      <nav
        aria-label="Map layer categories"
        className="fixed left-3.5 top-1/2 z-30 flex items-center md:-translate-y-1/2 max-md:left-2 max-md:top-[104px]"
      >
        {/* Vertical ~44px floating rail */}
        <div className="lantaw-glass flex w-[44px] flex-col items-center gap-1 rounded-xl py-1.5 max-md:w-[40px] max-md:py-1">
          {LAYER_CATEGORIES.map((category) => {
            const Icon = category.icon;
            const activeCount = category.layers.filter((l) => activeLayers.has(l.id)).length;
            const isOpen = openCategory === category.id;

            return (
              <button
                key={category.id}
                type="button"
                onClick={() => setOpenCategory((prev) => (prev === category.id ? null : category.id))}
                aria-label={`${category.shortLabel} (${activeCount} active)`}
                aria-expanded={isOpen}
                title={category.title}
                className={`group relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg transition-colors max-md:h-9 max-md:w-8 ${
                  isOpen
                    ? 'bg-[rgba(212,175,55,0.16)] text-[#f0d060]'
                    : 'text-[#e8e6e0]/80 hover:bg-[rgba(245,240,224,0.08)] hover:text-[#f5f0e0]'
                }`}
              >
                {isOpen && (
                  <span
                    className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-[#d4af37] shadow-[0_0_8px_#d4af37]"
                    aria-hidden="true"
                  />
                )}
                <Icon className="h-[17px] w-[17px]" strokeWidth={1.75} />
                {activeCount > 0 && (
                  <span className="font-mono-hud pointer-events-none absolute -right-0.5 -top-0.5 flex h-[14px] min-w-[14px] items-center justify-center rounded-full border border-[#04040a] bg-[#00e5ff] px-1 text-[8px] font-bold leading-none text-[#04040a]">
                    {activeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Floating glass flyout popover (bottom sheet on mobile <768px) */}
      {currentCategory && (
        <aside
          key={currentCategory.id}
          aria-label={currentCategory.title}
          className="lantaw-glass-elevated lantaw-enter-left fixed z-30 rounded-xl p-3.5 md:left-[64px] md:top-1/2 md:-translate-y-1/2 md:w-[304px] max-md:fixed max-md:inset-x-2 max-md:bottom-9 max-md:top-auto max-md:z-40 max-md:flex max-md:max-h-[62vh] max-md:flex-col"
        >
          {/* 1-click Situation Presets */}
          <div className="mb-2.5 flex items-center justify-between gap-1.5 border-b border-[rgba(212,175,55,0.16)] pb-2">
            <span className="font-mono-hud shrink-0 text-[8px] font-semibold tracking-[0.14em] text-[#9b978e]">
              {polishCopy.presetsHeading}
            </span>
            <div className="flex items-center gap-1">
              {SITUATION_PRESETS.map((preset) => {
                const isActive = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => applyLayerPreset(preset.layers)}
                    className={`font-mono-hud cursor-pointer rounded border px-1.5 py-0.5 text-[8px] font-semibold tracking-[0.08em] transition-colors ${
                      isActive
                        ? 'border-[#d4af37] bg-[rgba(212,175,55,0.22)] text-[#f0d060]'
                        : 'border-[rgba(245,240,224,0.12)] text-[#9b978e] hover:border-[rgba(212,175,55,0.4)] hover:text-[#f5f0e0]'
                    }`}
                  >
                    {presetLabel(preset.id)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between border-b border-[rgba(212,175,55,0.2)] pb-2.5">
            <div className="flex items-center gap-2">
              <span className="font-mono-hud text-[10px] font-semibold tracking-[0.18em] text-[#f0d060]">
                {currentCategory.title}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setLayerGroup(
                    currentCategory.layers.map((l) => l.id),
                    true,
                  )
                }
                className="font-mono-hud cursor-pointer rounded border border-[rgba(212,175,55,0.28)] px-1.5 py-0.5 text-[8.5px] tracking-[0.12em] text-[#e8e6e0] transition-colors hover:border-[#d4af37] hover:text-[#f0d060]"
              >
                ALL
              </button>
              <button
                type="button"
                onClick={() =>
                  setLayerGroup(
                    currentCategory.layers.map((l) => l.id),
                    false,
                  )
                }
                className="font-mono-hud cursor-pointer rounded border border-[rgba(245,240,224,0.16)] px-1.5 py-0.5 text-[8.5px] tracking-[0.12em] text-[#9b978e] transition-colors hover:border-[rgba(245,240,224,0.38)] hover:text-[#f5f0e0]"
              >
                NONE
              </button>
              <button
                type="button"
                onClick={() => setOpenCategory(null)}
                aria-label="Close layer menu"
                className="ml-0.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded text-[#9b978e] transition-colors hover:bg-[rgba(245,240,224,0.08)] hover:text-[#f5f0e0]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {currentCategory.id === 'hazards' && (
            <button
              type="button"
              onClick={() => setLiveNoahEnabled(!liveNoahEnabled)}
              aria-pressed={liveNoahEnabled}
              className={`mt-2.5 flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                liveNoahEnabled && liveNoahStatus === 'live'
                  ? 'border-[rgba(0,229,255,0.42)] bg-[rgba(0,229,255,0.1)]'
                  : liveNoahEnabled && liveNoahStatus === 'fallback'
                    ? 'border-[rgba(255,149,0,0.42)] bg-[rgba(255,149,0,0.1)]'
                    : liveNoahEnabled
                      ? 'border-[rgba(212,175,55,0.36)] bg-[rgba(212,175,55,0.08)]'
                      : 'border-[rgba(245,240,224,0.12)] bg-[rgba(4,4,10,0.45)]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      liveNoahEnabled && liveNoahStatus === 'live'
                        ? 'bg-[#00e676] shadow-[0_0_6px_#00e676]'
                        : liveNoahEnabled && liveNoahStatus === 'fallback'
                          ? 'bg-[#ff9500]'
                          : liveNoahEnabled
                            ? 'bg-[#00e5ff]'
                            : 'bg-[#9b978e]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="font-mono-hud text-[9px] font-semibold tracking-[0.14em] text-[#f5f0e0]">
                    {liveNoahEnabled && liveNoahStatus === 'fallback'
                      ? 'OFFLINE FALLBACK'
                      : 'LIVE UP NOAH'}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-[9.5px] text-[#9b978e]">
                  {!liveNoahEnabled
                    ? 'Local GeoJSON active — click for PMTiles'
                    : liveNoahStatus === 'live'
                      ? 'PMTiles: flood, landslide & surge'
                      : liveNoahStatus === 'fallback'
                        ? 'PMTiles unreachable — using local GeoJSON'
                        : 'Connecting PMTiles — local GeoJSON active'}
                </div>
              </div>
              <span
                className={`font-mono-hud shrink-0 rounded border px-1.5 py-0.5 text-[7.5px] font-semibold tracking-[0.12em] ${
                  liveNoahEnabled && liveNoahStatus === 'live'
                    ? 'border-[rgba(0,230,118,0.4)] bg-[rgba(0,230,118,0.12)] text-[#00e676]'
                    : liveNoahEnabled && liveNoahStatus === 'fallback'
                      ? 'border-[rgba(255,149,0,0.4)] bg-[rgba(255,149,0,0.12)] text-[#ffb347]'
                      : liveNoahEnabled
                        ? 'border-[rgba(0,229,255,0.38)] bg-[rgba(0,229,255,0.12)] text-[#00e5ff]'
                        : 'border-[rgba(245,240,224,0.18)] bg-[rgba(4,4,10,0.6)] text-[#9b978e]'
                }`}
              >
                {liveNoahEnabled ? (liveNoahStatus === 'live' ? 'LIVE' : liveNoahStatus === 'fallback' ? 'LOCAL' : 'SYNC') : 'OFF'}
              </span>
            </button>
          )}

          <div className="lantaw-scroll mt-2.5 flex max-h-[300px] flex-col gap-1.5 overflow-y-auto pr-0.5">
            {currentCategory.layers.map((layer) => {
              const enabled = activeLayers.has(layer.id);
              const hazardStatus =
                currentCategory.id === 'hazards'
                  ? datasets?.manifest.categories[
                      layer.id as 'flood' | 'landslide' | 'storm_surge' | 'volcanic'
                    ]?.status
                  : undefined;

              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => toggleLayer(layer.id)}
                  aria-pressed={enabled}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    enabled
                      ? 'border-[rgba(212,175,55,0.36)] bg-[rgba(212,175,55,0.08)]'
                      : 'border-[rgba(245,240,224,0.08)] bg-[rgba(4,4,10,0.42)] hover:border-[rgba(245,240,224,0.18)]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: layer.swatch,
                        opacity: enabled ? 1 : 0.35,
                        boxShadow: enabled ? `0 0 8px ${layer.swatch}80` : 'none',
                      }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[12px] font-medium text-[#f5f0e0]">
                          {layer.label}
                        </span>
                      </div>
                      <div className="truncate text-[10px] text-[#9b978e]">
                        {layer.description}
                      </div>
                      {currentCategory.id === 'hazards' && (
                        <span
                          className={`font-mono-hud mt-1 inline-block rounded border px-1 py-px text-[7.5px] font-semibold tracking-[0.12em] ${
                            layer.id !== 'volcanic' && liveNoahEnabled && liveNoahStatus === 'live'
                              ? 'border-[rgba(0,229,255,0.38)] bg-[rgba(0,229,255,0.1)] text-[#00e5ff]'
                              : hazardStatus === 'available'
                                ? 'border-[rgba(0,230,118,0.34)] bg-[rgba(0,230,118,0.08)] text-[#00e676]'
                                : hazardStatus === 'unavailable' || Boolean(datasetsError)
                                  ? 'border-[rgba(255,149,0,0.38)] bg-[rgba(255,149,0,0.1)] text-[#ffb347]'
                                  : 'border-[rgba(245,240,224,0.14)] bg-[rgba(245,240,224,0.04)] text-[#9b978e]'
                          }`}
                        >
                          {layer.id === 'volcanic'
                            ? hazardStatus === 'available'
                              ? 'PHIVOLCS LOCAL'
                              : hazardStatus === 'unavailable' || Boolean(datasetsError)
                                ? 'UNAVAILABLE'
                                : 'SYNCING'
                            : liveNoahEnabled && liveNoahStatus === 'live'
                              ? 'UP NOAH LIVE'
                              : hazardStatus === 'available'
                                ? 'LOCAL FALLBACK'
                                : hazardStatus === 'unavailable' || Boolean(datasetsError)
                                  ? 'UNAVAILABLE'
                                  : 'SYNCING'}
                        </span>
                      )}
                    </div>
                  </div>
                  <span
                    className={`relative h-4 w-7 shrink-0 rounded-full border transition-colors ${
                      enabled
                        ? 'border-[#00e5ff] bg-[rgba(0,229,255,0.22)]'
                        : 'border-[rgba(245,240,224,0.2)] bg-[rgba(4,4,10,0.7)]'
                    }`}
                    aria-hidden="true"
                  >
                    <span
                      className={`absolute top-0.5 h-2.5 w-2.5 rounded-full transition-transform ${
                        enabled
                          ? 'translate-x-3.5 bg-[#00e5ff]'
                          : 'translate-x-0.5 bg-[#9b978e]'
                      }`}
                    />
                  </span>
                </button>
              );
            })}
          </div>

          {currentCategory.id === 'hazards' && (
            <div className="mt-3 border-t border-[rgba(212,175,55,0.18)] pt-2.5">
              <div className="font-mono-hud mb-1.5 flex items-center justify-between text-[9.5px] tracking-[0.12em]">
                <span className="text-[#9b978e]">OVERLAY OPACITY</span>
                <span className="text-[#f0d060]">{Math.round(hazardOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(hazardOpacity * 100)}
                aria-label="Hazard overlay opacity"
                onChange={(event) => setHazardOpacity(Number(event.target.value) / 100)}
                className="lantaw-slider"
              />
            </div>
          )}

          {currentCategory.id === 'display' && (
            <div className="mt-3 border-t border-[rgba(212,175,55,0.18)] pt-2.5">
              <div className="font-mono-hud mb-1.5 flex items-center justify-between text-[9.5px] tracking-[0.12em]">
                <span className="text-[#9b978e]">VERTICAL EXAGGERATION</span>
                <span className="text-[#f0d060]">{terrainExaggeration.toFixed(1)}×</span>
              </div>
              <input
                type="range"
                min={1.0}
                max={2.5}
                step={0.1}
                value={terrainExaggeration}
                aria-label="Terrain vertical exaggeration"
                onChange={(event) => setTerrainExaggeration(Number(event.target.value))}
                className="lantaw-slider"
              />
            </div>
          )}
        </aside>
      )}
    </>
  );
}
