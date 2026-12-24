import {
  getDisclaimer,
  type HazardCategory,
} from '@lantaw/core';
import {
  AlertTriangle,
  Ban,
  Car,
  CheckCircle2,
  ExternalLink,
  Footprints,
  MapPin,
  Navigation,
  Route,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo } from 'react';
import {
  buildGoogleMapsDirectionsUrl,
  extractRouteRoadSteps,
  formatRouteDistance,
} from '../../lib/simulators';
import { getUiCopy, type UiCopy } from '../../lib/uiCopy';
import { useTwinStore } from '../../state/useTwinStore';

const HAZARD_CHIP_CLASS: Record<HazardCategory, string> = {
  volcanic: 'border-[rgba(255,61,61,0.45)] bg-[rgba(255,61,61,0.14)] text-[#ff7b7b]',
  landslide: 'border-[rgba(255,149,0,0.45)] bg-[rgba(255,149,0,0.14)] text-[#ffb347]',
  flood: 'border-[rgba(0,184,212,0.45)] bg-[rgba(0,184,212,0.14)] text-[#4dd0e1]',
  storm_surge: 'border-[rgba(224,64,251,0.45)] bg-[rgba(224,64,251,0.14)] text-[#ea80fc]',
};

function getHazardShortLabel(category: HazardCategory, copy: UiCopy): string {
  switch (category) {
    case 'volcanic':
      return copy.categories.volcanicShort;
    case 'landslide':
      return copy.categories.landslideShort;
    case 'flood':
      return copy.categories.floodShort;
    case 'storm_surge':
      return copy.categories.stormSurgeShort;
  }
}

