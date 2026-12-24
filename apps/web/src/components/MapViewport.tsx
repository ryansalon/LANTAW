import {
  buildParBoundaryGeoJson,
  CAMIGUIN_CENTER,
  findBarangayAtPoint,
  HIBOK_HIBOK_CRATER,
  type EvacuationRouteResult,
  type HazardCategory,
  type HazardFeature,
} from '@lantaw/core';
import type { Feature, FeatureCollection, MultiPolygon, Point, Polygon } from 'geojson';
import maplibregl, {
  AttributionControl,
  Map as MapLibreMap,
  Marker,
  ScaleControl,
  type ExpressionSpecification,
  type GeoJSONSource,
  type RasterDEMSourceSpecification,
  type RasterTileSource,
} from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { setFocusedQuakeId } from '../hooks/useTelemetryFeeds';
import {
  buildBoundaryLabelPointsGeoJson,
  buildOffshoreIsletsGeoJson,
  getBoundaryLabelPaint,
  getOffshoreIsletLabelPaint,
} from '../lib/boundaryLabels';
import {
  getStreetAndPlaceLabelPaint,
  splitPlacesAndStreets,
} from '../lib/placeLabels';
import {
  getAssetBaseUrl,
  resolveDatasetUrl,
  type LoadedCamiguinDatasets,
} from '../lib/dataLoader';
import { detectDevicePerfProfile } from '../lib/devicePerf';
import {
  buildIntroBeaconGeoJson,
  globeSpinEasing,
  INTRO_BOOT_MAX_MS,
  INTRO_BOOT_MIN_MS,
  INTRO_LOCK_HOLD_MS,
  INTRO_WAYPOINTS,
} from '../lib/introSequence';
import {
  applyBasemapMode,
  BASEMAP_BACKGROUND_ID,
  buildTwinBaseStyle,
  DEFAULT_TERRAIN_PMTILES_URL,
  ensurePmtilesProtocol,
  resolveTerrainTileUrl,
  TERRAIN_HILLSHADE_LAYER_ID,
  TERRAIN_SOURCE_ID,
} from '../lib/mapStyles';
import {
  NOAH_ALL_SOURCE_LAYERS,
  NOAH_PMTILES_URL,
  NOAH_SOURCE_ATTRIBUTION,
  NOAH_SOURCE_ID,
  NOAH_VECTOR_LAYER_SPECS,
  noahFillLayerId,
  noahLineLayerId,
  normalizeNoahVectorFeature,
  pointInHazardGeometry,
} from '../lib/noahLive';
import {
  buildMeasurePathGeoJson,
} from '../lib/measureTerrain';
import type { SavedPlace } from '../lib/savedPlaces';
import {
  buildSurgeWaterGeoJson,
  type HistoricalEraSelection,
} from '../lib/simulators';
import {
  computeSlopeDegrees,
  DEFAULT_SLOPE_STEP_METERS,
  offsetPointMeters,
} from '../lib/terrainSlope';
import type { BasemapMode, DrawerId, LayerId } from '../lib/urlState';
import {
  buildVolcanicPeaksGeoJson,
  getVolcanicPeakLabelPaint,
} from '../lib/volcanicPeaks';
import {
  buildThermalScanBoundsGeoJson,
  DEMO_THERMAL_HOTSPOTS,
  isDemoThermalHotspot,
  parseRainViewerResponse,
  RAINVIEWER_MAPS_URL,
  RAINVIEWER_MAX_ZOOM,
} from '../lib/weatherVisuals';
import {
  useTwinStore,
  type LiveNoahStatus,
  type MapController,
  type TelemetryState,
} from '../state/useTwinStore';
import { WindStreamOverlay } from './WindStreamOverlay';

const ISLAND_HOME_ZOOM = 11.4;
const ISLAND_HOME_PITCH_3D = 52;
const ISLAND_HOME_BEARING_3D = -18;
const INTRO_START_ZOOM = 8.5;
const INTRO_START_PITCH = 25;
const ISLAND_MIN_ZOOM = 7.5;
const REGIONAL_MIN_ZOOM = 6.2;
const PAR_MIN_ZOOM = 3.5;
const REGION_MAX_BOUNDS: [[number, number], [number, number]] = [
  [123.7, 8.3],
  [125.7, 10.1],
];
const SEISMIC_MAX_BOUNDS: [[number, number], [number, number]] = [
  [121.8, 6.2],
  [127.6, 12.1],
];
const PAR_MAX_BOUNDS: [[number, number], [number, number]] = [
  [108, 2],
  [142, 28],
];

function isInsideBounds(
  lng: number,
  lat: number,
  bounds: [[number, number], [number, number]],
): boolean {
  return (
    lng >= bounds[0][0] &&
    lng <= bounds[1][0] &&
    lat >= bounds[0][1] &&
    lat <= bounds[1][1]
  );
}

function isIgnorableMapTileError(event: unknown): boolean {
  if (!event || typeof event !== 'object') return false;
  const ev = event as { error?: unknown };
  const err =
    ev.error && typeof ev.error === 'object'
      ? (ev.error as { message?: unknown; name?: unknown; status?: unknown })
      : null;
  const status = typeof err?.status === 'number' ? err.status : null;
  if (status !== null && (status === 0 || status >= 400)) {
    return true;
  }
  const name = typeof err?.name === 'string' ? err.name : '';
  if (name === 'AbortError' || name === 'AJAXError') {
    return true;
  }
  const message =
    typeof err?.message === 'string'
      ? err.message
      : typeof ev.error === 'string'
        ? ev.error
        : '';
  return /failed to fetch|networkerror|load failed|abort(?:ed)?|timed?\s*out|pmtiles|glyphs?|sprites?|tiles?|\.pbf|\.png|\.jpg|\.webp|\b(?:403|404|429|5\d\d)\b|ajaxerror/i.test(
    message,
  );
}

const SRC_HAZARDS = 'camiguin-hazards';
const SRC_BOUNDARIES = 'camiguin-boundaries';
const SRC_LGU_LABELS = 'camiguin-lgu-labels';
const SRC_BRGY_LABELS = 'camiguin-barangay-labels';
const SRC_ROADS = 'camiguin-roads-base';
const SRC_BUILDINGS = 'camiguin-buildings';
const SRC_HIBOK = 'hibok-zone';
const SRC_HIBOK_LABELS = 'hibok-zone-labels';
const SRC_VOLCANIC_PEAKS = 'camiguin-volcanic-peaks';
const SRC_OFFSHORE_ISLETS = 'camiguin-offshore-islets';
const SRC_STREET_LABELS = 'camiguin-street-labels';
const SRC_MAJOR_PLACE_LABELS = 'camiguin-major-place-labels';
const SRC_LOCAL_PLACE_LABELS = 'camiguin-local-place-labels';
const SRC_INTRO_BEACON = 'lantaw-intro-beacon';
const SRC_POIS = 'camiguin-pois';
const SRC_HISTORY_ZONES = 'camiguin-history-zones';
const SRC_SURGE_WATER = 'camiguin-surge-water';
const SRC_ROUTE_NETWORK = 'camiguin-route-network';
const SRC_ACTIVE_ROUTE = 'camiguin-active-route';
const SRC_ROUTE_DEST = 'camiguin-route-destination';
const SRC_QUAKES = 'telemetry-quakes';
const SRC_WEATHER_RAIN = 'telemetry-weather-rain';
const SRC_WEATHER_WIND = 'telemetry-weather-wind';
const SRC_THERMAL = 'telemetry-thermal';
const SRC_THERMAL_SCAN = 'lantaw-thermal-scan';
const SRC_RAIN_RADAR = 'lantaw-rain-radar';
const SRC_PAR_BOUNDARY = 'telemetry-par-boundary';
const SRC_CYCLONES = 'telemetry-cyclones';
const SRC_MEASURE_PATH = 'lantaw-measure-path';
const WIND_ARROW_IMAGE_ID = 'lantaw-wind-arrow';
const RAIN_RADAR_REFRESH_MS = 10 * 60 * 1000;
const RAIN_RADAR_STEP_MS = 650;

const HAZARD_STYLES: ReadonlyArray<{
  category: HazardCategory;
  fill: string;
  outline: string;
}> = [
  { category: 'volcanic', fill: '#ff3d3d', outline: '#d50000' },
  { category: 'landslide', fill: '#ff9500', outline: '#e65100' },
  { category: 'flood', fill: '#00b8d4', outline: '#0288d1' },
  { category: 'storm_surge', fill: '#e040fb', outline: '#aa00ff' },
];

const FACILITY_CATEGORIES = ['hospital', 'evacuation_center', 'school', 'barangay_hall'];
const LIFELINE_CATEGORIES = ['port', 'airport', 'landmark'];

const LAYER_IDS = {
  boundariesMuni: 'camiguin-boundaries-muni',
  boundariesBrgy: 'camiguin-boundaries-brgy',
  lguLabels: 'camiguin-lgu-labels-layer',
  barangayLabels: 'camiguin-barangay-labels-layer',
  volcanicPeaks: 'camiguin-volcanic-peaks-label',
  offshoreIslets: 'camiguin-offshore-islets-label',
  streetLabels: 'camiguin-street-labels-layer',
  majorPlaceLabels: 'camiguin-major-place-labels-layer',
  localPlaceLabels: 'camiguin-local-place-labels-layer',
  introBeaconGlow: 'lantaw-intro-beacon-glow',
  introBeaconRing: 'lantaw-intro-beacon-ring',
  introBeaconCore: 'lantaw-intro-beacon-core',
  boundarySelectedFill: 'camiguin-boundary-selected-fill',
  boundarySelectedGlow: 'camiguin-boundary-selected-glow',
  boundarySelectedLine: 'camiguin-boundary-selected-line',
  hibokFill: 'hibok-zone-fill',
  hibokLine: 'hibok-zone-line',
  hibokLabel: 'hibok-zone-label',
  roadsCasing: 'camiguin-roads-casing',
  roadsLine: 'camiguin-roads-line',
  buildings3d: 'camiguin-buildings-3d',
  history2001Fill: 'camiguin-history-2001-fill',
  history2001Glow: 'camiguin-history-2001-glow',
  history2001Line: 'camiguin-history-2001-line',
  history1951Fill: 'camiguin-history-1951-fill',
  history1951Glow: 'camiguin-history-1951-glow',
  history1951Line: 'camiguin-history-1951-line',
  history1871Fill: 'camiguin-history-1871-fill',
  history1871Glow: 'camiguin-history-1871-glow',
  history1871Line: 'camiguin-history-1871-line',
  surgeWaterBand1: 'camiguin-surge-water-band-1',
  surgeWaterBand2: 'camiguin-surge-water-band-2',
  surgeWaterBand3: 'camiguin-surge-water-band-3',
  surgeWaterBand4: 'camiguin-surge-water-band-4',
  routeNetworkHit: 'camiguin-route-network-hit',
  routeNetworkPassable: 'camiguin-route-network-passable',
  routeNetworkBlockedGlow: 'camiguin-route-network-blocked-glow',
  routeNetworkBlocked: 'camiguin-route-network-blocked',
  activeRouteGlow: 'camiguin-active-route-glow',
  activeRouteCasing: 'camiguin-active-route-casing',
  activeRouteLine: 'camiguin-active-route-line',
  routeDestHalo: 'camiguin-route-dest-halo',
  routeDestCore: 'camiguin-route-dest-core',
  poisFacilitiesCircle: 'camiguin-pois-facilities-circle',
  poisFacilitiesLabel: 'camiguin-pois-facilities-label',
  poisLifelinesCircle: 'camiguin-pois-lifelines-circle',
  poisLifelinesLabel: 'camiguin-pois-lifelines-label',
  quakesPulse: 'telemetry-quakes-pulse',
  quakesRing: 'telemetry-quakes-ring',
  quakesCore: 'telemetry-quakes-core',
  quakesLabel: 'telemetry-quakes-label',
  weatherRainCircle: 'telemetry-weather-rain-circle',
  weatherRainLabel: 'telemetry-weather-rain-label',
  weatherWindArrow: 'telemetry-weather-wind-arrow',
  rainRadar: 'lantaw-rain-radar',
  thermalScanBbox: 'lantaw-thermal-scan-bbox',
  thermalScanCorners: 'lantaw-thermal-scan-corners',
  thermalScanReticle: 'lantaw-thermal-scan-reticle',
  thermalScanCrosshair: 'lantaw-thermal-scan-crosshair',
  thermalScanLabel: 'lantaw-thermal-scan-label',
  thermalGlow: 'telemetry-thermal-glow',
  thermalCore: 'telemetry-thermal-core',
  thermalLabel: 'telemetry-thermal-label',
  parLine: 'telemetry-par-line',
  parLabel: 'telemetry-par-label',
  cycloneHalo: 'telemetry-cyclone-halo',
  cycloneCore: 'telemetry-cyclone-core',
  cycloneLabel: 'telemetry-cyclone-label',
  measureLine: 'lantaw-measure-line',
  measurePoints: 'lantaw-measure-points',
  measureLabels: 'lantaw-measure-labels',
} as const;

function hazardFillLayerId(category: HazardCategory): string {
  return `camiguin-hazard-fill-${category}`;
}

function hazardLineLayerId(category: HazardCategory): string {
  return `camiguin-hazard-line-${category}`;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function createPinMarkerElement(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'lantaw-pin-reticle';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `
    <span class="lantaw-pin-pulse"></span>
    <span class="lantaw-pin-ring"></span>
    <span class="lantaw-pin-dot"></span>
  `;
  return el;
}

function createSavedPlaceMarkerElement(
  place: SavedPlace,
  onSelect: (place: SavedPlace) => void,
): HTMLElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'lantaw-saved-pin';
  btn.setAttribute('aria-label', place.label);
  btn.title = place.barangay
    ? `${place.label} (${place.barangay}${place.municipality ? `, ${place.municipality}` : ''})`
    : place.label;

  const badge = document.createElement('span');
  badge.className = 'lantaw-saved-pin-badge';
  badge.setAttribute('aria-hidden', 'true');
  const svgNs = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('width', '13');
  svg.setAttribute('height', '13');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'currentColor');
  const path = document.createElementNS(svgNs, 'path');
  path.setAttribute('d', 'M12 3L3 10.5V21h6.5v-6h5v6H21V10.5L12 3z');
  svg.appendChild(path);
  badge.appendChild(svg);

  const label = document.createElement('span');
  label.className = 'lantaw-saved-pin-label';
  label.textContent = place.label;

  btn.appendChild(badge);
  btn.appendChild(label);

  btn.addEventListener('click', (event) => {
    event.stopPropagation();
    onSelect(place);
  });

  return btn;
}

function createCircleRing(
  centerLng: number,
  centerLat: number,
  radiusKm: number,
  steps = 72,
): [number, number][] {
  const earthRadiusKm = 6371;
  const latRad = (centerLat * Math.PI) / 180;
  const coords: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const dLat = ((radiusKm * Math.sin(angle)) / earthRadiusKm) * (180 / Math.PI);
    const dLng =
      ((radiusKm * Math.cos(angle)) / (earthRadiusKm * Math.cos(latRad))) * (180 / Math.PI);
    coords.push([centerLng + dLng, centerLat + dLat]);
  }
  return coords;
}

function buildHibokZonesGeoJson(): {
  polygons: FeatureCollection<Polygon, { radiusKm: number; label: string }>;
  labels: FeatureCollection<Point, { label: string }>;
} {
  const { lng, lat } = HIBOK_HIBOK_CRATER;
  const ring4 = createCircleRing(lng, lat, 4);
  const ring6 = createCircleRing(lng, lat, 6);

  const polygons: FeatureCollection<Polygon, { radiusKm: number; label: string }> = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { radiusKm: 6, label: '6 KM REF' },
        geometry: { type: 'Polygon', coordinates: [ring6] },
      },
      {
        type: 'Feature',
        properties: { radiusKm: 4, label: '4 KM PDZ REF' },
        geometry: { type: 'Polygon', coordinates: [ring4] },
      },
    ],
  };

  const labelPoint = (radiusKm: number, label: string): Feature<Point, { label: string }> => {
    const dLat = (radiusKm / 6371) * (180 / Math.PI);
    return {
      type: 'Feature',
      properties: { label },
      geometry: { type: 'Point', coordinates: [lng, lat - dLat] },
    };
  };

  const labels: FeatureCollection<Point, { label: string }> = {
    type: 'FeatureCollection',
    features: [
      labelPoint(4, '4 KM PDZ REF'),
      labelPoint(6, '6 KM REF'),
    ],
  };

  return { polygons, labels };
}

function upsertGeoJsonSource(
  map: MapLibreMap,
  sourceId: string,
  data: FeatureCollection,
): void {
  const existing = map.getSource(sourceId) as GeoJSONSource | undefined;
  if (existing) {
    existing.setData(data);
    return;
  }
  map.addSource(sourceId, { type: 'geojson', data });
}

function ensureWindArrowImage(map: MapLibreMap): void {
  if (map.hasImage(WIND_ARROW_IMAGE_ID)) return;
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  // North-pointing chevron arrow; rotated in MapLibre via icon-rotate to wind target bearing.
  ctx.moveTo(16, 4);
  ctx.lineTo(25, 25);
  ctx.lineTo(16, 20);
  ctx.lineTo(7, 25);
  ctx.closePath();
  ctx.fill();

  const imgData = ctx.getImageData(0, 0, size, size);
  map.addImage(
    WIND_ARROW_IMAGE_ID,
    { width: size, height: size, data: imgData.data },
    { sdf: true },
  );
}

function buildQuakesGeoJson(telemetry: TelemetryState): FeatureCollection<Point> {
  const items =
    telemetry.quakes && telemetry.quakes.status !== 'unavailable'
      ? telemetry.quakes.data
      : [];
  return {
    type: 'FeatureCollection',
    features: items.map((q) => ({
      type: 'Feature',
      properties: {
        id: q.id,
        magnitude: q.magnitude,
        magLabel: `M${q.magnitude.toFixed(1)}`,
        depthKm: q.depthKm,
        place: q.place,
        distanceKm: q.distanceKm,
        source: q.source,
      },
      geometry: { type: 'Point', coordinates: [q.lng, q.lat] },
    })),
  };
}

