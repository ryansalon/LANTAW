import { CAMIGUIN_CENTER, findBarangayAtPoint } from '@lantaw/core';
import maplibregl, {
  AttributionControl,
  Map as MapLibreMap,
  Marker,
  ScaleControl,
  type RasterDEMSourceSpecification,
} from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import {
  applyBasemapMode,
  BASEMAP_BACKGROUND_ID,
  buildTwinBaseStyle,
  DEFAULT_TERRAIN_PMTILES_URL,
  ensurePmtilesProtocol,
  resolveTerrainTileUrl,
  TERRAIN_SOURCE_ID,
} from '../lib/mapStyles';
import { useTwinStore, type MapController } from '../state/useTwinStore';

const ISLAND_HOME_ZOOM = 11.4;
const ISLAND_HOME_PITCH_3D = 52;
const ISLAND_HOME_BEARING_3D = -18;
const INTRO_START_ZOOM = 8.5;
const INTRO_START_PITCH = 25;
const REGION_MAX_BOUNDS: [[number, number], [number, number]] = [
  [123.7, 8.3],
  [125.7, 10.1],
];

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function createPinMarkerElement(): HTMLElement {
  const el = document.createElement('div');
  el.style.width = '24px';
  el.style.height = '24px';
  el.style.position = 'relative';
  el.style.pointerEvents = 'none';
  el.innerHTML = `
    <span style="
      position:absolute; inset:0; border-radius:999px;
      border:1.5px solid #d4af37;
      background:rgba(212,175,55,0.14);
      box-shadow:0 0 14px rgba(212,175,55,0.45);
    "></span>
    <span style="
      position:absolute; left:50%; top:50%;
      width:6px; height:6px; transform:translate(-50%,-50%);
      border-radius:999px; background:#00e5ff;
      box-shadow:0 0 8px rgba(0,229,255,0.9);
    "></span>
  `;
  return el;
}