function formatCategoryLabel(raw: string): string {
  return raw.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function RouteDrawer() {
  const {
    datasets,
    datasetsError,
    selectedPin,
    blockedEdgeIds,
    toggleBlockedEdge,
    clearBlockedEdges,
    preferHazardFree,
    setPreferHazardFree,
    routeDestinationId,
    setRouteDestinationId,
    activeRouteResult: routeResult,
    alternativeRoutes,
    savedPlaces,
    mapControllerRef,
    setActiveDrawer,
    lang,
  } = useTwinStore();

  const copy = getUiCopy(lang);

  const destinationGroups = useMemo(() => {
    const pois = datasets?.pois.features ?? [];
    const hospitals = pois.filter((f) => f.properties.category === 'hospital');
    const ports = pois.filter(
      (f) => f.properties.category === 'port' || f.properties.category === 'airport',
    );
    const refuges = pois.filter(
      (f) =>
        f.properties.category === 'evacuation_center' ||
        f.properties.category === 'school' ||
        f.properties.category === 'barangay_hall',
    );
    return { hospitals, ports, refuges };
  }, [datasets]);

  const roadSteps = useMemo(
    () =>
      routeResult?.status === 'ok'
        ? extractRouteRoadSteps(routeResult.edgeIds, datasets?.roads ?? null)
        : [],
    [datasets?.roads, routeResult],
  );

  const edgeNameById = useMemo(() => {
    const map = new Map<string, string>();
    if (!datasets) return map;
    for (const feature of datasets.roads.features) {
      map.set(feature.properties.edge_id, feature.properties.name);
    }
    return map;
  }, [datasets]);

  const handleFocusDestination = () => {
    if (!routeResult?.destination) return;
    mapControllerRef.current?.flyTo({
      lat: routeResult.destination.lat,
      lng: routeResult.destination.lng,
      zoom: 14.4,
    });
  };

  return (
    <div className="space-y-3">
      {/* Hazard-free routing preference toggle */}
      <button
        type="button"
        role="switch"
        aria-checked={preferHazardFree}
        onClick={() => setPreferHazardFree(!preferHazardFree)}
        className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-lg border p-2.5 text-left transition-colors ${
          preferHazardFree
            ? 'border-[rgba(0,229,255,0.45)] bg-[rgba(0,229,255,0.1)]'
            : 'border-[rgba(245,240,224,0.14)] bg-[rgba(4,4,10,0.48)] hover:border-[rgba(212,175,55,0.34)]'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <ShieldCheck
            className={`h-4 w-4 shrink-0 ${preferHazardFree ? 'text-[#00e5ff]' : 'text-[#9b978e]'}`}
            strokeWidth={1.85}
          />
          <div className="min-w-0">
            <div className="text-[11.5px] font-medium text-[#f5f0e0]">
              {copy.route.preferHazardFreeTitle}
            </div>
            <div className="text-[10px] text-[#9b978e]">
              {copy.route.preferHazardFreeSubtitle}
            </div>
          </div>
        </div>
        <span
          className={`relative h-4 w-7 shrink-0 rounded-full border transition-colors ${
            preferHazardFree
              ? 'border-[#00e5ff] bg-[rgba(0,229,255,0.24)]'
              : 'border-[rgba(245,240,224,0.2)] bg-[rgba(4,4,10,0.7)]'
          }`}
          aria-hidden="true"
        >
          <span
            className={`absolute top-0.5 h-2.5 w-2.5 rounded-full transition-transform ${
              preferHazardFree
                ? 'translate-x-3.5 bg-[#00e5ff]'
                : 'translate-x-0.5 bg-[#9b978e]'
            }`}
          />
        </span>
      </button>

      {/* Target destination selector (Auto nearest refuge OR specific shelter/hospital/port/saved place) */}
      <div className="space-y-1 rounded-lg border border-[rgba(212,175,55,0.24)] bg-[rgba(4,4,10,0.52)] p-2.5">
        <label
          htmlFor="lantaw-route-destination"
          className="font-mono-hud block text-[8.5px] font-semibold tracking-[0.14em] text-[#f0d060]"
        >
          {copy.routeExtra.destinationLabel}
        </label>
        <select
          id="lantaw-route-destination"
          value={routeDestinationId ?? ''}
          onChange={(event) =>
            setRouteDestinationId(event.target.value ? event.target.value : null)
          }
          className="w-full cursor-pointer rounded-md border border-[rgba(245,240,224,0.18)] bg-[#080a14] px-2.5 py-1.5 text-[11px] text-[#f5f0e0] focus:border-[#d4af37] focus:outline-none"
        >
          <option value="">{copy.routeExtra.autoNearestOption}</option>
          {savedPlaces.length > 0 && (
            <optgroup label={copy.routeExtra.savedPlacesGroup}>
              {savedPlaces.map((place) => (
                <option key={place.id} value={`saved:${place.id}`}>
                  ★ {place.label}
                  {place.municipality ? ` (${place.municipality})` : ''}
                </option>
              ))}
            </optgroup>
          )}
          {destinationGroups.hospitals.length > 0 && (
            <optgroup label={copy.routeExtra.hospitalsGroup}>
              {destinationGroups.hospitals.map((f) => (
                <option key={f.properties.id} value={f.properties.id}>
                  {f.properties.name} · {f.properties.municipality}
                </option>
              ))}
            </optgroup>
          )}
          {destinationGroups.ports.length > 0 && (
            <optgroup label={copy.routeExtra.portsGroup}>
              {destinationGroups.ports.map((f) => (
                <option key={f.properties.id} value={f.properties.id}>
                  {f.properties.name} · {f.properties.municipality}
                </option>
              ))}
            </optgroup>
          )}
          {destinationGroups.refuges.length > 0 && (
            <optgroup label={copy.routeExtra.refugesGroup}>
              {destinationGroups.refuges.slice(0, 35).map((f) => (
                <option key={f.properties.id} value={f.properties.id}>
                  {f.properties.name} · {f.properties.municipality}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </div>

      {/* Road-blocking interaction cue */}
      <div className="rounded-lg border border-[rgba(212,175,55,0.2)] bg-[rgba(4,4,10,0.45)] px-2.5 py-2 text-[10.5px] leading-snug text-[#e8e6e0]/86">
        <span className="font-mono-hud mr-1.5 text-[9px] font-semibold tracking-[0.12em] text-[#f0d060]">
          {copy.route.simulateLabel}
        </span>
        {copy.route.simulateHint}
      </div>

      {/* Missing origin / dataset state */}
      {!datasets && datasetsError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[rgba(255,61,61,0.48)] bg-[rgba(255,61,61,0.12)] p-3 text-[11.5px] leading-relaxed text-[#ffb3b3]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff6b6b]" />
          <div>
            <div className="font-mono-hud text-[10px] font-semibold tracking-[0.15em] text-[#ff6b6b]">
              {copy.route.roadNetworkError}
            </div>
            <p className="mt-1 text-[11px] text-[#f5f0e0]/88">{datasetsError}</p>
          </div>
        </div>
      ) : !selectedPin ? (
        <div className="rounded-lg border border-[rgba(212,175,55,0.22)] bg-[rgba(4,4,10,0.5)] p-4 text-center">
          <MapPin className="mx-auto h-6 w-6 text-[#d4af37]/85" strokeWidth={1.65} />
          <div className="font-mono-hud mt-2 text-[10.5px] font-semibold tracking-[0.15em] text-[#f5f0e0]">
            {copy.route.noOriginTitle}
          </div>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#e8e6e0]/85">
            {copy.route.noOriginBody}
          </p>
          <button
            type="button"
            onClick={() => setActiveDrawer('search')}
            className="font-mono-hud mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#d4af37] bg-[rgba(212,175,55,0.14)] px-3 py-1.5 text-[10px] font-semibold tracking-[0.12em] text-[#f0d060] transition-colors hover:bg-[rgba(212,175,55,0.24)]"
          >
            <Search className="h-3.5 w-3.5" />
            <span>{copy.route.openSearch}</span>
          </button>
        </div>
      ) : !datasets ? (
        <div className="rounded-lg border border-[rgba(212,175,55,0.22)] bg-[rgba(4,4,10,0.5)] p-3">
          <div className="font-mono-hud text-[10px] tracking-[0.15em] text-[#f0d060]">
            {copy.route.loadingRoads}
          </div>
        </div>
      ) : routeResult?.status === 'ok' && routeResult.destination ? (
        <div className="space-y-2.5">
          {/* Destination card */}
          <div className="rounded-lg border border-[rgba(212,175,55,0.42)] bg-[rgba(212,175,55,0.08)] p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono-hud text-[8.5px] tracking-[0.14em] text-[#f0d060]">
                  {copy.route.recommendedRefugePrefix} ({formatCategoryLabel(routeResult.destination.category)})
                </div>
                <div className="mt-0.5 text-[13px] font-semibold leading-snug text-[#f5f0e0]">
                  {routeResult.destination.name}
                </div>
                <div className="mt-0.5 text-[10.5px] text-[#e8e6e0]/78">
                  {routeResult.destination.barangay}, {routeResult.destination.municipality}
                </div>
              </div>
              <button
                type="button"
                onClick={handleFocusDestination}
                aria-label={copy.route.focusDestinationAria}
                title={copy.route.focusDestinationAria}
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[rgba(212,175,55,0.38)] bg-[rgba(4,4,10,0.5)] text-[#f0d060] transition-colors hover:border-[#f0d060] hover:bg-[rgba(212,175,55,0.18)]"
              >
                <Navigation className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="font-mono-hud mt-2 inline-block rounded border border-[rgba(255,149,0,0.32)] bg-[rgba(255,149,0,0.09)] px-1.5 py-0.5 text-[8.5px] leading-snug text-[#ffb347]">
              {copy.route.osmDisclaimer}
            </div>
          </div>

          {/* Road-graph distance & ETA grid (uses routeResult.distanceMeters strictly) */}
          <div className="grid grid-cols-3 gap-1.5">
            <div className="rounded-lg border border-[rgba(212,175,55,0.28)] bg-[rgba(4,4,10,0.58)] px-2 py-2 text-center">
              <div className="font-mono-hud inline-flex items-center justify-center gap-1 text-[7.5px] tracking-[0.12em] text-[#9b978e]">
                <Route className="h-2.5 w-2.5 text-[#d4af37]" />
                <span>{copy.route.roadDistLabel}</span>
              </div>
              <div className="font-mono-hud mt-0.5 text-[12px] font-semibold text-[#f0d060]">
                {formatRouteDistance(routeResult.distanceMeters ?? 0)}
              </div>
            </div>
            <div className="rounded-lg border border-[rgba(245,240,224,0.12)] bg-[rgba(4,4,10,0.58)] px-2 py-2 text-center">
              <div className="font-mono-hud inline-flex items-center justify-center gap-1 text-[7.5px] tracking-[0.12em] text-[#9b978e]">
                <Car className="h-2.5 w-2.5 text-[#00e5ff]" />
                <span>{copy.route.driveLabel}</span>
              </div>
              <div className="font-mono-hud mt-0.5 text-[12px] font-semibold text-[#f5f0e0]">
                {routeResult.estimatedDriveMinutes !== null
                  ? `${routeResult.estimatedDriveMinutes} min`
                  : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-[rgba(245,240,224,0.12)] bg-[rgba(4,4,10,0.58)] px-2 py-2 text-center">
              <div className="font-mono-hud inline-flex items-center justify-center gap-1 text-[7.5px] tracking-[0.12em] text-[#9b978e]">
                <Footprints className="h-2.5 w-2.5 text-[#00e676]" />
                <span>{copy.route.walkLabel}</span>
              </div>
              <div className="font-mono-hud mt-0.5 text-[12px] font-semibold text-[#f5f0e0]">
                {routeResult.estimatedWalkMinutes !== null
                  ? `${routeResult.estimatedWalkMinutes} min`
                  : '—'}
              </div>
            </div>
          </div>

          {/* 1-click Google Maps Driving Handoff */}
          <a
            href={buildGoogleMapsDirectionsUrl(selectedPin, {
              lat: routeResult.destination.lat,
              lng: routeResult.destination.lng,
            })}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono-hud inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[rgba(0,229,255,0.44)] bg-[rgba(0,229,255,0.1)] px-2.5 py-2 text-[9px] font-semibold tracking-[0.12em] text-[#80f2ff] transition-colors hover:border-[#00e5ff] hover:bg-[rgba(0,229,255,0.2)]"
          >
            <Navigation className="h-3 w-3 shrink-0" />
            <span>{copy.routeExtra.googleMapsButton}</span>
            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
          </a>

          {/* Step-by-step road corridor breakdown */}
          {roadSteps.length > 0 && (
            <div className="space-y-1.5 rounded-lg border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.48)] p-2.5">
              <div className="font-mono-hud text-[8.5px] font-semibold tracking-[0.14em] text-[#d4af37]">
                {copy.routeExtra.roadStepsHeading}
              </div>
              <ol className="space-y-1 text-[10.5px]">
                {roadSteps.slice(0, 6).map((step, idx) => (
                  <li
                    key={`${step.roadName}-${idx}`}
                    className="flex items-center justify-between gap-2 text-[#e8e6e0]/90"
                  >
                    <span className="truncate">
                      <span className="font-mono-hud mr-1.5 text-[9px] text-[#9b978e]">
                        {idx + 1}.
                      </span>
                      {step.roadName}
                    </span>
                    <span className="font-mono-hud shrink-0 text-[9.5px] text-[#f0d060]">
                      {formatRouteDistance(step.distanceMeters)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Alternative nearby refuges comparison */}
          {alternativeRoutes.length > 1 && (
            <div className="space-y-1.5 rounded-lg border border-[rgba(212,175,55,0.2)] bg-[rgba(4,4,10,0.48)] p-2.5">
              <div className="font-mono-hud text-[8.5px] font-semibold tracking-[0.14em] text-[#f0d060]">
                {copy.routeExtra.alternativesHeading}
              </div>
              <div className="space-y-1">
                {alternativeRoutes.map((alt) => {
                  if (!alt.destination) return null;
                  const isCurrent = alt.destination.id === routeResult.destination?.id;
                  return (
                    <button
                      key={alt.destination.id}
                      type="button"
                      onClick={() =>
                        setRouteDestinationId(isCurrent ? null : alt.destination!.id)
                      }
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded border px-2 py-1.5 text-left transition-colors ${
                        isCurrent
                          ? 'border-[#d4af37] bg-[rgba(212,175,55,0.14)]'
                          : 'border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.58)] hover:border-[rgba(212,175,55,0.4)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[11px] font-medium text-[#f5f0e0]">
                          {alt.destination.name}
                        </div>
                        <div className="text-[9px] text-[#9b978e]">
                          {formatCategoryLabel(alt.destination.category)} ·{' '}
                          {alt.hazardsCrossed.length === 0
                            ? 'Clear path'
                            : `${alt.hazardsCrossed.length} hazard zone`}
                        </div>
                      </div>
                      <div className="font-mono-hud shrink-0 text-right text-[9.5px]">
                        <div className="font-semibold text-[#f0d060]">
                          {formatRouteDistance(alt.distanceMeters ?? 0)}
                        </div>
                        <div className="text-[8.5px] text-[#00e5ff]">
                          {alt.estimatedDriveMinutes ?? '—'}m
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Honest hazard-free fallback warning */}
          {(routeResult.hazardFreeUnavailable || routeResult.warning) && (
            <div className="flex items-start gap-2 rounded-lg border border-[rgba(255,149,0,0.44)] bg-[rgba(255,149,0,0.1)] p-2.5 text-[11px] leading-snug text-[#ffb347]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {lang === 'ceb'
                  ? copy.route.hazardFreeFallbackWarning
                  : (routeResult.warning ?? copy.route.hazardFreeFallbackWarning)}
              </span>
            </div>
          )}

          {/* Hazards crossed on active route */}
          <div className="rounded-lg border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.48)] p-2.5">
            <div className="font-mono-hud text-[8.5px] tracking-[0.14em] text-[#9b978e]">
              {copy.route.hazardsCrossedHeading}
            </div>
            {routeResult.hazardsCrossed.length === 0 ? (
              <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[#00e676]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{copy.route.noHazardsCrossed}</span>
              </div>
            ) : (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {routeResult.hazardsCrossed.map((category) => (
                  <span
                    key={category}
                    className={`font-mono-hud inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-semibold ${HAZARD_CHIP_CLASS[category]}`}
                  >
                    <AlertTriangle className="h-2.5 w-2.5" />
                    {getHazardShortLabel(category, copy)}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Destination hazard exposure warning */}
          {routeResult.destinationHazards.length > 0 && (
            <div className="rounded-lg border border-[rgba(255,61,61,0.42)] bg-[rgba(255,61,61,0.1)] p-2.5">
              <div className="font-mono-hud text-[8.5px] font-semibold tracking-[0.14em] text-[#ff7b7b]">
                {copy.route.destinationHazardHeading}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {routeResult.destinationHazards.map((category) => (
                  <span
                    key={category}
                    className={`font-mono-hud inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-semibold ${HAZARD_CHIP_CLASS[category]}`}
                  >
                    <AlertTriangle className="h-2.5 w-2.5" />
                    {getHazardShortLabel(category, copy)}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : routeResult?.status === 'unreachable' ? (
        <div
          role="alert"
          className="space-y-2 rounded-lg border border-[#ff3d3d] bg-[rgba(255,61,61,0.12)] p-3"
        >
          <div className="flex items-center gap-2 text-[#ff6b6b]">
            <Ban className="h-4 w-4 shrink-0" />
            <span className="font-mono-hud text-[10.5px] font-semibold tracking-[0.14em]">
              {copy.route.unreachableTitle}
            </span>
          </div>
          <p className="text-[11.5px] leading-relaxed text-[#f5f0e0]/92">
            {lang === 'ceb'
              ? copy.route.unreachableFallback
              : (routeResult.warning ?? copy.route.unreachableFallback)}
          </p>
          {routeResult.blockingEdgeIds.length > 0 && (
            <div className="space-y-1 border-t border-[rgba(255,61,61,0.28)] pt-2">
              <div className="font-mono-hud text-[8.5px] tracking-[0.12em] text-[#ff9a9a]">
                {copy.route.severedSegmentsHeading}
              </div>
              <ul className="space-y-1 text-[11px] text-[#f5f0e0]">
                {routeResult.blockingEdgeIds.map((edgeId) => (
                  <li key={edgeId} className="flex items-start justify-between gap-2">
                    <span className="truncate">{edgeNameById.get(edgeId) ?? edgeId}</span>
                    <span className="font-mono-hud shrink-0 text-[9px] text-[#ff9a9a]">
                      {edgeId}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-start gap-2 rounded-lg border border-[rgba(255,149,0,0.4)] bg-[rgba(255,149,0,0.09)] p-3 text-[11.5px] leading-relaxed text-[#ffb347]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {lang === 'ceb'
              ? copy.route.routeErrorFallback
              : (routeResult?.warning ?? copy.route.routeErrorFallback)}
          </span>
        </div>
      )}

      {/* Blocked road segments management */}
      <div className="space-y-2 rounded-lg border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.48)] p-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="font-mono-hud text-[9px] font-semibold tracking-[0.14em] text-[#f0d060]">
            {copy.route.blockedSegmentsPrefix} ({blockedEdgeIds.length})
          </div>
          {blockedEdgeIds.length > 0 && (
            <button
              type="button"
              onClick={clearBlockedEdges}
              className="font-mono-hud inline-flex cursor-pointer items-center gap-1 rounded border border-[rgba(255,61,61,0.4)] bg-[rgba(255,61,61,0.1)] px-2 py-0.5 text-[8.5px] font-semibold tracking-[0.08em] text-[#ff7b7b] transition-colors hover:bg-[rgba(255,61,61,0.2)]"
            >
              <Trash2 className="h-2.5 w-2.5" />
              <span>{copy.route.clearAllBlocks}</span>
            </button>
          )}
        </div>

        {blockedEdgeIds.length === 0 ? (
          <p className="text-[10.5px] text-[#9b978e]">
            {copy.route.noBlockedSegments}
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {blockedEdgeIds.map((edgeId) => (
              <span
                key={edgeId}
                className="inline-flex max-w-full items-center gap-1 rounded border border-[rgba(255,61,61,0.44)] bg-[rgba(255,61,61,0.14)] px-2 py-0.5 text-[10px] text-[#ffb3b3]"
              >
                <span className="truncate">{edgeNameById.get(edgeId) ?? edgeId}</span>
                <button
                  type="button"
                  onClick={() => toggleBlockedEdge(edgeId)}
                  aria-label={`${copy.route.removeBlockAriaPrefix} ${edgeNameById.get(edgeId) ?? edgeId}`}
                  className="shrink-0 cursor-pointer rounded-sm text-[#ff9a9a] hover:text-[#ffffff]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-lg border border-[rgba(245,240,224,0.08)] bg-[rgba(4,4,10,0.42)] p-2.5 text-[10px] leading-relaxed text-[#9b978e]">
        {getDisclaimer(lang)}
      </div>
    </div>
  );
}
