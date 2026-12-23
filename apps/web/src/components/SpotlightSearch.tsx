import { FLY_TO_PRESETS, isWithinCamiguinBounds } from '@lantaw/core';
import {
  Activity,
  Building2,
  Compass,
  Crosshair,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Route,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { findNearestQuakeToPlace } from '../lib/savedPlaces';
import {
  isCoordinatePairFormat,
  parseCoordinateQuery,
  searchCamiguin,
  type SearchResultItem,
} from '../lib/searchIndex';
import { getUiCopy } from '../lib/uiCopy';
import { useTwinStore } from '../state/useTwinStore';

const KIND_META: Record<
  SearchResultItem['kind'],
  { label: string; icon: LucideIcon; badgeClass: string }
> = {
  coordinate: {
    label: 'COORD',
    icon: Crosshair,
    badgeClass:
      'border-[rgba(0,229,255,0.4)] bg-[rgba(0,229,255,0.1)] text-[#00e5ff]',
  },
  barangay: {
    label: 'BRGY',
    icon: MapIcon,
    badgeClass:
      'border-[rgba(212,175,55,0.4)] bg-[rgba(212,175,55,0.12)] text-[#f0d060]',
  },
  municipality: {
    label: 'MUNI',
    icon: MapIcon,
    badgeClass:
      'border-[rgba(212,175,55,0.5)] bg-[rgba(212,175,55,0.16)] text-[#f0d060]',
  },
  preset: {
    label: 'PRESET',
    icon: Sparkles,
    badgeClass:
      'border-[rgba(240,208,96,0.34)] bg-[rgba(240,208,96,0.08)] text-[#e8e6e0]',
  },
  facility: {
    label: 'OSM',
    icon: Building2,
    badgeClass:
      'border-[rgba(0,230,118,0.36)] bg-[rgba(0,230,118,0.1)] text-[#00e676]',
  },
  street: {
    label: 'STREET',
    icon: Route,
    badgeClass:
      'border-[rgba(245,230,179,0.42)] bg-[rgba(245,230,179,0.1)] text-[#f5e6b3]',
  },
  place: {
    label: 'PLACE',
    icon: MapPin,
    badgeClass:
      'border-[rgba(0,229,255,0.36)] bg-[rgba(0,229,255,0.08)] text-[#80f2ff]',
  },
};

export function SpotlightSearch() {
  const {
    datasets,
    lang,
    telemetry,
    savedPlaces,
    deleteSavedPlace,
    setActiveDrawer,
    setSelectedPin,
    setSelectedBoundaryId,
    mapControllerRef,
  } = useTwinStore();
  const copy = getUiCopy(lang);

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  const results = useMemo(
    () => searchCamiguin(query, datasets),
    [query, datasets],
  );

  const liveQuakes = useMemo(
    () =>
      telemetry.quakes && telemetry.quakes.status !== 'unavailable'
        ? telemetry.quakes.data
        : [],
    [telemetry.quakes],
  );

  const matchingSavedPlaces = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (trimmed.length === 0) return savedPlaces;
    return savedPlaces.filter((place) => {
      const haystack = [
        place.label,
        place.barangay ?? '',
        place.municipality ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(trimmed);
    });
  }, [query, savedPlaces]);

  const outOfBoundsCoordQuery = useMemo(
    () =>
      query.trim().length > 0 &&
      isCoordinatePairFormat(query) &&
      parseCoordinateQuery(query) === null,
    [query],
  );

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const activeEl = listRef.current?.querySelector<HTMLElement>(
      `[data-result-index="${activeIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const handleClose = () => {
    setActiveDrawer(null);
  };

  const selectPointTarget = (opts: {
    lat: number;
    lng: number;
    zoom: number;
    pitch?: number;
    bearing?: number;
  }) => {
    const elevationM =
      mapControllerRef.current?.queryElevation(opts.lat, opts.lng) ?? null;
    const slopeDeg =
      mapControllerRef.current?.querySlope(opts.lat, opts.lng) ?? null;
    setSelectedBoundaryId(null);
    setSelectedPin({ lat: opts.lat, lng: opts.lng, elevationM, slopeDeg });
    mapControllerRef.current?.flyTo({
      lat: opts.lat,
      lng: opts.lng,
      zoom: opts.zoom,
      pitch: opts.pitch,
      bearing: opts.bearing,
    });
    setActiveDrawer('pin');
  };

  const handleSelectItem = (item: SearchResultItem) => {
    if (
      (item.kind === 'barangay' || item.kind === 'municipality') &&
      item.boundaryId
    ) {
      setSelectedPin(null);
      setSelectedBoundaryId(item.boundaryId);
      mapControllerRef.current?.flyTo({
        lat: item.lat,
        lng: item.lng,
        zoom: item.zoom,
      });
      setActiveDrawer('pin');
      return;
    }

    const matchingPreset =
      item.kind === 'preset'
        ? FLY_TO_PRESETS.find((preset) => `preset-${preset.id}` === item.id)
        : undefined;

    selectPointTarget({
      lat: item.lat,
      lng: item.lng,
      zoom: matchingPreset?.zoom ?? item.zoom,
      pitch: matchingPreset?.pitch,
      bearing: matchingPreset?.bearing,
    });
  };

  const handleUseMyLocation = () => {
    setLocationNotice(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationNotice(
        'Geolocation is unavailable in this browser — pick a barangay or click the island to inspect.',
      );
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        if (!isWithinCamiguinBounds({ lat, lng })) {
          setLocationNotice(
            'Your location is outside Camiguin Island — pick a barangay or click the island to inspect.',
          );
          return;
        }
        selectPointTarget({ lat, lng, zoom: 14.8 });
      },
      (error) => {
        setLocating(false);
        if (error.code === error.PERMISSION_DENIED) {
          setLocationNotice(
            'Location permission was denied — search a barangay or click directly on the map.',
          );
        } else {
          setLocationNotice(
            'Unable to determine your location right now — pick a barangay or enter coordinates.',
          );
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30_000 },
    );
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      handleClose();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (results.length > 0) {
        setActiveIndex((prev) => (prev + 1) % results.length);
      }
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (results.length > 0) {
        setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const target = results[activeIndex];
      if (target) {
        handleSelectItem(target);
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Spotlight Search"
      onClick={handleClose}
      className="fixed inset-0 z-40 flex items-start justify-center bg-[#04040a]/58 px-4 pt-[11vh] backdrop-blur-sm"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="lantaw-glass-elevated lantaw-enter-modal flex max-h-[76vh] w-full max-w-[580px] flex-col overflow-hidden rounded-2xl border border-[rgba(212,175,55,0.42)]"
      >
        {/* Header bar */}
        <div className="flex items-center justify-between border-b border-[rgba(212,175,55,0.18)] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Compass className="h-3.5 w-3.5 text-[#d4af37]" strokeWidth={1.8} />
            <span className="font-mono-hud text-[10px] font-semibold tracking-[0.22em] text-[#f0d060]">
              SPOTLIGHT SEARCH
            </span>
            <span className="font-mono-hud rounded border border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.08)] px-1.5 py-0.5 text-[8px] tracking-[0.14em] text-[#00e5ff]">
              CAMIGUIN
            </span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close search"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#9b978e] transition-colors hover:bg-[rgba(245,240,224,0.08)] hover:text-[#f5f0e0]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Search input */}
        <div className="flex items-center gap-3 border-b border-[rgba(245,240,224,0.08)] bg-[rgba(4,4,10,0.45)] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[#d4af37]" strokeWidth={1.9} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search barangay, hospital, port, Mt. Hibok-Hibok, or 9.2504, 124.7219"
            aria-label="Search Camiguin locations and coordinates"
            className="font-mono-hud w-full bg-transparent text-[13px] text-[#f5f0e0] placeholder:text-[#9b978e]/75 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search query"
              className="font-mono-hud cursor-pointer rounded border border-[rgba(245,240,224,0.16)] px-1.5 py-0.5 text-[9px] tracking-[0.1em] text-[#9b978e] hover:border-[rgba(245,240,224,0.34)] hover:text-[#f5f0e0]"
            >
              CLR
            </button>
          )}
        </div>

        {/* Quick location action + feedback */}
        <div className="border-b border-[rgba(245,240,224,0.08)] px-4 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={locating}
              className="font-mono-hud inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[rgba(0,229,255,0.36)] bg-[rgba(0,229,255,0.08)] px-3 py-1.5 text-[10px] font-medium tracking-[0.12em] text-[#00e5ff] transition-colors hover:border-[#00e5ff] hover:bg-[rgba(0,229,255,0.16)] disabled:cursor-wait disabled:opacity-70"
            >
              <LocateFixed className="h-3.5 w-3.5" strokeWidth={1.9} />
              <span>{locating ? 'LOCATING…' : 'USE MY LOCATION'}</span>
            </button>
            <span className="font-mono-hud text-[9px] tracking-[0.1em] text-[#9b978e]">
              BBOX 9.02–9.35°N · 124.55–124.90°E
            </span>
          </div>
          {locationNotice && (
            <p className="mt-2 rounded-md border border-[rgba(255,149,0,0.3)] bg-[rgba(255,149,0,0.08)] px-2.5 py-1.5 text-[11.5px] leading-snug text-[#f5f0e0]/90">
              {locationNotice}
            </p>
          )}
        </div>

        {/* Quick preset chips */}
        <div className="border-b border-[rgba(245,240,224,0.08)] px-4 py-2.5">
          <div className="font-mono-hud mb-1.5 text-[8.5px] tracking-[0.16em] text-[#9b978e]">
            QUICK JUMP PRESETS
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FLY_TO_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  selectPointTarget({
                    lat: preset.lat,
                    lng: preset.lng,
                    zoom: preset.zoom,
                    pitch: preset.pitch,
                    bearing: preset.bearing,
                  })
                }
                className="font-mono-hud cursor-pointer rounded-md border border-[rgba(212,175,55,0.24)] bg-[rgba(4,4,10,0.55)] px-2 py-1 text-[9.5px] tracking-[0.06em] text-[#e8e6e0] transition-colors hover:border-[#d4af37] hover:bg-[rgba(212,175,55,0.14)] hover:text-[#f0d060]"
              >
                {preset.label.replace('Old Vulcan / ', '')}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable saved places + live search results */}
        <div className="lantaw-scroll flex-1 overflow-y-auto">
          {(matchingSavedPlaces.length > 0 || query.trim() === '') && (
            <div className="border-b border-[rgba(212,175,55,0.14)] px-2.5 py-2">
              <div className="font-mono-hud flex items-center justify-between px-1.5 pb-1.5 text-[8.5px] font-semibold tracking-[0.16em] text-[#d4af37]">
                <span className="inline-flex items-center gap-1">
                  <Star className="h-2.5 w-2.5 fill-current text-[#f0d060]" />
                  <span>{copy.savedPlaces.sectionTitle}</span>
                </span>
                <span className="text-[#9b978e]">{savedPlaces.length}/10</span>
              </div>

              {matchingSavedPlaces.length === 0 ? (
                <p className="px-1.5 pb-0.5 text-[11px] leading-snug text-[#9b978e]">
                  {copy.savedPlaces.emptyHint}
                </p>
              ) : (
                <div className="space-y-1">
                  {matchingSavedPlaces.map((place) => {
                    const nearest = findNearestQuakeToPlace(place, liveQuakes);
                    const subtitle =
                      place.barangay && place.municipality
                        ? `${place.barangay}, ${place.municipality}`
                        : place.municipality ??
                          `${place.lat.toFixed(4)}°N, ${place.lng.toFixed(4)}°E`;

                    return (
                      <div
                        key={place.id}
                        className="flex items-center gap-1.5 rounded-lg border border-[rgba(212,175,55,0.22)] bg-[rgba(212,175,55,0.06)] px-2 py-1.5 transition-colors hover:border-[rgba(212,175,55,0.48)] hover:bg-[rgba(212,175,55,0.12)]"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            selectPointTarget({
                              lat: place.lat,
                              lng: place.lng,
                              zoom: 14.8,
                            })
                          }
                          className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 text-left"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[rgba(212,175,55,0.44)] bg-[rgba(4,4,10,0.72)] text-[#f0d060]">
                              <Star className="h-3 w-3 fill-current" />
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-[12.5px] font-medium text-[#f5f0e0]">
                                {place.label}
                              </div>
                              <div className="truncate text-[10.5px] text-[#9b978e]">
                                {subtitle}
                              </div>
                            </div>
                          </div>
                          {nearest ? (
                            <span className="font-mono-hud inline-flex shrink-0 items-center gap-1 rounded border border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.08)] px-1.5 py-0.5 text-[8.5px] text-[#00e5ff]">
                              <Activity className="h-2.5 w-2.5" />
                              <span>
                                M{nearest.quake.magnitude.toFixed(1)} ·{' '}
                                {nearest.distanceKm.toFixed(1)} km
                              </span>
                            </span>
                          ) : (
                            <span className="font-mono-hud shrink-0 rounded border border-[rgba(245,240,224,0.1)] px-1.5 py-0.5 text-[8px] text-[#9b978e]">
                              {copy.savedPlaces.noQuakeLabel}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSavedPlace(place.id)}
                          aria-label={`${copy.savedPlaces.removeAriaPrefix} ${place.label}`}
                          className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded border border-transparent text-[#9b978e] transition-colors hover:border-[rgba(255,61,61,0.4)] hover:bg-[rgba(255,61,61,0.1)] hover:text-[#ff6b6b]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Live search results */}
          <ul
            ref={listRef}
            role="listbox"
            aria-label="Search results"
            className="space-y-1 px-2.5 py-2"
          >
          {outOfBoundsCoordQuery && (
            <li className="rounded-lg border border-[rgba(255,149,0,0.3)] bg-[rgba(255,149,0,0.08)] px-3 py-2.5 text-[12px] leading-snug text-[#f5f0e0]/90">
              Those coordinates are outside Camiguin Island coverage (9.02–9.35°N,
              124.55–124.90°E). Try a point on Camiguin or select a barangay below.
            </li>
          )}

          {results.length === 0 && !outOfBoundsCoordQuery && (
            <li className="flex flex-col items-center gap-1.5 px-4 py-8 text-center">
              <MapPin className="h-5 w-5 text-[#9b978e]/70" />
              <div className="text-[12.5px] text-[#e8e6e0]">
                No matches for &ldquo;{query.trim()}&rdquo;
              </div>
              <div className="text-[11px] text-[#9b978e]">
                Try a barangay (e.g. Agoho), hospital, port, or lat, lng inside Camiguin.
              </div>
            </li>
          )}

          {results.map((item, index) => {
            const meta = KIND_META[item.kind];
            const Icon = meta.icon;
            const isActive = index === activeIndex;

            return (
              <li key={item.id} role="option" aria-selected={isActive}>
                <button
                  type="button"
                  data-result-index={index}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => handleSelectItem(item)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                    isActive
                      ? 'border-[rgba(212,175,55,0.52)] bg-[rgba(212,175,55,0.12)]'
                      : 'border-transparent bg-transparent hover:bg-[rgba(245,240,224,0.05)]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${
                        isActive
                          ? 'border-[rgba(212,175,55,0.45)] bg-[rgba(212,175,55,0.14)] text-[#f0d060]'
                          : 'border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.6)] text-[#9b978e]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-[#f5f0e0]">
                        {item.title}
                      </div>
                      <div className="truncate text-[11px] text-[#9b978e]">
                        {item.subtitle}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`font-mono-hud rounded border px-1.5 py-0.5 text-[8.5px] font-semibold tracking-[0.12em] ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
        </div>

        {/* Footer key hints */}
        <div className="font-mono-hud flex items-center justify-between border-t border-[rgba(212,175,55,0.16)] bg-[rgba(4,4,10,0.62)] px-4 py-2 text-[9.5px] tracking-[0.12em] text-[#9b978e]">
          <span>↑↓ move · ↵ go · Esc close</span>
          <span className="text-[#d4af37]/80">
            {results.length} {results.length === 1 ? 'RESULT' : 'RESULTS'}
          </span>
        </div>
      </div>
    </div>
  );
}