function buildWeatherRainGeoJson(telemetry: TelemetryState): FeatureCollection<Point> {
  const points =
    telemetry.weather && telemetry.weather.status !== 'unavailable'
      ? telemetry.weather.data.points
      : [];
  return {
    type: 'FeatureCollection',
    features: points.map((p) => ({
      type: 'Feature',
      properties: {
        rainMmH: p.rainMmH,
        rainLabel: `${p.rainMmH.toFixed(1)} mm/h`,
        temperatureC: p.temperatureC,
      },
      geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
    })),
  };
}

function buildWeatherWindGeoJson(telemetry: TelemetryState): FeatureCollection<Point> {
  const points =
    telemetry.weather && telemetry.weather.status !== 'unavailable'
      ? telemetry.weather.data.points
      : [];
  return {
    type: 'FeatureCollection',
    features: points.map((p) => ({
      type: 'Feature',
      properties: {
        windSpeedKmh: p.windSpeedKmh,
        windDirDeg: p.windDirDeg,
        // Meteorological windDirDeg indicates origin; rotate 180 deg to point downwind.
        arrowBearingDeg: (p.windDirDeg + 180) % 360,
      },
      geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
    })),
  };
}

function buildThermalGeoJson(
  telemetry: TelemetryState,
  thermalDemoMode: boolean,
): FeatureCollection<Point> {
  const liveHotspots =
    telemetry.thermal && telemetry.thermal.status !== 'unavailable'
      ? telemetry.thermal.data
      : [];
  const hotspots =
    liveHotspots.length > 0
      ? liveHotspots
      : thermalDemoMode
        ? DEMO_THERMAL_HOTSPOTS
        : [];
  return {
    type: 'FeatureCollection',
    features: hotspots.map((h) => {
      const demo = isDemoThermalHotspot(h);
      return {
        type: 'Feature',
        properties: {
          id: h.id,
          frp: h.frp,
          brightness: h.brightness,
          satellite: h.satellite,
          isDemo: demo,
          badgeLabel: demo ? 'DEMO · NOT LIVE' : `FRP ${h.frp.toFixed(1)} MW`,
        },
        geometry: { type: 'Point', coordinates: [h.lng, h.lat] },
      };
    }),
  };
}

function syncRainRadarLayer(
  map: MapLibreMap,
  tileUrl: string | null,
  visible: boolean,
  currentUrlRef: { current: string | null },
): void {
  if (!visible || !tileUrl) {
    setLayerVisibility(map, LAYER_IDS.rainRadar, false);
    return;
  }

  const existingSource = map.getSource(SRC_RAIN_RADAR) as RasterTileSource | undefined;
  if (!existingSource) {
    map.addSource(SRC_RAIN_RADAR, {
      type: 'raster',
      tiles: [tileUrl],
      tileSize: 256,
      maxzoom: RAINVIEWER_MAX_ZOOM,
    });
    currentUrlRef.current = tileUrl;
  } else if (currentUrlRef.current !== tileUrl) {
    if (typeof existingSource.setTiles === 'function') {
      existingSource.setTiles([tileUrl]);
      currentUrlRef.current = tileUrl;
    }
  }

  if (!map.getLayer(LAYER_IDS.rainRadar)) {
    const beforeId =
      [
        LAYER_IDS.boundariesBrgy,
        LAYER_IDS.roadsCasing,
        LAYER_IDS.poisFacilitiesCircle,
      ].find((id) => Boolean(map.getLayer(id))) ?? undefined;
    map.addLayer(
      {
        id: LAYER_IDS.rainRadar,
        type: 'raster',
        source: SRC_RAIN_RADAR,
        layout: { visibility: 'visible' },
        paint: {
          'raster-opacity': 0.62,
          'raster-fade-duration': 200,
        },
      },
      beforeId,
    );
  } else {
    map.setLayoutProperty(LAYER_IDS.rainRadar, 'visibility', 'visible');
  }
}

function buildCyclonesGeoJson(telemetry: TelemetryState): FeatureCollection<Point> {
  const items =
    telemetry.cyclones && telemetry.cyclones.status !== 'unavailable'
      ? telemetry.cyclones.data
      : [];
  return {
    type: 'FeatureCollection',
    features: items.map((c) => ({
      type: 'Feature',
      properties: {
        id: c.id,
        name: c.name,
        label: `${c.name} · ${c.distanceKm} km`,
        proximity: c.proximity,
        inPar: c.inPar,
      },
      geometry: { type: 'Point', coordinates: [c.lng, c.lat] },
    })),
  };
}