export function MapViewport() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);

  const {
    datasets,
    basemap,
    viewMode,
    activeLayers,
    terrainExaggeration,
    selectedPin,
    setSelectedPin,
    setActiveDrawer,
    setCursorInfo,
    registerMapController,
  } = useTwinStore();

  const boundariesRef = useRef(datasets?.boundaries ?? null);
  const viewModeRef = useRef(viewMode);
  const basemapRef = useRef(basemap);
  const terrainEnabledRef = useRef(activeLayers.has('terrain_3d'));
  const exaggerationRef = useRef(terrainExaggeration);
  const initialPinRef = useRef(selectedPin);
  const terrainUrlRef = useRef(DEFAULT_TERRAIN_PMTILES_URL);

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
    terrainEnabledRef.current = activeLayers.has('terrain_3d');
  }, [activeLayers]);

  useEffect(() => {
    exaggerationRef.current = terrainExaggeration;
  }, [terrainExaggeration]);

  // Initialize MapLibre once on mount.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    ensurePmtilesProtocol();

    let map: MapLibreMap;
    try {
      map = new maplibregl.Map({
        container,
        style: buildTwinBaseStyle(basemapRef.current, {
          terrainUrl: terrainUrlRef.current,
          terrainEnabled: terrainEnabledRef.current && viewModeRef.current === '3d',
          terrainExaggeration: exaggerationRef.current,
        }),
        center: [CAMIGUIN_CENTER.lng, CAMIGUIN_CENTER.lat],
        zoom: INTRO_START_ZOOM,
        pitch: INTRO_START_PITCH,
        bearing: 0,
        minZoom: 7.5,
        maxZoom: 18,
        maxPitch: 75,
        maxBounds: REGION_MAX_BOUNDS,
        canvasContextAttributes: { antialias: true },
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

    map.addControl(new ScaleControl({ maxWidth: 108, unit: 'metric' }), 'bottom-left');
    map.addControl(new AttributionControl({ compact: true }), 'bottom-right');

    const queryElevationSafe = (lat: number, lng: number): number | null => {
      try {
        const value = map.queryTerrainElevation({ lng, lat });
        return typeof value === 'number' && Number.isFinite(value)
          ? Math.round(value)
          : null;
      } catch {
        return null;
      }
    };

    const flyToHome = () => {
      const reduced = prefersReducedMotion();
      const targetView = viewModeRef.current;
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
        map.flyTo({
          center: [lng, lat],
          zoom: zoom ?? Math.max(map.getZoom(), 13.2),
          pitch: pitch ?? (viewModeRef.current === '3d' ? 52 : 0),
          bearing: bearing ?? map.getBearing(),
          duration: reduced ? 0 : (duration ?? 1100),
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
    };

    registerMapController(controller);

    // Swallow remote tile / DEM fetch failures gracefully so vector overlays remain usable offline.
    map.on('error', () => {
      // Intentionally quiet to avoid spamming console when offline or DEM tiles are unreachable.
    });

    map.on('load', () => {
      const reduced = prefersReducedMotion();
      const targetPin = initialPinRef.current;
      const is3d = viewModeRef.current === '3d';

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
    let pendingPoint: { lat: number; lng: number } | null = null;

    const flushCursor = () => {
      rafId = null;
      if (!pendingPoint) return;
      const { lat, lng } = pendingPoint;
      pendingPoint = null;

      const boundaries = boundariesRef.current;
      const match = boundaries ? findBarangayAtPoint({ lat, lng }, boundaries) : null;
      const elevationM = queryElevationSafe(lat, lng);

      setCursorInfo({
        lat,
        lng,
        barangay: match?.barangay ?? null,
        municipality: match?.municipality ?? null,
        elevationM,
        zoom: map.getZoom(),
      });
    };

    map.on('mousemove', (event) => {
      pendingPoint = { lat: event.lngLat.lat, lng: event.lngLat.lng };
      if (rafId === null) {
        rafId = window.requestAnimationFrame(flushCursor);
      }
    });

    map.on('zoomend', () => {
      const center = map.getCenter();
      const boundaries = boundariesRef.current;
      const match = boundaries
        ? findBarangayAtPoint({ lat: center.lat, lng: center.lng }, boundaries)
        : null;
      setCursorInfo({
        lat: pendingPoint?.lat ?? center.lat,
        lng: pendingPoint?.lng ?? center.lng,
        barangay: match?.barangay ?? null,
        municipality: match?.municipality ?? null,
        elevationM: queryElevationSafe(center.lat, center.lng),
        zoom: map.getZoom(),
      });
    });

    map.on('click', (event) => {
      const lat = event.lngLat.lat;
      const lng = event.lngLat.lng;
      const elevationM = queryElevationSafe(lat, lng);
      setSelectedPin({ lat, lng, elevationM });
      setActiveDrawer('pin');
    });

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      markerRef.current?.remove();
      markerRef.current = null;
      registerMapController(null);
      map.remove();
      mapRef.current = null;
    };
  }, [registerMapController, setActiveDrawer, setCursorInfo, setSelectedPin]);

  // Swap to local PMTiles terrain if manifest provides one.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !datasets) return;
    const resolved = resolveTerrainTileUrl(datasets.manifest, '/data');
    if (resolved === terrainUrlRef.current) return;
    terrainUrlRef.current = resolved;

    try {
      const source = map.getSource(TERRAIN_SOURCE_ID) as
        | (maplibregl.RasterDEMTileSource & { setTiles?: (tiles: string[]) => void })
        | undefined;
      if (source && typeof source.setTiles === 'function') {
        source.setTiles([resolved]);
      } else if (!source) {
        const spec: RasterDEMSourceSpecification = {
          type: 'raster-dem',
          tiles: [resolved],
          encoding: 'terrarium',
          tileSize: 512,
          maxzoom: 12,
        };
        map.addSource(TERRAIN_SOURCE_ID, spec);
      }
    } catch {
      // Keep default terrain configuration if runtime source swap is unavailable.
    }
  }, [datasets]);

  // Instant basemap switching without wiping overlay layers.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (map.isStyleLoaded() || map.getLayer(BASEMAP_BACKGROUND_ID)) {
      applyBasemapMode(map, basemap);
      return;
    }
    const onStyleData = () => applyBasemapMode(map, basemap);
    map.once('styledata', onStyleData);
    return () => {
      map.off('styledata', onStyleData);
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

  // Keep selected pin crosshair marker synced on the map.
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

  return (
    <div className="fixed inset-0 bg-[#04040a]">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Camiguin Island 3D Situational Awareness Map"
      />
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