function syncTelemetryOverlayLayers(
  map: MapLibreMap,
  telemetry: TelemetryState,
  activeLayers: Set<LayerId>,
  thermalDemoMode: boolean,
): void {
  upsertGeoJsonSource(map, SRC_WEATHER_RAIN, buildWeatherRainGeoJson(telemetry));
  upsertGeoJsonSource(map, SRC_WEATHER_WIND, buildWeatherWindGeoJson(telemetry));
  upsertGeoJsonSource(map, SRC_THERMAL, buildThermalGeoJson(telemetry, thermalDemoMode));
  upsertGeoJsonSource(map, SRC_THERMAL_SCAN, buildThermalScanBoundsGeoJson());
  upsertGeoJsonSource(map, SRC_QUAKES, buildQuakesGeoJson(telemetry));
  upsertGeoJsonSource(map, SRC_PAR_BOUNDARY, buildParBoundaryGeoJson());
  upsertGeoJsonSource(map, SRC_CYCLONES, buildCyclonesGeoJson(telemetry));
  ensureWindArrowImage(map);

  const rainVisible = activeLayers.has('weather_rain') ? 'visible' : 'none';
  if (!map.getLayer(LAYER_IDS.weatherRainCircle)) {
    map.addLayer({
      id: LAYER_IDS.weatherRainCircle,
      type: 'circle',
      source: SRC_WEATHER_RAIN,
      layout: { visibility: rainVisible },
      paint: {
        'circle-radius': [
          'interpolate',
          ['linear'],
          ['get', 'rainMmH'],
          0,
          5.5,
          0.5,
          16,
          2.5,
          22,
          7.5,
          30,
          15,
          38,
          30,
          46,
        ],
        // Official DOST-PAGASA Doppler & Heavy Rainfall Warning color ramp:
        // Dry (emerald) -> Light (sky) -> Moderate (green) -> Yellow (7.5+) -> Orange (15+) -> Red (30+)
        'circle-color': [
          'step',
          ['get', 'rainMmH'],
          '#00e676',
          0.5,
          '#38bdf8',
          2.5,
          '#22c55e',
          7.5,
          '#facc15',
          15,
          '#ff9500',
          30,
          '#ff3d3d',
        ],
        'circle-opacity': [
          'interpolate',
          ['linear'],
          ['get', 'rainMmH'],
          0,
          0.24,
          0.5,
          0.38,
          7.5,
          0.52,
          15,
          0.62,
          30,
          0.72,
        ],
        'circle-stroke-color': [
          'step',
          ['get', 'rainMmH'],
          '#00e676',
          0.5,
          '#38bdf8',
          2.5,
          '#22c55e',
          7.5,
          '#facc15',
          15,
          '#ff9500',
          30,
          '#ff3d3d',
        ],
        'circle-stroke-width': [
          'case',
          ['>=', ['get', 'rainMmH'], 0.5],
          1.4,
          1.0,
        ],
        'circle-stroke-opacity': [
          'case',
          ['>=', ['get', 'rainMmH'], 0.5],
          0.68,
          0.45,
        ],
        'circle-blur': [
          'case',
          ['>=', ['get', 'rainMmH'], 0.5],
          0.68,
          0.12,
        ],
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.weatherRainCircle, 'visibility', rainVisible);
  }

  if (!map.getLayer(LAYER_IDS.weatherRainLabel)) {
    map.addLayer({
      id: LAYER_IDS.weatherRainLabel,
      type: 'symbol',
      source: SRC_WEATHER_RAIN,
      layout: {
        visibility: rainVisible,
        'text-field': ['get', 'rainLabel'],
        'text-font': ['Open Sans Regular'],
        'text-size': 8.5,
        'text-offset': [0, 1.25],
        'text-anchor': 'top',
        'text-allow-overlap': false,
      },
      paint: {
        'text-color': [
          'step',
          ['get', 'rainMmH'],
          '#9beeff',
          0.5,
          '#7dd3fc',
          2.5,
          '#86efac',
          7.5,
          '#fde047',
          15,
          '#ffb347',
          30,
          '#ff8a80',
        ],
        'text-opacity': [
          'case',
          ['>=', ['get', 'rainMmH'], 0.5],
          0.96,
          0.7,
        ],
        'text-halo-color': '#04040a',
        'text-halo-width': 1.35,
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.weatherRainLabel, 'visibility', rainVisible);
  }

  const windVisible = activeLayers.has('weather_wind') ? 'visible' : 'none';
  if (!map.getLayer(LAYER_IDS.weatherWindArrow)) {
    map.addLayer({
      id: LAYER_IDS.weatherWindArrow,
      type: 'symbol',
      source: SRC_WEATHER_WIND,
      layout: {
        visibility: windVisible,
        'icon-image': WIND_ARROW_IMAGE_ID,
        'icon-size': [
          'interpolate',
          ['linear'],
          ['get', 'windSpeedKmh'],
          0,
          0.42,
          20,
          0.54,
          45,
          0.72,
        ],
        'icon-rotate': ['get', 'arrowBearingDeg'],
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
      paint: {
        // PAGASA Wind / TCWS velocity color ramp:
        // Light (<20) -> Moderate (20-38) -> TCWS #1 (39-61) -> TCWS #2 (62-88) -> TCWS #3 (89-117) -> Typhoon (118+)
        'icon-color': [
          'step',
          ['get', 'windSpeedKmh'],
          '#00e676',
          20,
          '#00e5ff',
          39,
          '#facc15',
          62,
          '#ff9500',
          89,
          '#ff3d3d',
          118,
          '#e040fb',
        ],
        'icon-opacity': 0.52,
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.weatherWindArrow, 'visibility', windVisible);
  }

  const thermalVisible = activeLayers.has('thermal') ? 'visible' : 'none';
  if (!map.getLayer(LAYER_IDS.thermalScanBbox)) {
    map.addLayer({
      id: LAYER_IDS.thermalScanBbox,
      type: 'line',
      source: SRC_THERMAL_SCAN,
      filter: ['==', ['get', 'role'], 'scan_bbox'],
      layout: { visibility: thermalVisible },
      paint: {
        'line-color': '#ff9500',
        'line-width': 1.25,
        'line-opacity': 0.62,
        'line-dasharray': [4, 3],
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.thermalScanBbox, 'visibility', thermalVisible);
  }

  if (!map.getLayer(LAYER_IDS.thermalScanCorners)) {
    map.addLayer({
      id: LAYER_IDS.thermalScanCorners,
      type: 'line',
      source: SRC_THERMAL_SCAN,
      filter: ['==', ['get', 'role'], 'corner_bracket'],
      layout: { visibility: thermalVisible, 'line-cap': 'square', 'line-join': 'miter' },
      paint: {
        'line-color': '#f0d060',
        'line-width': 2.4,
        'line-opacity': 0.94,
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.thermalScanCorners, 'visibility', thermalVisible);
  }

  if (!map.getLayer(LAYER_IDS.thermalScanReticle)) {
    map.addLayer({
      id: LAYER_IDS.thermalScanReticle,
      type: 'line',
      source: SRC_THERMAL_SCAN,
      filter: ['==', ['get', 'role'], 'hibok_reticle'],
      layout: { visibility: thermalVisible },
      paint: {
        'line-color': '#ff6d00',
        'line-width': 1.6,
        'line-opacity': 0.85,
        'line-dasharray': [3, 2],
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.thermalScanReticle, 'visibility', thermalVisible);
  }

  if (!map.getLayer(LAYER_IDS.thermalScanCrosshair)) {
    map.addLayer({
      id: LAYER_IDS.thermalScanCrosshair,
      type: 'line',
      source: SRC_THERMAL_SCAN,
      filter: ['==', ['get', 'role'], 'hibok_crosshair'],
      layout: { visibility: thermalVisible },
      paint: {
        'line-color': '#ff9500',
        'line-width': 1.1,
        'line-opacity': 0.72,
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.thermalScanCrosshair, 'visibility', thermalVisible);
  }

  if (!map.getLayer(LAYER_IDS.thermalScanLabel)) {
    map.addLayer({
      id: LAYER_IDS.thermalScanLabel,
      type: 'symbol',
      source: SRC_THERMAL_SCAN,
      filter: ['==', ['get', 'role'], 'scan_label'],
      layout: {
        visibility: thermalVisible,
        'text-field': ['get', 'label'],
        'text-font': ['Open Sans Regular'],
        'text-size': 9.2,
        'text-letter-spacing': 0.14,
        'text-offset': [0, -0.8],
        'text-anchor': 'bottom',
        'text-allow-overlap': true,
      },
      paint: {
        'text-color': '#ffd180',
        'text-halo-color': '#04040a',
        'text-halo-width': 1.5,
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.thermalScanLabel, 'visibility', thermalVisible);
  }

  if (!map.getLayer(LAYER_IDS.thermalGlow)) {
    map.addLayer({
      id: LAYER_IDS.thermalGlow,
      type: 'circle',
      source: SRC_THERMAL,
      layout: { visibility: thermalVisible },
      paint: {
        'circle-radius': [
          'interpolate',
          ['linear'],
          ['get', 'frp'],
          0,
          14,
          10,
          20,
          40,
          30,
        ],
        'circle-color': ['case', ['get', 'isDemo'], '#ff9500', '#ff3d00'],
        'circle-opacity': 0.42,
        'circle-blur': 0.85,
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.thermalGlow, 'visibility', thermalVisible);
  }

  if (!map.getLayer(LAYER_IDS.thermalCore)) {
    map.addLayer({
      id: LAYER_IDS.thermalCore,
      type: 'circle',
      source: SRC_THERMAL,
      layout: { visibility: thermalVisible },
      paint: {
        'circle-radius': 6,
        'circle-color': ['case', ['get', 'isDemo'], '#ff9500', '#ff3d00'],
        'circle-stroke-color': '#f0d060',
        'circle-stroke-width': 1.8,
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.thermalCore, 'visibility', thermalVisible);
  }

  if (!map.getLayer(LAYER_IDS.thermalLabel)) {
    map.addLayer({
      id: LAYER_IDS.thermalLabel,
      type: 'symbol',
      source: SRC_THERMAL,
      layout: {
        visibility: thermalVisible,
        'text-field': ['get', 'badgeLabel'],
        'text-font': ['Open Sans Regular'],
        'text-size': 9,
        'text-letter-spacing': 0.1,
        'text-offset': [0, 1.35],
        'text-anchor': 'top',
        'text-allow-overlap': true,
      },
      paint: {
        'text-color': ['case', ['get', 'isDemo'], '#ffd180', '#ff8a80'],
        'text-halo-color': '#04040a',
        'text-halo-width': 1.5,
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.thermalLabel, 'visibility', thermalVisible);
  }

  const quakesVisible = activeLayers.has('quakes') ? 'visible' : 'none';
  if (!map.getLayer(LAYER_IDS.quakesPulse)) {
    map.addLayer({
      id: LAYER_IDS.quakesPulse,
      type: 'circle',
      source: SRC_QUAKES,
      layout: { visibility: quakesVisible },
      paint: {
        'circle-radius': [
          'interpolate',
          ['linear'],
          ['get', 'magnitude'],
          1,
          14,
          3,
          22,
          5,
          34,
          7,
          50,
        ],
        'circle-color': [
          'step',
          ['get', 'magnitude'],
          '#f0d060',
          3.5,
          '#ff6d00',
          5,
          '#ff3d3d',
        ],
        'circle-opacity': 0.24,
        'circle-stroke-width': 1.2,
        'circle-stroke-color': [
          'step',
          ['get', 'magnitude'],
          '#f0d060',
          3.5,
          '#ff6d00',
          5,
          '#ff3d3d',
        ],
        'circle-stroke-opacity': 0.65,
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.quakesPulse, 'visibility', quakesVisible);
  }

  if (!map.getLayer(LAYER_IDS.quakesRing)) {
    map.addLayer({
      id: LAYER_IDS.quakesRing,
      type: 'circle',
      source: SRC_QUAKES,
      layout: { visibility: quakesVisible },
      paint: {
        'circle-radius': [
          'interpolate',
          ['linear'],
          ['get', 'magnitude'],
          1,
          9,
          3,
          14,
          5,
          22,
          7,
          32,
        ],
        'circle-color': [
          'step',
          ['get', 'magnitude'],
          '#f0d060',
          3.5,
          '#ff6d00',
          5,
          '#ff3d3d',
        ],
        'circle-opacity': 0.22,
        'circle-stroke-width': 1.5,
        'circle-stroke-color': [
          'step',
          ['get', 'magnitude'],
          '#f0d060',
          3.5,
          '#ff6d00',
          5,
          '#ff3d3d',
        ],
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.quakesRing, 'visibility', quakesVisible);
  }

  if (!map.getLayer(LAYER_IDS.quakesCore)) {
    map.addLayer({
      id: LAYER_IDS.quakesCore,
      type: 'circle',
      source: SRC_QUAKES,
      layout: { visibility: quakesVisible },
      paint: {
        'circle-radius': [
          'interpolate',
          ['linear'],
          ['get', 'magnitude'],
          1,
          4.5,
          4,
          7,
          6,
          10,
        ],
        'circle-color': [
          'step',
          ['get', 'magnitude'],
          '#f0d060',
          3.5,
          '#ff6d00',
          5,
          '#ff3d3d',
        ],
        'circle-stroke-color': '#04040a',
        'circle-stroke-width': 1.4,
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.quakesCore, 'visibility', quakesVisible);
  }

  if (!map.getLayer(LAYER_IDS.quakesLabel)) {
    map.addLayer({
      id: LAYER_IDS.quakesLabel,
      type: 'symbol',
      source: SRC_QUAKES,
      layout: {
        visibility: quakesVisible,
        'text-field': ['get', 'magLabel'],
        'text-font': ['Open Sans Regular'],
        'text-size': 9.5,
        'text-offset': [0, 1.35],
        'text-anchor': 'top',
        'text-allow-overlap': false,
      },
      paint: {
        'text-color': '#f5f0e0',
        'text-halo-color': '#04040a',
        'text-halo-width': 1.5,
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.quakesLabel, 'visibility', quakesVisible);
  }

  // Regional Philippine Area of Responsibility (PAR) boundary (visible only when zoomed out regionally)
  if (!map.getLayer(LAYER_IDS.parLine)) {
    map.addLayer({
      id: LAYER_IDS.parLine,
      type: 'line',
      source: SRC_PAR_BOUNDARY,
      maxzoom: 8.5,
      paint: {
        'line-color': '#f0d060',
        'line-width': 1.8,
        'line-opacity': 0.72,
        'line-dasharray': [5, 4],
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.parLabel)) {
    map.addLayer({
      id: LAYER_IDS.parLabel,
      type: 'symbol',
      source: SRC_PAR_BOUNDARY,
      maxzoom: 8.5,
      layout: {
        'symbol-placement': 'line',
        'text-field': ['get', 'label'],
        'text-font': ['Open Sans Regular'],
        'text-size': 9.5,
        'text-letter-spacing': 0.14,
      },
      paint: {
        'text-color': '#f0d060',
        'text-halo-color': '#04040a',
        'text-halo-width': 1.5,
      },
    });
  }

  // Active Western Pacific Tropical Cyclone markers (GDACS regional feed)
  if (!map.getLayer(LAYER_IDS.cycloneHalo)) {
    map.addLayer({
      id: LAYER_IDS.cycloneHalo,
      type: 'circle',
      source: SRC_CYCLONES,
      maxzoom: 9.5,
      paint: {
        'circle-radius': 24,
        'circle-color': [
          'match',
          ['get', 'proximity'],
          'direct_watch',
          '#ff3d3d',
          'par_watch',
          '#ff9500',
          '#00e5ff',
        ],
        'circle-opacity': 0.28,
        'circle-stroke-width': 1.8,
        'circle-stroke-color': [
          'match',
          ['get', 'proximity'],
          'direct_watch',
          '#ff3d3d',
          'par_watch',
          '#ff9500',
          '#00e5ff',
        ],
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.cycloneCore)) {
    map.addLayer({
      id: LAYER_IDS.cycloneCore,
      type: 'circle',
      source: SRC_CYCLONES,
      maxzoom: 9.5,
      paint: {
        'circle-radius': 7,
        'circle-color': [
          'match',
          ['get', 'proximity'],
          'direct_watch',
          '#ff3d3d',
          'par_watch',
          '#ff9500',
          '#00e5ff',
        ],
        'circle-stroke-color': '#04040a',
        'circle-stroke-width': 2,
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.cycloneLabel)) {
    map.addLayer({
      id: LAYER_IDS.cycloneLabel,
      type: 'symbol',
      source: SRC_CYCLONES,
      maxzoom: 9.5,
      layout: {
        'text-field': ['get', 'label'],
        'text-font': ['Open Sans Regular'],
        'text-size': 10.5,
        'text-offset': [0, 1.5],
        'text-anchor': 'top',
        'text-allow-overlap': true,
      },
      paint: {
        'text-color': '#f5f0e0',
        'text-halo-color': '#04040a',
        'text-halo-width': 1.6,
      },
    });
  }
}

function mountCamiguinOverlayLayers(
  map: MapLibreMap,
  datasets: LoadedCamiguinDatasets,
  activeLayers: Set<LayerId>,
  hazardOpacity: number,
  selectedBoundaryId: string | null,
  basemap: BasemapMode,
): void {
  const hibok = buildHibokZonesGeoJson();
  const boundaryLabels = buildBoundaryLabelPointsGeoJson(datasets.boundaries);
  const labelPaint = getBoundaryLabelPaint(basemap);

  upsertGeoJsonSource(map, SRC_HAZARDS, datasets.hazards);
  upsertGeoJsonSource(map, SRC_BOUNDARIES, datasets.boundaries);
  upsertGeoJsonSource(map, SRC_LGU_LABELS, boundaryLabels.lguLabels);
  upsertGeoJsonSource(map, SRC_BRGY_LABELS, boundaryLabels.barangayLabels);
  upsertGeoJsonSource(map, SRC_HIBOK, hibok.polygons);
  upsertGeoJsonSource(map, SRC_HIBOK_LABELS, hibok.labels);
  upsertGeoJsonSource(map, SRC_ROADS, datasets.roads);
  upsertGeoJsonSource(map, SRC_POIS, datasets.pois);

  // 1. Official hazard draped polygons + subtle outlines
  for (const style of HAZARD_STYLES) {
    const visible = activeLayers.has(style.category) ? 'visible' : 'none';
    const fillId = hazardFillLayerId(style.category);
    if (!map.getLayer(fillId)) {
      map.addLayer({
        id: fillId,
        type: 'fill',
        source: SRC_HAZARDS,
        filter: ['==', ['get', 'hazard_category'], style.category],
        layout: { visibility: visible },
        paint: {
          'fill-color': style.fill,
          'fill-opacity': [
            'interpolate',
            ['linear'],
            ['get', 'severity_level'],
            1,
            0.22 * hazardOpacity,
            4,
            0.54 * hazardOpacity,
          ],
        },
      });
    }

    const lineId = hazardLineLayerId(style.category);
    if (!map.getLayer(lineId)) {
      map.addLayer({
        id: lineId,
        type: 'line',
        source: SRC_HAZARDS,
        filter: ['==', ['get', 'hazard_category'], style.category],
        layout: { visibility: visible },
        paint: {
          'line-color': style.outline,
          'line-width': 1,
          'line-opacity': Math.min(1, hazardOpacity * 0.92),
        },
      });
    }
  }

  // 2. Administrative boundaries + selected boundary Imperial Gold highlight
  const boundariesVisible = activeLayers.has('boundaries') ? 'visible' : 'none';
  if (!map.getLayer(LAYER_IDS.boundariesBrgy)) {
    map.addLayer({
      id: LAYER_IDS.boundariesBrgy,
      type: 'line',
      source: SRC_BOUNDARIES,
      filter: ['==', ['get', 'level'], 'barangay'],
      layout: { visibility: boundariesVisible },
      paint: {
        'line-color': '#f0d060',
        'line-width': 0.85,
        'line-opacity': 0.42,
        'line-dasharray': [3, 3],
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.boundariesMuni)) {
    map.addLayer({
      id: LAYER_IDS.boundariesMuni,
      type: 'line',
      source: SRC_BOUNDARIES,
      filter: ['==', ['get', 'level'], 'municipality'],
      layout: { visibility: boundariesVisible },
      paint: {
        'line-color': '#d4af37',
        'line-width': 1.35,
        'line-opacity': 0.65,
        'line-dasharray': [5, 3],
      },
    });
  }

  const selectedFilter = ['==', ['get', 'id'], selectedBoundaryId ?? ''] as maplibregl.FilterSpecification;
  if (!map.getLayer(LAYER_IDS.boundarySelectedFill)) {
    map.addLayer({
      id: LAYER_IDS.boundarySelectedFill,
      type: 'fill',
      source: SRC_BOUNDARIES,
      filter: selectedFilter,
      paint: {
        'fill-color': '#d4af37',
        'fill-opacity': 0.14,
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.boundarySelectedGlow)) {
    map.addLayer({
      id: LAYER_IDS.boundarySelectedGlow,
      type: 'line',
      source: SRC_BOUNDARIES,
      filter: selectedFilter,
      paint: {
        'line-color': '#d4af37',
        'line-width': 6,
        'line-opacity': 0.3,
        'line-blur': 2,
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.boundarySelectedLine)) {
    map.addLayer({
      id: LAYER_IDS.boundarySelectedLine,
      type: 'line',
      source: SRC_BOUNDARIES,
      filter: selectedFilter,
      paint: {
        'line-color': '#f0d060',
        'line-width': 2.2,
        'line-opacity': 0.96,
      },
    });
  }

  // 2b. Official LGU (Municipality) & all 58 Barangay name labels
  const barangayLabelsVisible = activeLayers.has('barangay_labels') ? 'visible' : 'none';
  if (!map.getLayer(LAYER_IDS.barangayLabels)) {
    map.addLayer({
      id: LAYER_IDS.barangayLabels,
      type: 'symbol',
      source: SRC_BRGY_LABELS,
      minzoom: 10.6,
      layout: {
        visibility: barangayLabelsVisible,
        'text-field': ['get', 'displayName'],
        'text-font': ['Open Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 10.6, 8.8, 12.2, 10.5, 14.5, 12.2],
        'text-letter-spacing': 0.04,
        'text-max-width': 8,
        'text-padding': 3,
        'text-allow-overlap': false,
      },
      paint: {
        'text-color': labelPaint.barangayTextColor,
        'text-halo-color': labelPaint.barangayHaloColor,
        'text-halo-width': 1.6,
        'text-opacity': 0.92,
      },
    });
  }

  const lguLabelsVisible = activeLayers.has('lgu_labels') ? 'visible' : 'none';
  if (!map.getLayer(LAYER_IDS.lguLabels)) {
    map.addLayer({
      id: LAYER_IDS.lguLabels,
      type: 'symbol',
      source: SRC_LGU_LABELS,
      layout: {
        visibility: lguLabelsVisible,
        'text-field': ['get', 'displayName'],
        'text-font': ['Open Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 9.5, 11.5, 12.5, 14],
        'text-letter-spacing': 0.18,
        'text-allow-overlap': true,
      },
      paint: {
        'text-color': labelPaint.lguTextColor,
        'text-halo-color': labelPaint.lguHaloColor,
        'text-halo-width': 2.2,
        'text-opacity': 0.98,
      },
    });
  }

  // 2c. Camiguin volcanic peak markers (toggled with 3D terrain)
  upsertGeoJsonSource(map, SRC_VOLCANIC_PEAKS, buildVolcanicPeaksGeoJson());
  const peaksVisible = activeLayers.has('terrain_3d') ? 'visible' : 'none';
  const peakPaint = getVolcanicPeakLabelPaint(basemap);
  if (!map.getLayer(LAYER_IDS.volcanicPeaks)) {
    map.addLayer({
      id: LAYER_IDS.volcanicPeaks,
      type: 'symbol',
      source: SRC_VOLCANIC_PEAKS,
      layout: {
        visibility: peaksVisible,
        'text-field': ['get', 'label'],
        'text-font': ['Open Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 9.5, 9.5, 12.2, 11.2, 14.5, 12.5],
        'text-letter-spacing': 0.06,
        'text-anchor': 'bottom',
        'text-offset': [0, -0.35],
        'text-padding': 3,
        'text-allow-overlap': false,
      },
      paint: {
        'text-color': peakPaint.textColor,
        'text-halo-color': peakPaint.haloColor,
        'text-halo-width': 1.8,
        'text-opacity': 0.96,
      },
    });
  }

  // 2d. Camiguin offshore islets (Mantigue Island & White Island)
  upsertGeoJsonSource(map, SRC_OFFSHORE_ISLETS, buildOffshoreIsletsGeoJson());
  const isletsVisible =
    activeLayers.has('lgu_labels') || activeLayers.has('barangay_labels')
      ? 'visible'
      : 'none';
  const isletPaint = getOffshoreIsletLabelPaint(basemap);
  if (!map.getLayer(LAYER_IDS.offshoreIslets)) {
    map.addLayer({
      id: LAYER_IDS.offshoreIslets,
      type: 'symbol',
      source: SRC_OFFSHORE_ISLETS,
      layout: {
        visibility: isletsVisible,
        'text-field': ['get', 'displayName'],
        'text-font': ['Open Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 9.5, 9.5, 12.2, 11.2, 14.5, 12.6],
        'text-letter-spacing': 0.06,
        'text-anchor': 'bottom',
        'text-offset': [0, -0.35],
        'text-padding': 3,
        'text-allow-overlap': false,
      },
      paint: {
        'text-color': isletPaint.textColor,
        'text-halo-color': isletPaint.haloColor,
        'text-halo-width': 1.8,
        'text-opacity': 0.96,
      },
    });
  }

  // 2e. All OSM Camiguin street names (curved along roads) & named places
  const { streets, majorPlaces, localPlaces } = splitPlacesAndStreets(datasets.places);
  upsertGeoJsonSource(map, SRC_STREET_LABELS, streets);
  upsertGeoJsonSource(map, SRC_MAJOR_PLACE_LABELS, majorPlaces);
  upsertGeoJsonSource(map, SRC_LOCAL_PLACE_LABELS, localPlaces);
  const streetLabelsVis = activeLayers.has('street_labels') ? 'visible' : 'none';
  const placePaint = getStreetAndPlaceLabelPaint(basemap);

  if (!map.getLayer(LAYER_IDS.streetLabels)) {
    map.addLayer({
      id: LAYER_IDS.streetLabels,
      type: 'symbol',
      source: SRC_STREET_LABELS,
      minzoom: 12.0,
      layout: {
        visibility: streetLabelsVis,
        'symbol-placement': 'line',
        'symbol-spacing': 260,
        'text-field': ['get', 'name'],
        'text-font': ['Open Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 12.0, 9.5, 14.5, 11, 16.5, 12.5],
        'text-max-angle': 35,
        'text-padding': 4,
        'text-keep-upright': true,
      },
      paint: {
        'text-color': placePaint.streetTextColor,
        'text-halo-color': placePaint.streetHaloColor,
        'text-halo-width': 1.6,
        'text-opacity': 0.94,
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.majorPlaceLabels)) {
    map.addLayer({
      id: LAYER_IDS.majorPlaceLabels,
      type: 'symbol',
      source: SRC_MAJOR_PLACE_LABELS,
      minzoom: 12.4,
      layout: {
        visibility: streetLabelsVis,
        'text-field': ['get', 'name'],
        'text-font': ['Open Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 12.4, 9, 14.5, 10.5, 16.5, 12],
        'text-anchor': 'center',
        'text-max-width': 11,
        'text-padding': 4,
        'text-allow-overlap': false,
      },
      paint: {
        'text-color': placePaint.majorPlaceTextColor,
        'text-halo-color': placePaint.majorPlaceHaloColor,
        'text-halo-width': 1.5,
        'text-opacity': 0.92,
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.localPlaceLabels)) {
    map.addLayer({
      id: LAYER_IDS.localPlaceLabels,
      type: 'symbol',
      source: SRC_LOCAL_PLACE_LABELS,
      minzoom: 14.2,
      layout: {
        visibility: streetLabelsVis,
        'text-field': ['get', 'name'],
        'text-font': ['Open Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 14.2, 9, 16.5, 11],
        'text-anchor': 'center',
        'text-max-width': 10,
        'text-padding': 4,
        'text-allow-overlap': false,
      },
      paint: {
        'text-color': placePaint.localPlaceTextColor,
        'text-halo-color': placePaint.localPlaceHaloColor,
        'text-halo-width': 1.4,
        'text-opacity': 0.88,
      },
    });
  }

  // 3. Mt. Hibok-Hibok concentric reference rings (4 km PDZ / 6 km)
  const hibokVisible = activeLayers.has('hibok_zone') ? 'visible' : 'none';
  if (!map.getLayer(LAYER_IDS.hibokFill)) {
    map.addLayer({
      id: LAYER_IDS.hibokFill,
      type: 'fill',
      source: SRC_HIBOK,
      filter: ['==', ['get', 'radiusKm'], 4],
      layout: { visibility: hibokVisible },
      paint: {
        'fill-color': '#ff3d3d',
        'fill-opacity': 0.055,
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.hibokLine)) {
    map.addLayer({
      id: LAYER_IDS.hibokLine,
      type: 'line',
      source: SRC_HIBOK,
      layout: { visibility: hibokVisible },
      paint: {
        'line-color': [
          'case',
          ['==', ['get', 'radiusKm'], 4],
          '#ff5252',
          '#d4af37',
        ],
        'line-width': [
          'case',
          ['==', ['get', 'radiusKm'], 4],
          1.4,
          1.0,
        ],
        'line-opacity': 0.78,
        'line-dasharray': [4, 3],
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.hibokLabel)) {
    map.addLayer({
      id: LAYER_IDS.hibokLabel,
      type: 'symbol',
      source: SRC_HIBOK_LABELS,
      layout: {
        visibility: hibokVisible,
        'text-field': ['get', 'label'],
        'text-font': ['Open Sans Regular'],
        'text-size': 9.5,
        'text-letter-spacing': 0.14,
        'text-allow-overlap': false,
      },
      paint: {
        'text-color': '#f0d060',
        'text-halo-color': '#04040a',
        'text-halo-width': 1.4,
        'text-opacity': 0.85,
      },
    });
  }

  // 4. Circumferential highway & inland spurs
  const roadsVisible = activeLayers.has('roads') ? 'visible' : 'none';
  if (!map.getLayer(LAYER_IDS.roadsCasing)) {
    map.addLayer({
      id: LAYER_IDS.roadsCasing,
      type: 'line',
      source: SRC_ROADS,
      layout: { visibility: roadsVisible, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#04040a',
        'line-width': ['case', ['get', 'is_circumferential'], 4.2, 2.8],
        'line-opacity': 0.65,
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.roadsLine)) {
    map.addLayer({
      id: LAYER_IDS.roadsLine,
      type: 'line',
      source: SRC_ROADS,
      layout: { visibility: roadsVisible, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['case', ['get', 'is_circumferential'], '#e8e6e0', '#9b978e'],
        'line-width': ['case', ['get', 'is_circumferential'], 1.65, 1.1],
        'line-opacity': 0.82,
      },
    });
  }

  // 5. OSM facilities & lifelines markers + labels
  const facilitiesVisible = activeLayers.has('facilities') ? 'visible' : 'none';
  const facilitiesFilter = ['in', ['get', 'category'], ['literal', FACILITY_CATEGORIES]] as maplibregl.FilterSpecification;
  if (!map.getLayer(LAYER_IDS.poisFacilitiesCircle)) {
    map.addLayer({
      id: LAYER_IDS.poisFacilitiesCircle,
      type: 'circle',
      source: SRC_POIS,
      filter: facilitiesFilter,
      layout: { visibility: facilitiesVisible },
      paint: {
        'circle-radius': ['case', ['==', ['get', 'category'], 'hospital'], 6.2, 4.8],
        'circle-color': [
          'case',
          ['==', ['get', 'category'], 'hospital'],
          '#00e5ff',
          '#00e676',
        ],
        'circle-stroke-color': '#04040a',
        'circle-stroke-width': 1.5,
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.poisFacilitiesLabel)) {
    map.addLayer({
      id: LAYER_IDS.poisFacilitiesLabel,
      type: 'symbol',
      source: SRC_POIS,
      filter: facilitiesFilter,
      minzoom: 12,
      layout: {
        visibility: facilitiesVisible,
        'text-field': ['get', 'name'],
        'text-font': ['Open Sans Regular'],
        'text-size': 9.5,
        'text-offset': [0, 1.2],
        'text-anchor': 'top',
        'text-max-width': 10,
      },
      paint: {
        'text-color': '#e8e6e0',
        'text-halo-color': '#04040a',
        'text-halo-width': 1.5,
      },
    });
  }

  const lifelinesVisible = activeLayers.has('lifelines') ? 'visible' : 'none';
  const lifelinesFilter = ['in', ['get', 'category'], ['literal', LIFELINE_CATEGORIES]] as maplibregl.FilterSpecification;
  if (!map.getLayer(LAYER_IDS.poisLifelinesCircle)) {
    map.addLayer({
      id: LAYER_IDS.poisLifelinesCircle,
      type: 'circle',
      source: SRC_POIS,
      filter: lifelinesFilter,
      layout: { visibility: lifelinesVisible },
      paint: {
        'circle-radius': 5.8,
        'circle-color': '#d4af37',
        'circle-stroke-color': '#04040a',
        'circle-stroke-width': 1.6,
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.poisLifelinesLabel)) {
    map.addLayer({
      id: LAYER_IDS.poisLifelinesLabel,
      type: 'symbol',
      source: SRC_POIS,
      filter: lifelinesFilter,
      minzoom: 11.2,
      layout: {
        visibility: lifelinesVisible,
        'text-field': ['get', 'name'],
        'text-font': ['Open Sans Regular'],
        'text-size': 9.5,
        'text-offset': [0, 1.25],
        'text-anchor': 'top',
        'text-max-width': 10,
      },
      paint: {
        'text-color': '#f0d060',
        'text-halo-color': '#04040a',
        'text-halo-width': 1.5,
      },
    });
  }
}

function setLayerVisibility(map: MapLibreMap, layerId: string, visible: boolean): void {
  if (map.getLayer(layerId)) {
    map.setLayoutProperty(layerId, 'visibility', visible ? 'visible' : 'none');
  }
}

const EMPTY_FC: FeatureCollection = { type: 'FeatureCollection', features: [] };

function buildRouteNetworkGeoJson(
  datasets: LoadedCamiguinDatasets | null,
  blockedEdgeIds: readonly string[],
): FeatureCollection {
  if (!datasets) return EMPTY_FC;
  const blockedSet = new Set(blockedEdgeIds);
  return {
    type: 'FeatureCollection',
    features: datasets.roads.features.map((feature) => ({
      type: 'Feature',
      properties: {
        edge_id: feature.properties.edge_id,
        name: feature.properties.name,
        is_circumferential: feature.properties.is_circumferential,
        blocked: blockedSet.has(feature.properties.edge_id),
      },
      geometry: feature.geometry,
    })),
  };
}

function isNoahTileError(event: unknown): boolean {
  if (!event || typeof event !== 'object') return false;
  const ev = event as { sourceId?: unknown; error?: unknown };
  if (ev.sourceId === NOAH_SOURCE_ID) return true;
  const err =
    ev.error && typeof ev.error === 'object'
      ? (ev.error as { message?: unknown })
      : null;
  const msg =
    typeof err?.message === 'string'
      ? err.message
      : typeof ev.error === 'string'
        ? ev.error
        : '';
  return /noah_hazard_maps\.pmtiles|project-noah-hazard-maps/i.test(msg);
}

function getBuildingsExtrusionPaint(mode: BasemapMode): {
  color: ExpressionSpecification;
  opacity: number;
} {
  if (mode === 'night') {
    return {
      color: [
        'interpolate',
        ['linear'],
        ['coalesce', ['to-number', ['get', 'height_m']], 5],
        4,
        '#242535',
        10,
        '#6e5b31',
        18,
        '#b89646',
      ],
      opacity: 0.86,
    };
  }
  if (mode === 'sat') {
    return {
      color: [
        'interpolate',
        ['linear'],
        ['coalesce', ['to-number', ['get', 'height_m']], 5],
        4,
        '#94a3b8',
        14,
        '#e2e8f0',
      ],
      opacity: 0.78,
    };
  }
  return {
    color: [
      'interpolate',
      ['linear'],
      ['coalesce', ['to-number', ['get', 'height_m']], 5],
      4,
      '#cbd5e1',
      14,
      '#64748b',
    ],
    opacity: 0.82,
  };
}

function resetNoahPmtilesSource(map: MapLibreMap): void {
  for (const spec of NOAH_VECTOR_LAYER_SPECS) {
    const fillId = noahFillLayerId(spec.sourceLayer);
    const lineId = noahLineLayerId(spec.sourceLayer);
    if (map.getLayer(lineId)) map.removeLayer(lineId);
    if (map.getLayer(fillId)) map.removeLayer(fillId);
  }
  if (map.getSource(NOAH_SOURCE_ID)) {
    map.removeSource(NOAH_SOURCE_ID);
  }
}

function syncNoahPmtilesLayers(
  map: MapLibreMap,
  activeLayers: ReadonlySet<LayerId>,
  hazardOpacity: number,
  liveNoahEnabled: boolean,
  liveNoahStatus: LiveNoahStatus,
): void {
  if (!map.getSource(NOAH_SOURCE_ID) && liveNoahEnabled) {
    map.addSource(NOAH_SOURCE_ID, {
      type: 'vector',
      url: NOAH_PMTILES_URL,
      minzoom: 0,
      maxzoom: 14,
      attribution: NOAH_SOURCE_ATTRIBUTION,
    });
  }
  if (!map.getSource(NOAH_SOURCE_ID)) return;

  const beforeId = map.getLayer(LAYER_IDS.boundariesBrgy)
    ? LAYER_IDS.boundariesBrgy
    : undefined;
  const allowLive = liveNoahEnabled && liveNoahStatus !== 'fallback';

  for (const spec of NOAH_VECTOR_LAYER_SPECS) {
    const visible = allowLive && activeLayers.has(spec.category) ? 'visible' : 'none';
    const fillId = noahFillLayerId(spec.sourceLayer);
    const lineId = noahLineLayerId(spec.sourceLayer);

    if (!map.getLayer(fillId)) {
      map.addLayer(
        {
          id: fillId,
          type: 'fill',
          source: NOAH_SOURCE_ID,
          'source-layer': spec.sourceLayer,
          layout: { visibility: visible },
          paint: {
            'fill-color': spec.fillColor,
            'fill-opacity': 0.52 * hazardOpacity,
          },
        },
        beforeId,
      );
    } else {
      map.setLayoutProperty(fillId, 'visibility', visible);
      map.setPaintProperty(fillId, 'fill-opacity', 0.52 * hazardOpacity);
    }

    if (!map.getLayer(lineId)) {
      map.addLayer(
        {
          id: lineId,
          type: 'line',
          source: NOAH_SOURCE_ID,
          'source-layer': spec.sourceLayer,
          layout: { visibility: visible },
          paint: {
            'line-color': spec.lineColor,
            'line-width': 0.85,
            'line-opacity': Math.min(1, hazardOpacity * 0.86),
          },
        },
        beforeId,
      );
    } else {
      map.setLayoutProperty(lineId, 'visibility', visible);
      map.setPaintProperty(lineId, 'line-opacity', Math.min(1, hazardOpacity * 0.86));
    }
  }
}

const OVERLAY_STACK_ORDER: readonly string[] = [
  LAYER_IDS.history2001Fill,
  LAYER_IDS.history2001Glow,
  LAYER_IDS.history2001Line,
  LAYER_IDS.history1951Fill,
  LAYER_IDS.history1951Glow,
  LAYER_IDS.history1951Line,
  LAYER_IDS.history1871Fill,
  LAYER_IDS.history1871Glow,
  LAYER_IDS.history1871Line,
  LAYER_IDS.buildings3d,
  LAYER_IDS.surgeWaterBand1,
  LAYER_IDS.surgeWaterBand2,
  LAYER_IDS.surgeWaterBand3,
  LAYER_IDS.surgeWaterBand4,
  LAYER_IDS.routeNetworkHit,
  LAYER_IDS.routeNetworkPassable,
  LAYER_IDS.routeNetworkBlockedGlow,
  LAYER_IDS.routeNetworkBlocked,
  LAYER_IDS.activeRouteGlow,
  LAYER_IDS.activeRouteCasing,
  LAYER_IDS.activeRouteLine,
  LAYER_IDS.poisFacilitiesCircle,
  LAYER_IDS.poisFacilitiesLabel,
  LAYER_IDS.poisLifelinesCircle,
  LAYER_IDS.poisLifelinesLabel,
  LAYER_IDS.streetLabels,
  LAYER_IDS.localPlaceLabels,
  LAYER_IDS.majorPlaceLabels,
  LAYER_IDS.barangayLabels,
  LAYER_IDS.lguLabels,
  LAYER_IDS.offshoreIslets,
  LAYER_IDS.volcanicPeaks,
  LAYER_IDS.routeDestHalo,
  LAYER_IDS.routeDestCore,
  LAYER_IDS.weatherRainCircle,
  LAYER_IDS.weatherRainLabel,
  LAYER_IDS.weatherWindArrow,
  LAYER_IDS.thermalScanBbox,
  LAYER_IDS.thermalScanCorners,
  LAYER_IDS.thermalScanReticle,
  LAYER_IDS.thermalScanCrosshair,
  LAYER_IDS.thermalScanLabel,
  LAYER_IDS.thermalGlow,
  LAYER_IDS.thermalCore,
  LAYER_IDS.thermalLabel,
  LAYER_IDS.quakesPulse,
  LAYER_IDS.quakesRing,
  LAYER_IDS.quakesCore,
  LAYER_IDS.quakesLabel,
  LAYER_IDS.parLine,
  LAYER_IDS.parLabel,
  LAYER_IDS.cycloneHalo,
  LAYER_IDS.cycloneCore,
  LAYER_IDS.cycloneLabel,
  LAYER_IDS.measureLine,
  LAYER_IDS.measurePoints,
  LAYER_IDS.measureLabels,
];

function ensureOverlayStackOrder(map: MapLibreMap): void {
  for (const layerId of OVERLAY_STACK_ORDER) {
    if (map.getLayer(layerId)) {
      map.moveLayer(layerId);
    }
  }
}

function syncHistoryOverlayLayers(
  map: MapLibreMap,
  datasets: LoadedCamiguinDatasets | null,
  historicalEra: HistoricalEraSelection,
  activeLayers: ReadonlySet<LayerId>,
): boolean {
  let created = false;
  upsertGeoJsonSource(map, SRC_HISTORY_ZONES, datasets?.history ?? EMPTY_FC);

  const show2001 = historicalEra === '2001' || activeLayers.has('history_2001');
  const show1951 = historicalEra === '1951' || activeLayers.has('history_1951');
  const show1871 = historicalEra === '1871' || activeLayers.has('history_1871');
  const vis2001 = show2001 ? 'visible' : 'none';
  const vis1951 = show1951 ? 'visible' : 'none';
  const vis1871 = show1871 ? 'visible' : 'none';

  if (!map.getLayer(LAYER_IDS.history2001Fill)) {
    created = true;
    map.addLayer({
      id: LAYER_IDS.history2001Fill,
      type: 'fill',
      source: SRC_HISTORY_ZONES,
      filter: ['==', ['get', 'era'], '2001'],
      layout: { visibility: vis2001 },
      paint: { 'fill-color': '#00b8d4', 'fill-opacity': 0.3 },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.history2001Fill, 'visibility', vis2001);
  }

  if (!map.getLayer(LAYER_IDS.history2001Glow)) {
    map.addLayer({
      id: LAYER_IDS.history2001Glow,
      type: 'line',
      source: SRC_HISTORY_ZONES,
      filter: ['==', ['get', 'era'], '2001'],
      layout: { visibility: vis2001, 'line-join': 'round' },
      paint: { 'line-color': '#00e5ff', 'line-width': 7, 'line-opacity': 0.3, 'line-blur': 3 },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.history2001Glow, 'visibility', vis2001);
  }

  if (!map.getLayer(LAYER_IDS.history2001Line)) {
    map.addLayer({
      id: LAYER_IDS.history2001Line,
      type: 'line',
      source: SRC_HISTORY_ZONES,
      filter: ['==', ['get', 'era'], '2001'],
      layout: { visibility: vis2001, 'line-join': 'round' },
      paint: {
        'line-color': '#80f2ff',
        'line-width': 2.2,
        'line-opacity': 0.95,
        'line-dasharray': [3, 2],
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.history2001Line, 'visibility', vis2001);
  }

  if (!map.getLayer(LAYER_IDS.history1951Fill)) {
    created = true;
    map.addLayer({
      id: LAYER_IDS.history1951Fill,
      type: 'fill',
      source: SRC_HISTORY_ZONES,
      filter: ['==', ['get', 'era'], '1951'],
      layout: { visibility: vis1951 },
      paint: { 'fill-color': '#ff5722', 'fill-opacity': 0.28 },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.history1951Fill, 'visibility', vis1951);
  }

  if (!map.getLayer(LAYER_IDS.history1951Glow)) {
    map.addLayer({
      id: LAYER_IDS.history1951Glow,
      type: 'line',
      source: SRC_HISTORY_ZONES,
      filter: ['==', ['get', 'era'], '1951'],
      layout: { visibility: vis1951, 'line-join': 'round' },
      paint: { 'line-color': '#ff5722', 'line-width': 7, 'line-opacity': 0.28, 'line-blur': 3 },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.history1951Glow, 'visibility', vis1951);
  }

  if (!map.getLayer(LAYER_IDS.history1951Line)) {
    map.addLayer({
      id: LAYER_IDS.history1951Line,
      type: 'line',
      source: SRC_HISTORY_ZONES,
      filter: ['==', ['get', 'era'], '1951'],
      layout: { visibility: vis1951, 'line-join': 'round' },
      paint: {
        'line-color': '#d4af37',
        'line-width': 2.2,
        'line-opacity': 0.95,
        'line-dasharray': [4, 2],
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.history1951Line, 'visibility', vis1951);
  }

  if (!map.getLayer(LAYER_IDS.history1871Fill)) {
    map.addLayer({
      id: LAYER_IDS.history1871Fill,
      type: 'fill',
      source: SRC_HISTORY_ZONES,
      filter: ['==', ['get', 'era'], '1871'],
      layout: { visibility: vis1871 },
      paint: { 'fill-color': '#b388ff', 'fill-opacity': 0.28 },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.history1871Fill, 'visibility', vis1871);
  }

  if (!map.getLayer(LAYER_IDS.history1871Glow)) {
    map.addLayer({
      id: LAYER_IDS.history1871Glow,
      type: 'line',
      source: SRC_HISTORY_ZONES,
      filter: ['==', ['get', 'era'], '1871'],
      layout: { visibility: vis1871, 'line-join': 'round' },
      paint: { 'line-color': '#00e5ff', 'line-width': 7, 'line-opacity': 0.28, 'line-blur': 3 },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.history1871Glow, 'visibility', vis1871);
  }

  if (!map.getLayer(LAYER_IDS.history1871Line)) {
    map.addLayer({
      id: LAYER_IDS.history1871Line,
      type: 'line',
      source: SRC_HISTORY_ZONES,
      filter: ['==', ['get', 'era'], '1871'],
      layout: { visibility: vis1871, 'line-join': 'round' },
      paint: {
        'line-color': '#00e5ff',
        'line-width': 2.2,
        'line-opacity': 0.95,
        'line-dasharray': [4, 2],
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.history1871Line, 'visibility', vis1871);
  }
  return created;
}

const SURGE_BAND_LAYERS: ReadonlyArray<{
  level: 1 | 2 | 3 | 4;
  layerId: string;
  color: string;
  opacity: number;
}> = [
  { level: 1, layerId: LAYER_IDS.surgeWaterBand1, color: '#0097a7', opacity: 0.36 },
  { level: 2, layerId: LAYER_IDS.surgeWaterBand2, color: '#0288d1', opacity: 0.46 },
  { level: 3, layerId: LAYER_IDS.surgeWaterBand3, color: '#00b8d4', opacity: 0.56 },
  { level: 4, layerId: LAYER_IDS.surgeWaterBand4, color: '#00e5ff', opacity: 0.66 },
];

function syncSurgeWaterLayer(
  map: MapLibreMap,
  datasets: LoadedCamiguinDatasets | null,
  surgeMeters: number,
  terrainExaggeration: number,
): boolean {
  let created = false;
  const data = datasets
    ? buildSurgeWaterGeoJson(surgeMeters, datasets.boundaries, datasets.hazards)
    : EMPTY_FC;
  upsertGeoJsonSource(map, SRC_SURGE_WATER, data);

  const visible = surgeMeters > 0 && data.features.length > 0 ? 'visible' : 'none';
  const heightFactor = Math.round(16 * terrainExaggeration);

  for (const band of SURGE_BAND_LAYERS) {
    if (!map.getLayer(band.layerId)) {
      created = true;
      map.addLayer({
        id: band.layerId,
        type: 'fill-extrusion',
        source: SRC_SURGE_WATER,
        filter: ['==', ['get', 'severity_level'], band.level],
        layout: { visibility: visible },
        paint: {
          'fill-extrusion-color': band.color,
          'fill-extrusion-base': 0,
          'fill-extrusion-height': ['*', ['get', 'height_m'], heightFactor],
          'fill-extrusion-opacity': band.opacity,
          'fill-extrusion-vertical-gradient': true,
        },
      });
    } else {
      map.setLayoutProperty(band.layerId, 'visibility', visible);
      map.setPaintProperty(band.layerId, 'fill-extrusion-height', [
        '*',
        ['get', 'height_m'],
        heightFactor,
      ]);
    }
  }
  return created;
}

function syncRouteOverlayLayers(
  map: MapLibreMap,
  datasets: LoadedCamiguinDatasets | null,
  activeDrawer: DrawerId | null,
  blockedEdgeIds: readonly string[],
  routeResult: EvacuationRouteResult | null,
): boolean {
  let created = false;
  const isRouteMode = activeDrawer === 'route';
  if (!isRouteMode) {
    for (const id of [
      LAYER_IDS.routeNetworkHit,
      LAYER_IDS.routeNetworkPassable,
      LAYER_IDS.routeNetworkBlockedGlow,
      LAYER_IDS.routeNetworkBlocked,
      LAYER_IDS.activeRouteGlow,
      LAYER_IDS.activeRouteCasing,
      LAYER_IDS.activeRouteLine,
      LAYER_IDS.routeDestHalo,
      LAYER_IDS.routeDestCore,
    ]) {
      setLayerVisibility(map, id, false);
    }
    return false;
  }

  const networkVis = datasets ? 'visible' : 'none';
  upsertGeoJsonSource(map, SRC_ROUTE_NETWORK, buildRouteNetworkGeoJson(datasets, blockedEdgeIds));

  if (!map.getLayer(LAYER_IDS.routeNetworkHit)) {
    created = true;
    map.addLayer({
      id: LAYER_IDS.routeNetworkHit,
      type: 'line',
      source: SRC_ROUTE_NETWORK,
      layout: { visibility: networkVis, 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#00e5ff', 'line-width': 14, 'line-opacity': 0.01 },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.routeNetworkHit, 'visibility', networkVis);
  }

  if (!map.getLayer(LAYER_IDS.routeNetworkPassable)) {
    map.addLayer({
      id: LAYER_IDS.routeNetworkPassable,
      type: 'line',
      source: SRC_ROUTE_NETWORK,
      filter: ['!', ['get', 'blocked']],
      layout: { visibility: networkVis, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#6fa8b8',
        'line-width': ['case', ['get', 'is_circumferential'], 3.2, 2.4],
        'line-opacity': 0.72,
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.routeNetworkPassable, 'visibility', networkVis);
  }

  if (!map.getLayer(LAYER_IDS.routeNetworkBlockedGlow)) {
    map.addLayer({
      id: LAYER_IDS.routeNetworkBlockedGlow,
      type: 'line',
      source: SRC_ROUTE_NETWORK,
      filter: ['get', 'blocked'],
      layout: { visibility: networkVis, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#ff3d3d',
        'line-width': 10,
        'line-opacity': 0.36,
        'line-blur': 2.5,
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.routeNetworkBlockedGlow, 'visibility', networkVis);
  }

  if (!map.getLayer(LAYER_IDS.routeNetworkBlocked)) {
    map.addLayer({
      id: LAYER_IDS.routeNetworkBlocked,
      type: 'line',
      source: SRC_ROUTE_NETWORK,
      filter: ['get', 'blocked'],
      layout: { visibility: networkVis, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#ff3d3d',
        'line-width': 5,
        'line-opacity': 0.98,
        'line-dasharray': [2, 1.5],
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.routeNetworkBlocked, 'visibility', networkVis);
  }

  const hasRoute =
    isRouteMode && routeResult?.status === 'ok' && routeResult.routeGeoJson !== null;
  const routeData: FeatureCollection = hasRoute && routeResult.routeGeoJson
    ? { type: 'FeatureCollection', features: [routeResult.routeGeoJson] }
    : EMPTY_FC;
  const routeVis = hasRoute ? 'visible' : 'none';
  upsertGeoJsonSource(map, SRC_ACTIVE_ROUTE, routeData);

  if (!map.getLayer(LAYER_IDS.activeRouteGlow)) {
    map.addLayer({
      id: LAYER_IDS.activeRouteGlow,
      type: 'line',
      source: SRC_ACTIVE_ROUTE,
      layout: { visibility: routeVis, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#d4af37',
        'line-width': 12,
        'line-opacity': 0.34,
        'line-blur': 3,
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.activeRouteGlow, 'visibility', routeVis);
  }

  if (!map.getLayer(LAYER_IDS.activeRouteCasing)) {
    map.addLayer({
      id: LAYER_IDS.activeRouteCasing,
      type: 'line',
      source: SRC_ACTIVE_ROUTE,
      layout: { visibility: routeVis, 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#04040a', 'line-width': 8, 'line-opacity': 0.78 },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.activeRouteCasing, 'visibility', routeVis);
  }

  if (!map.getLayer(LAYER_IDS.activeRouteLine)) {
    map.addLayer({
      id: LAYER_IDS.activeRouteLine,
      type: 'line',
      source: SRC_ACTIVE_ROUTE,
      layout: { visibility: routeVis, 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#d4af37', 'line-width': 5.5, 'line-opacity': 0.98 },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.activeRouteLine, 'visibility', routeVis);
  }

  const destData: FeatureCollection =
    hasRoute && routeResult.destination
      ? {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: { name: routeResult.destination.name },
              geometry: {
                type: 'Point',
                coordinates: [routeResult.destination.lng, routeResult.destination.lat],
              },
            },
          ],
        }
      : EMPTY_FC;
  upsertGeoJsonSource(map, SRC_ROUTE_DEST, destData);

  if (!map.getLayer(LAYER_IDS.routeDestHalo)) {
    map.addLayer({
      id: LAYER_IDS.routeDestHalo,
      type: 'circle',
      source: SRC_ROUTE_DEST,
      layout: { visibility: routeVis },
      paint: {
        'circle-radius': 14,
        'circle-color': '#d4af37',
        'circle-opacity': 0.22,
        'circle-stroke-color': '#d4af37',
        'circle-stroke-width': 2,
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.routeDestHalo, 'visibility', routeVis);
  }

  if (!map.getLayer(LAYER_IDS.routeDestCore)) {
    map.addLayer({
      id: LAYER_IDS.routeDestCore,
      type: 'circle',
      source: SRC_ROUTE_DEST,
      layout: { visibility: routeVis },
      paint: {
        'circle-radius': 6,
        'circle-color': '#f0d060',
        'circle-stroke-color': '#04040a',
        'circle-stroke-width': 2,
      },
    });
  } else {
    map.setLayoutProperty(LAYER_IDS.routeDestCore, 'visibility', routeVis);
  }
  return created;
}

interface HoverTooltipState {
  key: string;
  title: string;
  subtitle: string;
  x: number;
  y: number;
  tone: 'poi' | 'quake';
}

const POI_CATEGORY_LABELS: Record<string, string> = {
  hospital: 'Hospital',
  evacuation_center: 'Evacuation Center',
  school: 'School',
  barangay_hall: 'Barangay Hall',
  port: 'Port',
  airport: 'Airport',
  landmark: 'Landmark',
};

function formatPoiCategoryLabel(category: unknown): string {
  if (typeof category !== 'string' || !category) return 'Point of Interest';
  return POI_CATEGORY_LABELS[category] ?? category.replace(/_/g, ' ');
}

function buildHoverTooltipFromFeature(
  hit: maplibregl.MapGeoJSONFeature,
  x: number,
  y: number,
): HoverTooltipState | null {
  const props = (hit.properties ?? {}) as Record<string, unknown>;
  const layerId = hit.layer?.id ?? '';

  if (
    layerId === LAYER_IDS.poisFacilitiesCircle ||
    layerId === LAYER_IDS.poisLifelinesCircle
  ) {
    const name = typeof props.name === 'string' && props.name.trim() ? props.name.trim() : 'Facility';
    const cat = formatPoiCategoryLabel(props.category);
    const locParts = [
      typeof props.barangay === 'string' && props.barangay.trim() ? props.barangay.trim() : null,
      typeof props.municipality === 'string' && props.municipality.trim()
        ? props.municipality.trim()
        : null,
    ].filter(Boolean);
    const subtitle = locParts.length > 0 ? `${cat} · ${locParts.join(', ')}` : cat;
    const key = `poi:${typeof props.id === 'string' ? props.id : name}`;
    return { key, title: name, subtitle, x, y, tone: 'poi' };
  }

  if (layerId === LAYER_IDS.quakesCore || layerId === LAYER_IDS.quakesRing) {
    const magRaw = Number(props.magnitude);
    const magLabel = Number.isFinite(magRaw) ? `M${magRaw.toFixed(1)}` : 'Quake';
    const place =
      typeof props.place === 'string' && props.place.trim() ? props.place.trim() : '';
    const depthRaw = Number(props.depthKm);
    const distRaw = Number(props.distanceKm);
    const subParts: string[] = [];
    if (Number.isFinite(depthRaw)) subParts.push(`Depth ${depthRaw.toFixed(0)} km`);
    if (Number.isFinite(distRaw)) subParts.push(`${distRaw.toFixed(0)} km away`);
    const subtitle = subParts.length > 0 ? subParts.join(' · ') : 'Seismic event';
    const key = `quake:${typeof props.id === 'string' ? props.id : `${magLabel}:${place}`}`;
    return {
      key,
      title: place ? `${magLabel} · ${place}` : magLabel,
      subtitle,
      x,
      y,
      tone: 'quake',
    };
  }

  return null;
}

const ORBIT_DEG_PER_SEC = 6;
const TOOLTIP_MAX_WIDTH = 248;
const TOOLTIP_EST_HEIGHT = 64;

export function MapViewport() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const savedPlaceMarkersRef = useRef<Map<string, Marker>>(new Map());
  const [mapError, setMapError] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [hoverTooltip, setHoverTooltip] = useState<HoverTooltipState | null>(null);

  const {
    datasets,
    basemap,
    viewMode,
    activeLayers,
    hazardOpacity,
    liveNoahEnabled,
    liveNoahStatus,
    setLiveNoahStatus,
    bumpNoahDataVersion,
    terrainExaggeration,
    activeDrawer,
    selectedPin,
    setSelectedPin,
    selectedBoundaryId,
    setSelectedBoundaryId,
    blockedEdgeIds,
    toggleBlockedEdge,
    activeRouteResult,
    surgeMeters,
    historicalEra,
    setActiveDrawer,
    setCursorInfo,
    mapInstanceRef,
    mapControllerRef,
    registerMapController,
    thermalDemoMode,
    rainRadarPlaying,
    rainRadarFrames,
    setRainRadarFrames,
    rainRadarIndex,
    setRainRadarIndex,
    setRainRadarStatus,
    orbitActive,
    setOrbitActive,
    introPhase,
    setIntroPhase,
    introSkipToken,
    telemetry,
    savedPlaces,
    measurePoints,
    addMeasurePoint,
  } = useTwinStore();

  const currentRadarUrlRef = useRef<string | null>(null);

  const boundariesRef = useRef(datasets?.boundaries ?? null);
  const viewModeRef = useRef(viewMode);
  const basemapRef = useRef(basemap);
  const activeLayersRef = useRef(activeLayers);
  const hazardOpacityRef = useRef(hazardOpacity);
  const liveNoahEnabledRef = useRef(liveNoahEnabled);
  const liveNoahStatusRef = useRef<LiveNoahStatus>(liveNoahStatus);
  const noahLoadedRef = useRef(false);
  const noahFailedRef = useRef(false);
  const buildingsLoadedRef = useRef(false);
  const prevLiveNoahEnabledRef = useRef(liveNoahEnabled);
  const selectedBoundaryIdRef = useRef(selectedBoundaryId);
  const activeDrawerRef = useRef<DrawerId | null>(activeDrawer);
  const toggleBlockedEdgeRef = useRef(toggleBlockedEdge);
  const addMeasurePointRef = useRef(addMeasurePoint);
  const terrainEnabledRef = useRef(activeLayers.has('terrain_3d'));
  const exaggerationRef = useRef(terrainExaggeration);
  const initialPinRef = useRef(selectedPin);
  const selectedPinRef = useRef(selectedPin);
  const terrainUrlRef = useRef(DEFAULT_TERRAIN_PMTILES_URL);
  const orbitActiveRef = useRef(orbitActive);
  const introPhaseRef = useRef(introPhase);
  const finishIntroRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    introPhaseRef.current = introPhase;
  }, [introPhase]);

  useEffect(() => {
    if (introSkipToken > 0) {
      finishIntroRef.current?.();
    }
  }, [introSkipToken]);

  useEffect(() => {
    orbitActiveRef.current = orbitActive;
  }, [orbitActive]);

  useEffect(() => {
    selectedPinRef.current = selectedPin;
  }, [selectedPin]);

  useEffect(() => {
    boundariesRef.current = datasets?.boundaries ?? null;
  }, [datasets]);

  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  useEffect(() => {
    basemapRef.current = basemap;
  }, [basemap]);

  useEffect(() => {
    activeLayersRef.current = activeLayers;
    terrainEnabledRef.current = activeLayers.has('terrain_3d');
  }, [activeLayers]);

  useEffect(() => {
    hazardOpacityRef.current = hazardOpacity;
  }, [hazardOpacity]);

  useEffect(() => {
    liveNoahEnabledRef.current = liveNoahEnabled;
  }, [liveNoahEnabled]);

  useEffect(() => {
    liveNoahStatusRef.current = liveNoahStatus;
  }, [liveNoahStatus]);

  useEffect(() => {
    selectedBoundaryIdRef.current = selectedBoundaryId;
  }, [selectedBoundaryId]);

  useEffect(() => {
    activeDrawerRef.current = activeDrawer;
  }, [activeDrawer]);

  useEffect(() => {
    toggleBlockedEdgeRef.current = toggleBlockedEdge;
  }, [toggleBlockedEdge]);

  useEffect(() => {
    addMeasurePointRef.current = addMeasurePoint;
  }, [addMeasurePoint]);

  useEffect(() => {
    exaggerationRef.current = terrainExaggeration;
  }, [terrainExaggeration]);

  // Initialize MapLibre once on mount.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    ensurePmtilesProtocol();

    const perf = detectDevicePerfProfile();
    const mountTimeMs = Date.now();
    const shouldRunGlobeIntro = introPhaseRef.current === 'booting';
    let introFinished = !shouldRunGlobeIntro;
    const introTimers: number[] = [];

    const clearIntroTimers = () => {
      while (introTimers.length > 0) {
        const id = introTimers.pop();
        if (id !== undefined) {
          window.clearTimeout(id);
        }
      }
    };

    let map: MapLibreMap;
    try {
      map = new maplibregl.Map({
        container,
        style: buildTwinBaseStyle(basemapRef.current, {
          terrainUrl: terrainUrlRef.current,
          terrainEnabled: terrainEnabledRef.current && viewModeRef.current === '3d',
          terrainExaggeration: exaggerationRef.current,
          projection: shouldRunGlobeIntro ? 'globe' : 'mercator',
        }),
        center: shouldRunGlobeIntro
          ? INTRO_WAYPOINTS.start.center
          : [CAMIGUIN_CENTER.lng, CAMIGUIN_CENTER.lat],
        zoom: shouldRunGlobeIntro ? INTRO_WAYPOINTS.start.zoom : INTRO_START_ZOOM,
        pitch: shouldRunGlobeIntro ? INTRO_WAYPOINTS.start.pitch : INTRO_START_PITCH,
        bearing: 0,
        minZoom: shouldRunGlobeIntro ? 0 : ISLAND_MIN_ZOOM,
        maxZoom: 18,
        maxPitch: 75,
        pixelRatio: perf.mapPixelRatio,
        maxTileCacheSize: perf.maxTileCacheSize,
        fadeDuration: 150,
        ...(shouldRunGlobeIntro ? {} : { maxBounds: REGION_MAX_BOUNDS }),
        canvasContextAttributes: {
          antialias: perf.antialias,
          powerPreference: 'high-performance',
        },
        attributionControl: false,
      });
    } catch (error) {
      setMapError(
        error instanceof Error
          ? error.message
          : 'WebGL map renderer could not be initialized on this browser.',
      );
      return;
    }

    mapRef.current = map;
    mapInstanceRef.current = map;

    map.addControl(new ScaleControl({ maxWidth: 108, unit: 'metric' }), 'bottom-left');
    map.addControl(new AttributionControl({ compact: true }), 'bottom-right');
    let attribTouched = false;
    const attribEl = map.getContainer().querySelector('.maplibregl-ctrl-attrib');
    const collapseAttribution = () => {
      const el = map.getContainer().querySelector('.maplibregl-ctrl-attrib');
      if (!el || attribTouched) return;
      el.classList.remove('maplibregl-compact-show');
      el.removeAttribute('open');
    };
    const onAttribClick = () => {
      attribTouched = true;
    };
    attribEl?.addEventListener('click', onAttribClick);
    collapseAttribution();

    const queryElevationRawSafe = (lat: number, lng: number): number | null => {
      try {
        const value = map.queryTerrainElevation({ lng, lat });
        return typeof value === 'number' && Number.isFinite(value) ? value : null;
      } catch {
        return null;
      }
    };

    const queryElevationSafe = (lat: number, lng: number): number | null => {
      const raw = queryElevationRawSafe(lat, lng);
      return raw !== null ? Math.round(raw) : null;
    };

    const querySlopeSafe = (lat: number, lng: number): number | null => {
      const north = offsetPointMeters(lat, lng, DEFAULT_SLOPE_STEP_METERS, 0);
      const south = offsetPointMeters(lat, lng, -DEFAULT_SLOPE_STEP_METERS, 0);
      const east = offsetPointMeters(lat, lng, 0, DEFAULT_SLOPE_STEP_METERS);
      const west = offsetPointMeters(lat, lng, 0, -DEFAULT_SLOPE_STEP_METERS);
      return computeSlopeDegrees({
        northM: queryElevationRawSafe(north.lat, north.lng),
        southM: queryElevationRawSafe(south.lat, south.lng),
        eastM: queryElevationRawSafe(east.lat, east.lng),
        westM: queryElevationRawSafe(west.lat, west.lng),
        stepMeters: DEFAULT_SLOPE_STEP_METERS,
      });
    };

    const enrichPinFromTerrain = () => {
      const pin = selectedPinRef.current;
      if (!pin || (pin.elevationM !== null && pin.slopeDeg !== null)) return;
      const nextElev = pin.elevationM ?? queryElevationSafe(pin.lat, pin.lng);
      const nextSlope = pin.slopeDeg ?? querySlopeSafe(pin.lat, pin.lng);
      if (nextElev !== pin.elevationM || nextSlope !== pin.slopeDeg) {
        const updated = { ...pin, elevationM: nextElev, slopeDeg: nextSlope };
        selectedPinRef.current = updated;
        setSelectedPin(updated);
      }
    };

    let boundsMode: 'island' | 'seismic' | 'par' = shouldRunGlobeIntro ? 'par' : 'island';

    const finalizeIntro = (jumpImmediately: boolean) => {
      if (introFinished) return;
      introFinished = true;
      clearIntroTimers();
      finishIntroRef.current = null;

      try {
        map.stop();
      } catch {
        // Ignore if map is already idle or disposing.
      }
      setLayerVisibility(map, LAYER_IDS.introBeaconGlow, false);
      setLayerVisibility(map, LAYER_IDS.introBeaconRing, false);
      setLayerVisibility(map, LAYER_IDS.introBeaconCore, false);

      try {
        map.setProjection({ type: 'mercator' });
      } catch {
        // Ignore if projection API is unavailable.
      }
      map.setMaxBounds(REGION_MAX_BOUNDS);
      map.setMinZoom(ISLAND_MIN_ZOOM);
      boundsMode = 'island';

      if (jumpImmediately) {
        const is3d = viewModeRef.current === '3d';
        map.jumpTo({
          center: [CAMIGUIN_CENTER.lng, CAMIGUIN_CENTER.lat],
          zoom: ISLAND_HOME_ZOOM,
          pitch: is3d ? ISLAND_HOME_PITCH_3D : 0,
          bearing: is3d ? ISLAND_HOME_BEARING_3D : 0,
        });
      }
      setIntroPhase('complete');
    };

    if (shouldRunGlobeIntro) {
      finishIntroRef.current = () => finalizeIntro(true);
      // Failsafe so the boot screen never stalls even on slow/offline tiles.
      introTimers.push(
        window.setTimeout(() => {
          if (!introFinished && introPhaseRef.current === 'booting') {
            finalizeIntro(true);
          }
        }, INTRO_BOOT_MAX_MS + 3500),
      );
    }

    const applyIslandBounds = () => {
      if (boundsMode === 'island') return;
      map.setMaxBounds(REGION_MAX_BOUNDS);
      map.setMinZoom(ISLAND_MIN_ZOOM);
      boundsMode = 'island';
    };

    const ensureRegionalBounds = () => {
      if (boundsMode === 'seismic') return;
      map.setMaxBounds(SEISMIC_MAX_BOUNDS);
      map.setMinZoom(REGIONAL_MIN_ZOOM);
      boundsMode = 'seismic';
    };

    const ensureParBounds = () => {
      if (boundsMode === 'par') return;
      map.setMaxBounds(PAR_MAX_BOUNDS);
      map.setMinZoom(PAR_MIN_ZOOM);
      boundsMode = 'par';
    };

    const flyToHome = () => {
      const reduced = prefersReducedMotion();
      const targetView = viewModeRef.current;
      applyIslandBounds();
      map.flyTo({
        center: [CAMIGUIN_CENTER.lng, CAMIGUIN_CENTER.lat],
        zoom: ISLAND_HOME_ZOOM,
        pitch: targetView === '3d' ? ISLAND_HOME_PITCH_3D : 0,
        bearing: targetView === '3d' ? ISLAND_HOME_BEARING_3D : 0,
        duration: reduced ? 0 : 1200,
        essential: true,
      });
    };

    const controller: MapController = {
      flyTo: ({ lat, lng, zoom, pitch, bearing, duration }) => {
        const reduced = prefersReducedMotion();
        if (isInsideBounds(lng, lat, REGION_MAX_BOUNDS)) {
          applyIslandBounds();
        }
        map.flyTo({
          center: [lng, lat],
          zoom: zoom ?? Math.max(map.getZoom(), 13.2),
          pitch: pitch ?? (viewModeRef.current === '3d' ? 52 : 0),
          bearing: bearing ?? map.getBearing(),
          duration: reduced ? 0 : (duration ?? 1100),
          essential: true,
        });
      },
      flyToRegional: (lat, lng, zoom) => {
        const reduced = prefersReducedMotion();
        const targetZoom = zoom ?? 9.2;
        const insideIslandRegion =
          isInsideBounds(lng, lat, REGION_MAX_BOUNDS) && targetZoom >= ISLAND_MIN_ZOOM;
        const insideSeismicRegion =
          isInsideBounds(lng, lat, SEISMIC_MAX_BOUNDS) && targetZoom >= REGIONAL_MIN_ZOOM;
        if (insideIslandRegion) {
          applyIslandBounds();
        } else if (insideSeismicRegion) {
          ensureRegionalBounds();
        } else {
          ensureParBounds();
        }
        map.flyTo({
          center: [lng, lat],
          zoom: targetZoom,
          pitch: viewModeRef.current === '3d' && insideIslandRegion ? 52 : 0,
          bearing: insideIslandRegion ? map.getBearing() : 0,
          duration: reduced ? 0 : 1100,
          essential: true,
        });
      },
      resetIslandView: flyToHome,
      zoomIn: () => {
        map.zoomIn({ duration: prefersReducedMotion() ? 0 : 280 });
      },
      zoomOut: () => {
        map.zoomOut({ duration: prefersReducedMotion() ? 0 : 280 });
      },
      panBy: (dx: number, dy: number) => {
        map.panBy([dx, dy], { duration: prefersReducedMotion() ? 0 : 260 });
      },
      queryElevation: queryElevationSafe,
      querySlope: querySlopeSafe,
      queryNoahHazardsAtPoint: (lat: number, lng: number): HazardFeature[] => {
        if (!liveNoahEnabledRef.current || !map.getSource(NOAH_SOURCE_ID)) {
          return [];
        }
        const results: HazardFeature[] = [];
        const seen = new Set<string>();
        for (const sourceLayer of NOAH_ALL_SOURCE_LAYERS) {
          let features: maplibregl.GeoJSONFeature[] = [];
          try {
            features = map.querySourceFeatures(NOAH_SOURCE_ID, { sourceLayer });
          } catch {
            continue;
          }
          for (const raw of features) {
            const geom = raw.geometry;
            if (!geom || (geom.type !== 'Polygon' && geom.type !== 'MultiPolygon')) {
              continue;
            }
            if (!pointInHazardGeometry(lng, lat, geom as Polygon | MultiPolygon)) {
              continue;
            }
            const normalized = normalizeNoahVectorFeature(sourceLayer, {
              geometry: geom,
              properties: (raw.properties ?? {}) as Record<string, unknown>,
            });
            if (!normalized) continue;
            const key = `${normalized.properties.hazard_category}:${normalized.properties.sub_type}:${normalized.properties.severity_level}`;
            if (seen.has(key)) continue;
            seen.add(key);
            results.push(normalized);
          }
        }
        return results;
      },
    };

    registerMapController(controller);

    // Swallow remote tile / DEM / glyph / pmtiles fetch failures so overlays stay usable offline,
    // while surfacing real style or expression errors in development.
    map.on('error', (event) => {
      if (isNoahTileError(event) && liveNoahEnabledRef.current && !noahLoadedRef.current) {
        if (!noahFailedRef.current) {
          noahFailedRef.current = true;
          setLiveNoahStatus('fallback');
        }
      }
      if (isIgnorableMapTileError(event)) return;
      if (import.meta.env.DEV) {
        console.warn('[LANTAW MapLibre error]', event?.error ?? event);
      }
    });

    map.on('sourcedata', (event) => {
      if (event.sourceId === TERRAIN_SOURCE_ID && event.isSourceLoaded) {
        enrichPinFromTerrain();
      }
      if (event.sourceId === NOAH_SOURCE_ID && event.isSourceLoaded) {
        if (!noahFailedRef.current) {
          noahLoadedRef.current = true;
          if (liveNoahEnabledRef.current) {
            setLiveNoahStatus('live');
            bumpNoahDataVersion();
          }
        }
      }
    });

    map.on('idle', enrichPinFromTerrain);

    map.on('load', () => {
      collapseAttribution();
      setMapReady(true);

      const reduced = prefersReducedMotion();
      const targetPin = initialPinRef.current;
      const is3d = viewModeRef.current === '3d';

      if (shouldRunGlobeIntro && !introFinished && !reduced && !targetPin) {
        // Add imperial-gold orbital target beacon on Camiguin Island
        upsertGeoJsonSource(map, SRC_INTRO_BEACON, buildIntroBeaconGeoJson());
        if (!map.getLayer(LAYER_IDS.introBeaconGlow)) {
          map.addLayer({
            id: LAYER_IDS.introBeaconGlow,
            type: 'circle',
            source: SRC_INTRO_BEACON,
            paint: {
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 1.5, 22, 6, 30, 11, 14],
              'circle-color': '#d4af37',
              'circle-opacity': 0.24,
              'circle-blur': 0.7,
            },
          });
        }
        if (!map.getLayer(LAYER_IDS.introBeaconRing)) {
          map.addLayer({
            id: LAYER_IDS.introBeaconRing,
            type: 'circle',
            source: SRC_INTRO_BEACON,
            paint: {
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 1.5, 11, 6, 15, 11, 8],
              'circle-color': 'rgba(212, 175, 55, 0.08)',
              'circle-stroke-color': '#f0d060',
              'circle-stroke-width': 1.8,
            },
          });
        }
        if (!map.getLayer(LAYER_IDS.introBeaconCore)) {
          map.addLayer({
            id: LAYER_IDS.introBeaconCore,
            type: 'circle',
            source: SRC_INTRO_BEACON,
            paint: {
              'circle-radius': 3.5,
              'circle-color': '#00e5ff',
              'circle-stroke-color': '#04040a',
              'circle-stroke-width': 1,
            },
          });
        }

        const elapsed = Date.now() - mountTimeMs;
        const bootDelay = Math.max(0, INTRO_BOOT_MIN_MS - elapsed);

        introTimers.push(
          window.setTimeout(() => {
            if (introFinished) return;
            // Stage 1: Dissolve boot curtain -> spin full 3D Earth smoothly into the Philippines
            setIntroPhase('globe');
            map.easeTo({
              center: INTRO_WAYPOINTS.globeSpin.center,
              zoom: INTRO_WAYPOINTS.globeSpin.zoom,
              pitch: INTRO_WAYPOINTS.globeSpin.pitch,
              bearing: INTRO_WAYPOINTS.globeSpin.bearing,
              duration: INTRO_WAYPOINTS.globeSpin.durationMs,
              easing: globeSpinEasing,
              essential: true,
            });

            // Stage 2: Crisp target lock over Mindanao & Camiguin
            introTimers.push(
              window.setTimeout(() => {
                if (introFinished) return;
                setIntroPhase('locking');
                map.flyTo({
                  center: INTRO_WAYPOINTS.targetLock.center,
                  zoom: INTRO_WAYPOINTS.targetLock.zoom,
                  pitch: INTRO_WAYPOINTS.targetLock.pitch,
                  bearing: INTRO_WAYPOINTS.targetLock.bearing,
                  duration: INTRO_WAYPOINTS.targetLock.durationMs,
                  curve: 1.15,
                  essential: true,
                });

                // Stage 3: Efficient dramatic descent straight into Camiguin 3D terrain
                introTimers.push(
                  window.setTimeout(() => {
                    if (introFinished) return;
                    setIntroPhase('zooming');
                    map.flyTo({
                      center: INTRO_WAYPOINTS.descent.center,
                      zoom: ISLAND_HOME_ZOOM,
                      pitch: is3d ? ISLAND_HOME_PITCH_3D : 0,
                      bearing: is3d ? ISLAND_HOME_BEARING_3D : 0,
                      duration: INTRO_WAYPOINTS.descent.durationMs,
                      curve: 1.4,
                      essential: true,
                    });

                    // Stage 4: Land, switch to mercator + island bounds, reveal HUD
                    introTimers.push(
                      window.setTimeout(() => {
                        finalizeIntro(false);
                      }, INTRO_WAYPOINTS.descent.durationMs + 60),
                    );
                  }, INTRO_WAYPOINTS.targetLock.durationMs + INTRO_LOCK_HOLD_MS),
                );
              }, INTRO_WAYPOINTS.globeSpin.durationMs),
            );
          }, bootDelay),
        );
        return;
      }

      if (targetPin) {
        map.flyTo({
          center: [targetPin.lng, targetPin.lat],
          zoom: 12.6,
          pitch: is3d ? ISLAND_HOME_PITCH_3D : 0,
          bearing: is3d ? ISLAND_HOME_BEARING_3D : 0,
          duration: reduced ? 0 : 1700,
          essential: true,
        });
      } else {
        map.flyTo({
          center: [CAMIGUIN_CENTER.lng, CAMIGUIN_CENTER.lat],
          zoom: ISLAND_HOME_ZOOM,
          pitch: is3d ? ISLAND_HOME_PITCH_3D : 0,
          bearing: is3d ? ISLAND_HOME_BEARING_3D : 0,
          duration: reduced ? 0 : 1900,
          essential: true,
        });
      }
    });

    let rafId: number | null = null;
    let pendingHover: { lat: number; lng: number; x: number; y: number } | null = null;
    let lastHoveredPoint: { lat: number; lng: number } | null = null;
    let lastTooltipSig = '';

    const clearHoverTooltip = () => {
      if (lastTooltipSig !== '') {
        lastTooltipSig = '';
        setHoverTooltip(null);
      }
    };

    const stopOrbitOnUserInput = () => {
      if (orbitActiveRef.current) {
        orbitActiveRef.current = false;
        setOrbitActive(false);
      }
    };

    const updateCursorAt = (point: { lat: number; lng: number }) => {
      const boundaries = boundariesRef.current;
      const match = boundaries ? findBarangayAtPoint(point, boundaries) : null;
      const elevationM = queryElevationSafe(point.lat, point.lng);

      setCursorInfo({
        lat: point.lat,
        lng: point.lng,
        barangay: match?.barangay ?? null,
        municipality: match?.municipality ?? null,
        elevationM,
        zoom: map.getZoom(),
      });
    };

    const getInteractivePoiLayers = () =>
      [LAYER_IDS.poisFacilitiesCircle, LAYER_IDS.poisLifelinesCircle].filter((id) =>
        Boolean(map.getLayer(id)),
      );

    const getInteractiveQuakeLayers = () =>
      [LAYER_IDS.quakesCore, LAYER_IDS.quakesRing, LAYER_IDS.quakesLabel].filter((id) =>
        Boolean(map.getLayer(id)),
      );

    const getTooltipQuakeLayers = () =>
      [LAYER_IDS.quakesCore, LAYER_IDS.quakesRing].filter((id) =>
        Boolean(map.getLayer(id)),
      );

    const getInteractiveThermalLayers = () =>
      [LAYER_IDS.thermalCore, LAYER_IDS.thermalGlow].filter((id) =>
        Boolean(map.getLayer(id)),
      );

    const getInteractiveRouteRoadLayers = () =>
      [
        LAYER_IDS.routeNetworkHit,
        LAYER_IDS.routeNetworkPassable,
        LAYER_IDS.routeNetworkBlocked,
      ].filter((id) => Boolean(map.getLayer(id)));

    let lastFlushMs = 0;
    let throttleTimer: number | null = null;

    const flushCursor = () => {
      rafId = null;
      throttleTimer = null;
      if (!pendingHover) return;
      if (!introFinished || map.isMoving() || map.isZooming()) {
        pendingHover = null;
        return;
      }

      lastFlushMs = performance.now();
      const sample = pendingHover;
      pendingHover = null;
      lastHoveredPoint = { lat: sample.lat, lng: sample.lng };
      updateCursorAt(lastHoveredPoint);

      if (activeDrawerRef.current === 'measure') {
        map.getCanvas().style.cursor = 'crosshair';
        clearHoverTooltip();
        return;
      }

      const isRouteMode = activeDrawerRef.current === 'route';
      const hoverLayers = isRouteMode
        ? [...getInteractiveRouteRoadLayers(), ...getInteractivePoiLayers()]
        : [
            ...getInteractiveQuakeLayers(),
            ...getInteractiveThermalLayers(),
            ...getInteractivePoiLayers(),
          ];

      if (hoverLayers.length === 0) {
        map.getCanvas().style.cursor = '';
        clearHoverTooltip();
        return;
      }

      const hits = map.queryRenderedFeatures([sample.x, sample.y], {
        layers: hoverLayers,
      });
      map.getCanvas().style.cursor = hits.length > 0 ? 'pointer' : '';

      const tooltipHit = hits.find((hit) => {
        const layerId = hit.layer?.id;
        return (
          layerId === LAYER_IDS.poisFacilitiesCircle ||
          layerId === LAYER_IDS.poisLifelinesCircle ||
          (!isRouteMode &&
            (layerId === LAYER_IDS.quakesCore || layerId === LAYER_IDS.quakesRing))
        );
      });

      const nextTooltip = tooltipHit
        ? buildHoverTooltipFromFeature(tooltipHit, sample.x, sample.y)
        : null;

      if (!nextTooltip) {
        clearHoverTooltip();
        return;
      }
      const nextSig = `${nextTooltip.key}:${Math.round(nextTooltip.x)}:${Math.round(nextTooltip.y)}`;
      if (nextSig !== lastTooltipSig) {
        lastTooltipSig = nextSig;
        setHoverTooltip(nextTooltip);
      }
    };

    const scheduleFlushCursor = () => {
      if (rafId !== null || throttleTimer !== null) return;
      const elapsed = performance.now() - lastFlushMs;
      if (elapsed >= perf.cursorThrottleMs) {
        rafId = window.requestAnimationFrame(flushCursor);
      } else {
        throttleTimer = window.setTimeout(() => {
          throttleTimer = null;
          if (pendingHover && rafId === null) {
            rafId = window.requestAnimationFrame(flushCursor);
          }
        }, perf.cursorThrottleMs - elapsed);
      }
    };

    const onCanvasMouseLeave = () => {
      pendingHover = null;
      map.getCanvas().style.cursor = '';
      clearHoverTooltip();
    };
    const canvasEl = map.getCanvas();
    canvasEl.addEventListener('mouseleave', onCanvasMouseLeave);

    map.on('dragstart', () => {
      stopOrbitOnUserInput();
      clearHoverTooltip();
    });
    map.on('wheel', stopOrbitOnUserInput);
    map.on('touchstart', stopOrbitOnUserInput);

    map.on('mousemove', (event) => {
      if (!introFinished || map.isMoving() || map.isZooming()) return;
      pendingHover = {
        lat: event.lngLat.lat,
        lng: event.lngLat.lng,
        x: event.point.x,
        y: event.point.y,
      };
      lastHoveredPoint = { lat: event.lngLat.lat, lng: event.lngLat.lng };
      scheduleFlushCursor();
    });

    map.on('zoomend', () => {
      const center = map.getCenter();
      updateCursorAt(lastHoveredPoint ?? { lat: center.lat, lng: center.lng });
    });

    map.on('click', (event) => {
      if (!introFinished) {
        finalizeIntro(true);
        return;
      }
      stopOrbitOnUserInput();
      clearHoverTooltip();
      // In MEASURE mode, clicking anywhere appends a terrain elevation profile waypoint.
      if (activeDrawerRef.current === 'measure') {
        addMeasurePointRef.current({
          lat: event.lngLat.lat,
          lng: event.lngLat.lng,
        });
        return;
      }
      // In ROUTE simulator mode, clicking a road segment toggles a roadblock instead of moving the origin pin.
      if (activeDrawerRef.current === 'route') {
        const routeRoadLayers = getInteractiveRouteRoadLayers();
        if (routeRoadLayers.length > 0) {
          const roadHits = map.queryRenderedFeatures(event.point, {
            layers: routeRoadLayers,
          });
          const edgeId = roadHits[0]?.properties?.edge_id;
          if (typeof edgeId === 'string' && edgeId.length > 0) {
            toggleBlockedEdgeRef.current(edgeId);
            return;
          }
        }

        const poiLayers = getInteractivePoiLayers();
        if (poiLayers.length > 0) {
          const poiHits = map.queryRenderedFeatures(event.point, { layers: poiLayers });
          const poiGeom = poiHits[0]?.geometry;
          if (poiGeom && poiGeom.type === 'Point') {
            const [lng, lat] = poiGeom.coordinates;
            const elevationM = queryElevationSafe(lat, lng);
            const slopeDeg = querySlopeSafe(lat, lng);
            setSelectedBoundaryId(null);
            setSelectedPin({ lat, lng, elevationM, slopeDeg });
            return;
          }
        }

        const lat = event.lngLat.lat;
        const lng = event.lngLat.lng;
        const elevationM = queryElevationSafe(lat, lng);
        const slopeDeg = querySlopeSafe(lat, lng);
        setSelectedBoundaryId(null);
        setSelectedPin({ lat, lng, elevationM, slopeDeg });
        return;
      }

      const quakeLayers = getInteractiveQuakeLayers();
      if (quakeLayers.length > 0) {
        const quakeHits = map.queryRenderedFeatures(event.point, { layers: quakeLayers });
        const hit = quakeHits[0];
        if (hit && hit.geometry.type === 'Point') {
          const [lng, lat] = hit.geometry.coordinates;
          const quakeId =
            typeof hit.properties?.id === 'string' ? hit.properties.id : null;
          setFocusedQuakeId(quakeId);
          controller.flyToRegional(lat, lng, 10.6);
          setActiveDrawer('alerts');
          return;
        }
      }

      const thermalLayers = getInteractiveThermalLayers();
      if (thermalLayers.length > 0) {
        const thermalHits = map.queryRenderedFeatures(event.point, {
          layers: thermalLayers,
        });
        const hit = thermalHits[0];
        if (hit && hit.geometry.type === 'Point') {
          const [lng, lat] = hit.geometry.coordinates;
          controller.flyTo({ lat, lng, zoom: 13.0 });
          if (!hit.properties?.isDemo) {
            setActiveDrawer('alerts');
          }
          return;
        }
      }

      const poiLayers = getInteractivePoiLayers();
      if (poiLayers.length > 0) {
        const poiHits = map.queryRenderedFeatures(event.point, { layers: poiLayers });
        const poiGeom = poiHits[0]?.geometry;
        if (poiGeom && poiGeom.type === 'Point') {
          const [lng, lat] = poiGeom.coordinates;
          const elevationM = queryElevationSafe(lat, lng);
          const slopeDeg = querySlopeSafe(lat, lng);
          setSelectedBoundaryId(null);
          setSelectedPin({ lat, lng, elevationM, slopeDeg });
          if (activeDrawerRef.current !== 'street') {
            setActiveDrawer('pin');
          }
          return;
        }
      }

      const lat = event.lngLat.lat;
      const lng = event.lngLat.lng;
      const elevationM = queryElevationSafe(lat, lng);
      const slopeDeg = querySlopeSafe(lat, lng);
      setSelectedBoundaryId(null);
      setSelectedPin({ lat, lng, elevationM, slopeDeg });
      if (activeDrawerRef.current !== 'street') {
        setActiveDrawer('pin');
      }
    });

    return () => {
      introFinished = true;
      clearIntroTimers();
      finishIntroRef.current = null;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      if (throttleTimer !== null) {
        window.clearTimeout(throttleTimer);
      }
      buildingsLoadedRef.current = false;
      canvasEl.removeEventListener('mouseleave', onCanvasMouseLeave);
      attribEl?.removeEventListener('click', onAttribClick);
      markerRef.current?.remove();
      markerRef.current = null;
      for (const marker of savedPlaceMarkersRef.current.values()) {
        marker.remove();
      }
      savedPlaceMarkersRef.current.clear();
      registerMapController(null);
      setMapReady(false);
      map.remove();
      mapRef.current = null;
      mapInstanceRef.current = null;
      currentRadarUrlRef.current = null;
    };
  }, [
    mapInstanceRef,
    registerMapController,
    setActiveDrawer,
    setCursorInfo,
    setLiveNoahStatus,
    bumpNoahDataVersion,
    setOrbitActive,
    setSelectedBoundaryId,
    setSelectedPin,
  ]);

  // Mount Camiguin vector overlay sources and layers once map and datasets are ready.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !datasets) return;
    mountCamiguinOverlayLayers(
      map,
      datasets,
      activeLayersRef.current,
      hazardOpacityRef.current,
      selectedBoundaryIdRef.current,
      basemapRef.current,
    );
    syncNoahPmtilesLayers(
      map,
      activeLayersRef.current,
      hazardOpacityRef.current,
      liveNoahEnabledRef.current,
      liveNoahStatusRef.current,
    );
    // Keep simulator and live telemetry overlays cleanly stacked above static layers regardless of load order.
    ensureOverlayStackOrder(map);
  }, [mapReady, datasets]);

  // Mount and synchronize live official UP NOAH PMTiles vector layers (with offline fallback).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const wasEnabled = prevLiveNoahEnabledRef.current;
    prevLiveNoahEnabledRef.current = liveNoahEnabled;

    if (liveNoahEnabled && liveNoahStatus === 'loading') {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setLiveNoahStatus('fallback');
        syncNoahPmtilesLayers(map, activeLayers, hazardOpacity, liveNoahEnabled, 'fallback');
        return;
      }
      if (noahLoadedRef.current && !noahFailedRef.current) {
        setLiveNoahStatus('live');
        syncNoahPmtilesLayers(map, activeLayers, hazardOpacity, liveNoahEnabled, 'live');
        return;
      }
      if (!wasEnabled && noahFailedRef.current && !noahLoadedRef.current) {
        noahFailedRef.current = false;
        resetNoahPmtilesSource(map);
      }
    }
    syncNoahPmtilesLayers(map, activeLayers, hazardOpacity, liveNoahEnabled, liveNoahStatus);
  }, [mapReady, activeLayers, hazardOpacity, liveNoahEnabled, liveNoahStatus, setLiveNoahStatus]);

  // Lazy-load 3.26 MiB OSM building footprints (13,864 3D extrusions) ONLY when the user turns on buildings_3d.
  const buildingsEnabled = activeLayers.has('buildings_3d');
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !datasets || !buildingsEnabled || buildingsLoadedRef.current) {
      return;
    }

    let cancelled = false;
    const buildingsUrl = resolveDatasetUrl(
      getAssetBaseUrl(),
      datasets.manifest.files?.buildings?.path ?? 'camiguin-buildings.geojson',
    );

    fetch(buildingsUrl)
      .then((res) => (res.ok ? res.json() : null))
      .then((raw: unknown) => {
        if (cancelled || !raw || typeof raw !== 'object') return;
        const fc = raw as FeatureCollection;
        if (fc.type !== 'FeatureCollection' || !Array.isArray(fc.features) || fc.features.length === 0) {
          return;
        }
        buildingsLoadedRef.current = true;
        upsertGeoJsonSource(map, SRC_BUILDINGS, fc);
        const paint = getBuildingsExtrusionPaint(basemapRef.current);
        const visible = activeLayersRef.current.has('buildings_3d') ? 'visible' : 'none';
        if (!map.getLayer(LAYER_IDS.buildings3d)) {
          map.addLayer({
            id: LAYER_IDS.buildings3d,
            type: 'fill-extrusion',
            source: SRC_BUILDINGS,
            minzoom: 13.5,
            layout: { visibility: visible },
            paint: {
              'fill-extrusion-color': paint.color,
              'fill-extrusion-base': 0,
              'fill-extrusion-height': ['coalesce', ['to-number', ['get', 'height_m']], 5],
              'fill-extrusion-opacity': paint.opacity,
              'fill-extrusion-vertical-gradient': true,
            },
          });
          ensureOverlayStackOrder(map);
        }
      })
      .catch(() => {
        // Optional asset — ignore cleanly when camiguin-buildings.geojson is absent or unreachable.
      });

    return () => {
      cancelled = true;
    };
  }, [mapReady, datasets, buildingsEnabled]);

  // Mount and update live telemetry overlays (quakes, rain, wind, thermal hotspots & scan frame).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    syncTelemetryOverlayLayers(map, telemetry, activeLayers, thermalDemoMode);
    ensureOverlayStackOrder(map);
  }, [mapReady, telemetry, activeLayers, thermalDemoMode]);

  // Fetch RainViewer radar loop metadata when Rainfall Overlay is toggled ON.
  const rainLayerOn = activeLayers.has('weather_rain');
  useEffect(() => {
    if (!rainLayerOn) return;

    let cancelled = false;
    let activeController: AbortController | null = null;

    const loadRadar = async () => {
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      setRainRadarStatus('loading');

      try {
        const res = await fetch(RAINVIEWER_MAPS_URL, {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`RainViewer HTTP ${res.status}`);
        const json: unknown = await res.json();
        const parsed = parseRainViewerResponse(json);
        if (cancelled) return;
        if (!parsed || parsed.frames.length === 0) {
          setRainRadarFrames([]);
          setRainRadarStatus('offline');
          return;
        }
        setRainRadarFrames(parsed.frames);
        setRainRadarIndex(parsed.frames.length - 1);
        setRainRadarStatus('live');
      } catch {
        if (cancelled || controller.signal.aborted) return;
        setRainRadarStatus('offline');
      }
    };

    void loadRadar();
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        void loadRadar();
      }
    }, RAIN_RADAR_REFRESH_MS);

    return () => {
      cancelled = true;
      activeController?.abort();
      window.clearInterval(timer);
    };
  }, [rainLayerOn, setRainRadarFrames, setRainRadarIndex, setRainRadarStatus]);

  // Advance RainViewer animation loop smoothly while playing and tab is visible.
  useEffect(() => {
    if (
      !rainLayerOn ||
      !rainRadarPlaying ||
      rainRadarFrames.length <= 1 ||
      prefersReducedMotion()
    ) {
      return;
    }

    let timer: number | null = null;

    const start = () => {
      if (!document.hidden && timer === null) {
        timer = window.setInterval(() => {
          if (document.hidden) return;
          setRainRadarIndex((prev) => (prev + 1) % rainRadarFrames.length);
        }, RAIN_RADAR_STEP_MS);
      }
    };

    const stop = () => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) stop();
      else start();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    start();
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stop();
    };
  }, [rainLayerOn, rainRadarPlaying, rainRadarFrames.length, setRainRadarIndex]);

  // Sync the active RainViewer raster tile layer underneath vector boundaries & station dots.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const frame =
      rainRadarFrames.length > 0
        ? rainRadarFrames[Math.min(Math.max(0, rainRadarIndex), rainRadarFrames.length - 1)]
        : null;
    syncRainRadarLayer(map, frame?.tileUrl ?? null, rainLayerOn, currentRadarUrlRef);
  }, [mapReady, rainLayerOn, rainRadarFrames, rainRadarIndex]);

  // Subtle pulsing glow on active thermal hotspots (live NASA FIRMS or explicitly toggled demo preview).
  useEffect(() => {
    const map = mapRef.current;
    const liveThermalCount =
      telemetry.thermal !== null && telemetry.thermal.status !== 'unavailable'
        ? telemetry.thermal.data.length
        : 0;
    const hasThermalPoints = liveThermalCount > 0 || thermalDemoMode;
    if (
      !map ||
      !mapReady ||
      !activeLayers.has('thermal') ||
      !hasThermalPoints ||
      prefersReducedMotion()
    ) {
      return;
    }

    let rafId = 0;
    let lastUpdateMs = 0;
    const startMs = performance.now();
    const periodMs = 1900;
    const frameIntervalMs = 60;

    const tick = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      if (now - lastUpdateMs >= frameIntervalMs && map.getLayer(LAYER_IDS.thermalGlow)) {
        lastUpdateMs = now;
        const phase = ((now - startMs) % periodMs) / periodMs;
        const wave = 0.5 + 0.5 * Math.sin(phase * Math.PI * 2);
        const scale = 1 + wave * 0.45;
        map.setPaintProperty(LAYER_IDS.thermalGlow, 'circle-radius', [
          'interpolate',
          ['linear'],
          ['get', 'frp'],
          0,
          14 * scale,
          10,
          20 * scale,
          40,
          30 * scale,
        ]);
        map.setPaintProperty(LAYER_IDS.thermalGlow, 'circle-opacity', 0.24 + wave * 0.3);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!document.hidden && rafId === 0) {
        lastUpdateMs = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    startLoop();
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [mapReady, telemetry.thermal, thermalDemoMode, activeLayers]);

  // Mount and update historical 1951/1871 illustrative zones synced with era scrubber and layer rail.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (syncHistoryOverlayLayers(map, datasets, historicalEra, activeLayers)) {
      ensureOverlayStackOrder(map);
    }
  }, [mapReady, datasets, historicalEra, activeLayers]);

  // Mount and update translucent 3D coastal storm-surge extrusion.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (syncSurgeWaterLayer(map, datasets, surgeMeters, terrainExaggeration)) {
      ensureOverlayStackOrder(map);
    }
  }, [mapReady, datasets, surgeMeters, terrainExaggeration]);

  // Mount and update clickable evacuation road network, blocked segments, and active gold route.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (syncRouteOverlayLayers(map, datasets, activeDrawer, blockedEdgeIds, activeRouteResult)) {
      ensureOverlayStackOrder(map);
    }
  }, [mapReady, datasets, activeDrawer, blockedEdgeIds, activeRouteResult]);

  // Mount and update 3D terrain measure path & labeled waypoints (A, B, C...).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const isMeasureMode = activeDrawer === 'measure';
    const data = buildMeasurePathGeoJson(isMeasureMode ? measurePoints : []);
    upsertGeoJsonSource(map, SRC_MEASURE_PATH, data);
    const vis = isMeasureMode && measurePoints.length > 0 ? 'visible' : 'none';

    let created = false;
    if (!map.getLayer(LAYER_IDS.measureLine)) {
      created = true;
      map.addLayer({
        id: LAYER_IDS.measureLine,
        type: 'line',
        source: SRC_MEASURE_PATH,
        filter: ['==', ['get', 'kind'], 'line'],
        layout: { visibility: vis, 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#f0d060',
          'line-width': 3.2,
          'line-dasharray': [2.5, 2],
        },
      });
    } else {
      map.setLayoutProperty(LAYER_IDS.measureLine, 'visibility', vis);
    }

    if (!map.getLayer(LAYER_IDS.measurePoints)) {
      created = true;
      map.addLayer({
        id: LAYER_IDS.measurePoints,
        type: 'circle',
        source: SRC_MEASURE_PATH,
        filter: ['==', ['get', 'kind'], 'point'],
        layout: { visibility: vis },
        paint: {
          'circle-radius': 6.5,
          'circle-color': '#00e5ff',
          'circle-stroke-color': '#04040a',
          'circle-stroke-width': 2,
        },
      });
    } else {
      map.setLayoutProperty(LAYER_IDS.measurePoints, 'visibility', vis);
    }

    if (!map.getLayer(LAYER_IDS.measureLabels)) {
      created = true;
      map.addLayer({
        id: LAYER_IDS.measureLabels,
        type: 'symbol',
        source: SRC_MEASURE_PATH,
        filter: ['==', ['get', 'kind'], 'point'],
        layout: {
          visibility: vis,
          'text-field': ['get', 'label'],
          'text-font': ['Open Sans Regular'],
          'text-size': 10.5,
          'text-offset': [0, -1.45],
          'text-anchor': 'bottom',
          'text-allow-overlap': true,
        },
        paint: {
          'text-color': '#f0d060',
          'text-halo-color': '#04040a',
          'text-halo-width': 1.6,
        },
      });
    } else {
      map.setLayoutProperty(LAYER_IDS.measureLabels, 'visibility', vis);
    }

    if (created) {
      ensureOverlayStackOrder(map);
    }
  }, [mapReady, activeDrawer, measurePoints]);

  // Subtle pulsing crimson glow on blocked road segments while in ROUTE simulator mode.
  useEffect(() => {
    const map = mapRef.current;
    if (
      !map ||
      !mapReady ||
      activeDrawer !== 'route' ||
      blockedEdgeIds.length === 0 ||
      prefersReducedMotion()
    ) {
      return;
    }

    let rafId = 0;
    let lastUpdateMs = 0;
    const startMs = performance.now();
    const periodMs = 1800;
    const frameIntervalMs = 60;

    const tick = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      if (
        now - lastUpdateMs >= frameIntervalMs &&
        map.getLayer(LAYER_IDS.routeNetworkBlockedGlow)
      ) {
        lastUpdateMs = now;
        const phase = ((now - startMs) % periodMs) / periodMs;
        const wave = 0.5 + 0.5 * Math.sin(phase * Math.PI * 2);
        map.setPaintProperty(
          LAYER_IDS.routeNetworkBlockedGlow,
          'line-opacity',
          0.22 + wave * 0.36,
        );
        map.setPaintProperty(
          LAYER_IDS.routeNetworkBlockedGlow,
          'line-width',
          8.5 + wave * 4.5,
        );
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!document.hidden && rafId === 0) {
        lastUpdateMs = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    startLoop();
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [mapReady, activeDrawer, blockedEdgeIds]);

  // Animate pulsing concentric seismic rings smoothly (~16fps) when quakes are live/active and tab is visible.
  useEffect(() => {
    const map = mapRef.current;
    const hasQuakes =
      telemetry.quakes !== null &&
      telemetry.quakes.status !== 'unavailable' &&
      telemetry.quakes.data.length > 0;
    if (
      !map ||
      !mapReady ||
      !activeLayers.has('quakes') ||
      !hasQuakes ||
      prefersReducedMotion()
    ) {
      return;
    }

    let rafId = 0;
    let lastUpdateMs = 0;
    const startMs = performance.now();
    const periodMs = 2400;
    const frameIntervalMs = 60;

    const tick = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      if (now - lastUpdateMs >= frameIntervalMs && map.getLayer(LAYER_IDS.quakesPulse)) {
        lastUpdateMs = now;
        const phase = ((now - startMs) % periodMs) / periodMs;
        const scale = 1 + phase * 1.15;
        const opacity = 0.55 * (1 - phase);
        map.setPaintProperty(LAYER_IDS.quakesPulse, 'circle-radius', [
          'interpolate',
          ['linear'],
          ['get', 'magnitude'],
          1,
          12 * scale,
          3,
          18 * scale,
          5,
          28 * scale,
          7,
          42 * scale,
        ]);
        map.setPaintProperty(LAYER_IDS.quakesPulse, 'circle-opacity', opacity * 0.45);
        map.setPaintProperty(LAYER_IDS.quakesPulse, 'circle-stroke-opacity', opacity);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!document.hidden && rafId === 0) {
        lastUpdateMs = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    startLoop();
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [mapReady, telemetry.quakes, activeLayers]);

  // Synchronize hazard, boundary, road, Hibok-Hibok ring, and POI layer visibility + opacity.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const showLocalNonVolcanic = !liveNoahEnabled || liveNoahStatus !== 'live';
    for (const style of HAZARD_STYLES) {
      const visible =
        activeLayers.has(style.category) &&
        (style.category === 'volcanic' || showLocalNonVolcanic);
      const fillId = hazardFillLayerId(style.category);
      const lineId = hazardLineLayerId(style.category);
      setLayerVisibility(map, fillId, visible);
      setLayerVisibility(map, lineId, visible);
      if (map.getLayer(fillId)) {
        map.setPaintProperty(fillId, 'fill-opacity', [
          'interpolate',
          ['linear'],
          ['get', 'severity_level'],
          1,
          0.22 * hazardOpacity,
          4,
          0.54 * hazardOpacity,
        ]);
      }
      if (map.getLayer(lineId)) {
        map.setPaintProperty(lineId, 'line-opacity', Math.min(1, hazardOpacity * 0.92));
      }
    }

    const boundariesVisible = activeLayers.has('boundaries');
    setLayerVisibility(map, LAYER_IDS.boundariesBrgy, boundariesVisible);
    setLayerVisibility(map, LAYER_IDS.boundariesMuni, boundariesVisible);

    setLayerVisibility(map, LAYER_IDS.lguLabels, activeLayers.has('lgu_labels'));
    setLayerVisibility(map, LAYER_IDS.barangayLabels, activeLayers.has('barangay_labels'));

    const hibokVisible = activeLayers.has('hibok_zone');
    setLayerVisibility(map, LAYER_IDS.hibokFill, hibokVisible);
    setLayerVisibility(map, LAYER_IDS.hibokLine, hibokVisible);
    setLayerVisibility(map, LAYER_IDS.hibokLabel, hibokVisible);

    const roadsVisible = activeLayers.has('roads');
    setLayerVisibility(map, LAYER_IDS.roadsCasing, roadsVisible);
    setLayerVisibility(map, LAYER_IDS.roadsLine, roadsVisible);

    setLayerVisibility(map, LAYER_IDS.buildings3d, activeLayers.has('buildings_3d'));
    setLayerVisibility(map, TERRAIN_HILLSHADE_LAYER_ID, activeLayers.has('terrain_3d'));
    setLayerVisibility(map, LAYER_IDS.volcanicPeaks, activeLayers.has('terrain_3d'));
    setLayerVisibility(
      map,
      LAYER_IDS.offshoreIslets,
      activeLayers.has('lgu_labels') || activeLayers.has('barangay_labels'),
    );
    const streetLabelsVisible = activeLayers.has('street_labels');
    setLayerVisibility(map, LAYER_IDS.streetLabels, streetLabelsVisible);
    setLayerVisibility(map, LAYER_IDS.majorPlaceLabels, streetLabelsVisible);
    setLayerVisibility(map, LAYER_IDS.localPlaceLabels, streetLabelsVisible);

    const facilitiesVisible = activeLayers.has('facilities');
    setLayerVisibility(map, LAYER_IDS.poisFacilitiesCircle, facilitiesVisible);
    setLayerVisibility(map, LAYER_IDS.poisFacilitiesLabel, facilitiesVisible);

    const lifelinesVisible = activeLayers.has('lifelines');
    setLayerVisibility(map, LAYER_IDS.poisLifelinesCircle, lifelinesVisible);
    setLayerVisibility(map, LAYER_IDS.poisLifelinesLabel, lifelinesVisible);
  }, [mapReady, datasets, activeLayers, hazardOpacity, liveNoahEnabled, liveNoahStatus]);

  // Keep selected barangay/municipality gold boundary highlight synchronized.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const filter = ['==', ['get', 'id'], selectedBoundaryId ?? ''] as maplibregl.FilterSpecification;
    for (const id of [
      LAYER_IDS.boundarySelectedFill,
      LAYER_IDS.boundarySelectedGlow,
      LAYER_IDS.boundarySelectedLine,
    ]) {
      if (map.getLayer(id)) {
        map.setFilter(id, filter);
      }
    }
  }, [mapReady, datasets, selectedBoundaryId]);

  // Swap to local PMTiles terrain if manifest provides one.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !datasets) return;
    const resolved = resolveTerrainTileUrl(datasets.manifest);
    if (resolved === terrainUrlRef.current) return;

    try {
      const source = map.getSource(TERRAIN_SOURCE_ID) as
        | (maplibregl.RasterDEMTileSource & { setTiles?: (tiles: string[]) => void })
        | undefined;
      if (source && typeof source.setTiles === 'function') {
        source.setTiles([resolved]);
        terrainUrlRef.current = resolved;
      } else if (!source) {
        const spec: RasterDEMSourceSpecification = {
          type: 'raster-dem',
          tiles: [resolved],
          encoding: 'terrarium',
          tileSize: 512,
          maxzoom: 12,
        };
        map.addSource(TERRAIN_SOURCE_ID, spec);
        terrainUrlRef.current = resolved;
      }
    } catch {
      // Keep default terrain configuration if runtime source swap is unavailable.
    }
  }, [mapReady, datasets]);

  // Instant basemap switching without wiping overlay layers.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const syncMode = () => {
      applyBasemapMode(map, basemap);
      if (map.getLayer(LAYER_IDS.buildings3d)) {
        const paint = getBuildingsExtrusionPaint(basemap);
        map.setPaintProperty(LAYER_IDS.buildings3d, 'fill-extrusion-color', paint.color);
        map.setPaintProperty(LAYER_IDS.buildings3d, 'fill-extrusion-opacity', paint.opacity);
      }
      const labelPaint = getBoundaryLabelPaint(basemap);
      if (map.getLayer(LAYER_IDS.lguLabels)) {
        map.setPaintProperty(LAYER_IDS.lguLabels, 'text-color', labelPaint.lguTextColor);
        map.setPaintProperty(LAYER_IDS.lguLabels, 'text-halo-color', labelPaint.lguHaloColor);
      }
      if (map.getLayer(LAYER_IDS.barangayLabels)) {
        map.setPaintProperty(LAYER_IDS.barangayLabels, 'text-color', labelPaint.barangayTextColor);
        map.setPaintProperty(LAYER_IDS.barangayLabels, 'text-halo-color', labelPaint.barangayHaloColor);
      }
      if (map.getLayer(LAYER_IDS.volcanicPeaks)) {
        const peakPaint = getVolcanicPeakLabelPaint(basemap);
        map.setPaintProperty(LAYER_IDS.volcanicPeaks, 'text-color', peakPaint.textColor);
        map.setPaintProperty(LAYER_IDS.volcanicPeaks, 'text-halo-color', peakPaint.haloColor);
      }
      if (map.getLayer(LAYER_IDS.offshoreIslets)) {
        const isletPaint = getOffshoreIsletLabelPaint(basemap);
        map.setPaintProperty(LAYER_IDS.offshoreIslets, 'text-color', isletPaint.textColor);
        map.setPaintProperty(LAYER_IDS.offshoreIslets, 'text-halo-color', isletPaint.haloColor);
      }
      const placePaint = getStreetAndPlaceLabelPaint(basemap);
      if (map.getLayer(LAYER_IDS.streetLabels)) {
        map.setPaintProperty(LAYER_IDS.streetLabels, 'text-color', placePaint.streetTextColor);
        map.setPaintProperty(LAYER_IDS.streetLabels, 'text-halo-color', placePaint.streetHaloColor);
      }
      if (map.getLayer(LAYER_IDS.majorPlaceLabels)) {
        map.setPaintProperty(LAYER_IDS.majorPlaceLabels, 'text-color', placePaint.majorPlaceTextColor);
        map.setPaintProperty(LAYER_IDS.majorPlaceLabels, 'text-halo-color', placePaint.majorPlaceHaloColor);
      }
      if (map.getLayer(LAYER_IDS.localPlaceLabels)) {
        map.setPaintProperty(LAYER_IDS.localPlaceLabels, 'text-color', placePaint.localPlaceTextColor);
        map.setPaintProperty(LAYER_IDS.localPlaceLabels, 'text-halo-color', placePaint.localPlaceHaloColor);
      }
    };
    if (map.isStyleLoaded() || map.getLayer(BASEMAP_BACKGROUND_ID)) {
      syncMode();
      return;
    }
    map.once('styledata', syncMode);
    return () => {
      map.off('styledata', syncMode);
    };
  }, [basemap]);

  // Keep 3D terrain toggle and vertical exaggeration synchronized.
  const terrainActive = activeLayers.has('terrain_3d') && viewMode === '3d';
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const applyTerrain = () => {
      try {
        if (terrainActive && map.getSource(TERRAIN_SOURCE_ID)) {
          map.setTerrain({ source: TERRAIN_SOURCE_ID, exaggeration: terrainExaggeration });
        } else {
          map.setTerrain(null);
        }
      } catch {
        // Ignore if style is still settling during initial load.
      }
    };
    if (map.isStyleLoaded() || map.getSource(TERRAIN_SOURCE_ID)) {
      applyTerrain();
      return;
    }
    map.once('styledata', applyTerrain);
    return () => {
      map.off('styledata', applyTerrain);
    };
  }, [terrainActive, terrainExaggeration]);

  // Ease camera pitch and bearing when toggling between 3D and 2D modes.
  const prevViewModeRef = useRef<typeof viewMode>(viewMode);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || prevViewModeRef.current === viewMode) return;
    prevViewModeRef.current = viewMode;
    map.easeTo({
      pitch: viewMode === '3d' ? ISLAND_HOME_PITCH_3D : 0,
      bearing: viewMode === '3d' ? ISLAND_HOME_BEARING_3D : 0,
      duration: prefersReducedMotion() ? 0 : 650,
    });
  }, [viewMode]);

  // Smooth 360° island orbit (~6 deg/sec via rAF, pauses when hidden, respects reduced motion).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !orbitActive) return;

    if (prefersReducedMotion()) {
      setOrbitActive(false);
      return;
    }

    let rafId = 0;
    let lastMs = 0;

    const step = (now: number) => {
      if (document.hidden || !orbitActiveRef.current) {
        rafId = 0;
        lastMs = 0;
        return;
      }
      if (lastMs === 0) {
        lastMs = now;
      } else {
        const dtSec = Math.min(Math.max(0, (now - lastMs) / 1000), 0.1);
        lastMs = now;
        if (dtSec > 0) {
          map.setBearing((map.getBearing() + ORBIT_DEG_PER_SEC * dtSec) % 360);
        }
      }
      rafId = window.requestAnimationFrame(step);
    };

    const startLoop = () => {
      if (!document.hidden && orbitActiveRef.current && rafId === 0) {
        lastMs = 0;
        rafId = window.requestAnimationFrame(step);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        lastMs = 0;
      } else {
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    startLoop();
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [mapReady, orbitActive, setOrbitActive]);

  // Keep glowing Imperial Gold targeting reticle synced on the selected pin.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!selectedPin) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) {
      markerRef.current = new Marker({ element: createPinMarkerElement(), anchor: 'center' })
        .setLngLat([selectedPin.lng, selectedPin.lat])
        .addTo(map);
    } else {
      markerRef.current.setLngLat([selectedPin.lng, selectedPin.lat]);
    }
  }, [selectedPin]);

  // Keep Imperial Gold home/bookmark pins synced for all saved household locations.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const currentMarkers = savedPlaceMarkersRef.current;
    for (const marker of currentMarkers.values()) {
      marker.remove();
    }
    currentMarkers.clear();

    const handleSelectSavedPlace = (place: SavedPlace) => {
      const elevationM =
        mapControllerRef.current?.queryElevation(place.lat, place.lng) ?? null;
      const slopeDeg =
        mapControllerRef.current?.querySlope(place.lat, place.lng) ?? null;
      setSelectedBoundaryId(null);
      setSelectedPin({ lat: place.lat, lng: place.lng, elevationM, slopeDeg });
      mapControllerRef.current?.flyTo({
        lat: place.lat,
        lng: place.lng,
        zoom: Math.max(map.getZoom(), 13.8),
      });
      setActiveDrawer('pin');
    };

    for (const place of savedPlaces) {
      const marker = new Marker({
        element: createSavedPlaceMarkerElement(place, handleSelectSavedPlace),
        anchor: 'bottom',
      })
        .setLngLat([place.lng, place.lat])
        .addTo(map);
      currentMarkers.set(place.id, marker);
    }

    return () => {
      for (const marker of currentMarkers.values()) {
        marker.remove();
      }
      currentMarkers.clear();
    };
  }, [mapReady, savedPlaces, mapControllerRef, setSelectedBoundaryId, setSelectedPin, setActiveDrawer]);

  return (
    <div className="fixed inset-0 bg-[#04040a]">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Camiguin Island 3D Situational Awareness Map"
      />
      {mapReady && activeLayers.has('weather_wind') && <WindStreamOverlay />}
      {hoverTooltip && (() => {
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
        const left = Math.min(
          Math.max(12, hoverTooltip.x + 14),
          Math.max(12, vw - TOOLTIP_MAX_WIDTH - 12),
        );
        const top = Math.min(
          Math.max(58, hoverTooltip.y - TOOLTIP_EST_HEIGHT - 10),
          Math.max(58, vh - TOOLTIP_EST_HEIGHT - 68),
        );
        return (
          <div
            role="tooltip"
            style={{ left, top, maxWidth: TOOLTIP_MAX_WIDTH }}
            className="lantaw-glass pointer-events-none fixed z-40 rounded-lg border border-[rgba(212,175,55,0.42)] px-2.5 py-1.5 shadow-xl"
          >
            <div className="flex items-center gap-1.5">
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  hoverTooltip.tone === 'quake' ? 'bg-[#ff9500]' : 'bg-[#00e5ff]'
                }`}
                aria-hidden="true"
              />
              <span className="font-mono-hud truncate text-[10px] font-semibold tracking-[0.06em] text-[#f0d060]">
                {hoverTooltip.title}
              </span>
            </div>
            <div className="font-mono-hud mt-0.5 truncate text-[8.5px] tracking-[0.06em] text-[#e8e6e0]/85">
              {hoverTooltip.subtitle}
            </div>
          </div>
        );
      })()}
      <div className="lantaw-vignette pointer-events-none fixed inset-0 z-[5]" />
      {mapError && (
        <div className="lantaw-glass-elevated font-mono-hud fixed left-1/2 top-1/2 z-50 max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg p-5 text-center">
          <div className="text-xs font-semibold tracking-[0.2em] text-[#ff9500]">
            RENDERER UNAVAILABLE
          </div>
          <p className="mt-2 font-sans text-xs leading-relaxed text-[#e8e6e0]">
            {mapError}
          </p>
        </div>
      )}
    </div>
  );
}
