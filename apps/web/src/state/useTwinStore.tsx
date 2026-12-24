import {
  buildRoadGraph,
  CAMIGUIN_CENTER,
  type CycloneItem,
  type EvacuationRouteResult,
  type HazardFeature,
  type MarineSeaStateData,
  type QuakeItem,
  type RoadGraph,
  type SupportedLanguage,
  type TelemetryEnvelope,
  type ThermalHotspot,
  type VolcanoStatus,
  type WeatherGridData,
} from '@lantaw/core';
import type { Map as MapLibreMap } from 'maplibre-gl';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import {
  shouldSkipIntroOnLoad,
  type IntroPhase,
} from '../lib/introSequence';
import {
  loadCamiguinDatasets,
  type LoadedCamiguinDatasets,
} from '../lib/dataLoader';
import {
  loadSavedPlaces,
  removeSavedPlace,
  savePlace,
  type SavedPlace,
  type SavePlaceInput,
} from '../lib/savedPlaces';
import {
  clampSurgeMeters,
  computeActiveEvacuationRoute,
  computeAlternativeEvacuationRoutes,
  toggleEdgeIdInList,
} from '../lib/simulators';
import type { MeasurePoint } from '../lib/measureTerrain';
import {
  DEFAULT_ACTIVE_LAYERS,
  parseUrlState,
  serializeUrlState,
  type BasemapMode,
  type DrawerId,
  type LayerId,
  type ViewMode,
} from '../lib/urlState';
import type { RainViewerFrame } from '../lib/weatherVisuals';

export interface SelectedPin {
  lat: number;
  lng: number;
  elevationM: number | null;
  slopeDeg: number | null;
}

export interface CursorInfo {
  lat: number;
  lng: number;
  barangay: string | null;
  municipality: string | null;
  elevationM: number | null;
  zoom: number;
}

export interface FlyToOptions {
  lat: number;
  lng: number;
  zoom?: number;
  pitch?: number;
  bearing?: number;
  duration?: number;
}

export type LiveNoahStatus = 'loading' | 'live' | 'fallback';
export type RainRadarStatus = 'idle' | 'loading' | 'live' | 'offline';

export interface MapController {
  flyTo: (opts: FlyToOptions) => void;
  flyToRegional: (lat: number, lng: number, zoom?: number) => void;
  resetIslandView: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  panBy: (dx: number, dy: number) => void;
  queryElevation: (lat: number, lng: number) => number | null;
  querySlope: (lat: number, lng: number) => number | null;
  queryNoahHazardsAtPoint: (lat: number, lng: number) => HazardFeature[];
}

export interface TelemetryState {
  quakes: TelemetryEnvelope<QuakeItem[]> | null;
  weather: TelemetryEnvelope<WeatherGridData> | null;
  thermal: TelemetryEnvelope<ThermalHotspot[]> | null;
  volcano: TelemetryEnvelope<VolcanoStatus> | null;
  marine: TelemetryEnvelope<MarineSeaStateData> | null;
  cyclones: TelemetryEnvelope<CycloneItem[]> | null;
}

export type TelemetryUpdater =
  | Partial<TelemetryState>
  | ((prev: TelemetryState) => TelemetryState);

export interface TwinStoreValue {
  datasets: LoadedCamiguinDatasets | null;
  datasetsLoading: boolean;
  datasetsError: string | null;
  activeLayers: Set<LayerId>;
  toggleLayer: (id: LayerId) => void;
  setLayerGroup: (ids: readonly LayerId[], enabled: boolean) => void;
  applyLayerPreset: (ids: readonly LayerId[]) => void;
  hazardOpacity: number;
  setHazardOpacity: (opacity: number) => void;
  liveNoahEnabled: boolean;
  setLiveNoahEnabled: (enabled: boolean) => void;
  liveNoahStatus: LiveNoahStatus;
  setLiveNoahStatus: (status: LiveNoahStatus) => void;
  noahDataVersion: number;
  bumpNoahDataVersion: () => void;
  basemap: BasemapMode;
  setBasemap: (mode: BasemapMode) => void;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  lang: SupportedLanguage;
  setLang: (lang: SupportedLanguage) => void;
  terrainExaggeration: number;
  setTerrainExaggeration: (value: number) => void;
  activeDrawer: DrawerId | null;
  setActiveDrawer: (drawer: DrawerId | null) => void;
  toggleDrawer: (drawer: DrawerId) => void;
  selectedPin: SelectedPin | null;
  setSelectedPin: (pin: SelectedPin | null) => void;
  selectedBoundaryId: string | null;
  setSelectedBoundaryId: (id: string | null) => void;
  blockedEdgeIds: string[];
  toggleBlockedEdge: (edgeId: string) => void;
  clearBlockedEdges: () => void;
  preferHazardFree: boolean;
  setPreferHazardFree: (value: boolean) => void;
  roadGraph: RoadGraph | null;
  routeDestinationId: string | null;
  setRouteDestinationId: (id: string | null) => void;
  activeRouteResult: EvacuationRouteResult | null;
  alternativeRoutes: EvacuationRouteResult[];
  measurePoints: MeasurePoint[];
  addMeasurePoint: (pt: MeasurePoint) => void;
  undoMeasurePoint: () => void;
  clearMeasurePoints: () => void;
  setMeasurePoints: (pts: MeasurePoint[]) => void;
  surgeMeters: number;
  setSurgeMeters: (meters: number) => void;
  historicalEra: 'present' | '2001' | '1951' | '1871';
  setHistoricalEra: (era: 'present' | '2001' | '1951' | '1871') => void;
  setCursorInfo: (info: CursorInfo) => void;
  mapInstanceRef: MutableRefObject<MapLibreMap | null>;
  mapControllerRef: MutableRefObject<MapController | null>;
  registerMapController: (controller: MapController | null) => void;
  thermalDemoMode: boolean;
  setThermalDemoMode: (enabled: boolean) => void;
  rainRadarPlaying: boolean;
  setRainRadarPlaying: (playing: boolean) => void;
  rainRadarFrames: RainViewerFrame[];
  setRainRadarFrames: (frames: RainViewerFrame[]) => void;
  rainRadarIndex: number;
  setRainRadarIndex: (index: number | ((prev: number) => number)) => void;
  rainRadarStatus: RainRadarStatus;
  setRainRadarStatus: (status: RainRadarStatus) => void;
  telemetry: TelemetryState;
  setTelemetry: (update: TelemetryUpdater) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  hudHidden: boolean;
  setHudHidden: (hidden: boolean) => void;
  introPhase: IntroPhase;
  setIntroPhase: (phase: IntroPhase) => void;
  introSkipToken: number;
  requestSkipIntro: () => void;
  orbitActive: boolean;
  setOrbitActive: (active: boolean) => void;
  savedPlaces: SavedPlace[];
  addSavedPlace: (place: SavePlaceInput) => SavedPlace[];
  deleteSavedPlace: (id: string) => void;
}

const TwinStoreContext = createContext<TwinStoreValue | null>(null);

function readInitialUrlState() {
  if (typeof window === 'undefined') {
    return parseUrlState('');
  }
  return parseUrlState(window.location.search);
}

const INITIAL_TELEMETRY: TelemetryState = {
  quakes: null,
  weather: null,
  thermal: null,
  volcano: null,
  marine: null,
  cyclones: null,
};

const INITIAL_CURSOR: CursorInfo = {
  lat: CAMIGUIN_CENTER.lat,
  lng: CAMIGUIN_CENTER.lng,
  barangay: null,
  municipality: null,
  elevationM: null,
  zoom: 11.4,
};

// Isolated high-frequency cursor telemetry store so mousemove events only
// re-render the slim cursor readout strip instead of the entire React app tree.
let currentCursorInfo: CursorInfo = INITIAL_CURSOR;
const cursorListeners = new Set<() => void>();

function subscribeCursorInfo(listener: () => void): () => void {
  cursorListeners.add(listener);
  return () => {
    cursorListeners.delete(listener);
  };
}

function getCursorInfoSnapshot(): CursorInfo {
  return currentCursorInfo;
}

export function publishCursorInfo(next: CursorInfo): void {
  if (
    Math.abs(currentCursorInfo.lat - next.lat) < 0.00005 &&
    Math.abs(currentCursorInfo.lng - next.lng) < 0.00005 &&
    currentCursorInfo.barangay === next.barangay &&
    currentCursorInfo.municipality === next.municipality &&
    currentCursorInfo.elevationM === next.elevationM &&
    Math.abs(currentCursorInfo.zoom - next.zoom) < 0.05
  ) {
    return;
  }
  currentCursorInfo = next;
  for (const listener of cursorListeners) {
    listener();
  }
}

export function useCursorInfo(): CursorInfo {
  return useSyncExternalStore(
    subscribeCursorInfo,
    getCursorInfoSnapshot,
    getCursorInfoSnapshot,
  );
}

export function TwinProvider({ children }: { children: ReactNode }) {
  const initialUrl = useMemo(() => readInitialUrlState(), []);

  const [datasets, setDatasets] = useState<LoadedCamiguinDatasets | null>(null);
  const [datasetsLoading, setDatasetsLoading] = useState<boolean>(true);
  const [datasetsError, setDatasetsError] = useState<string | null>(null);

  const [activeLayers, setActiveLayers] = useState<Set<LayerId>>(
    () => new Set<LayerId>(initialUrl.layers ?? DEFAULT_ACTIVE_LAYERS),
  );
  const [hazardOpacity, setHazardOpacityState] = useState<number>(0.62);
  const [liveNoahEnabled, setLiveNoahEnabledState] = useState<boolean>(true);
  const [liveNoahStatus, setLiveNoahStatus] = useState<LiveNoahStatus>(() =>
    typeof navigator !== 'undefined' && navigator.onLine === false ? 'fallback' : 'loading',
  );
  const [noahDataVersion, setNoahDataVersion] = useState<number>(0);
  const [basemap, setBasemap] = useState<BasemapMode>(initialUrl.basemap);
  const [viewMode, setViewMode] = useState<ViewMode>(initialUrl.viewMode);
  const [lang, setLang] = useState<SupportedLanguage>(initialUrl.lang ?? 'en');
  const [terrainExaggeration, setTerrainExaggerationState] = useState<number>(1.3);

  const [activeDrawer, setActiveDrawer] = useState<DrawerId | null>(
    initialUrl.pin || initialUrl.boundaryId ? 'pin' : null,
  );
  const [selectedPin, setSelectedPin] = useState<SelectedPin | null>(
    initialUrl.pin
      ? { lat: initialUrl.pin.lat, lng: initialUrl.pin.lng, elevationM: null, slopeDeg: null }
      : null,
  );
  const [selectedBoundaryId, setSelectedBoundaryId] = useState<string | null>(
    initialUrl.pin ? null : (initialUrl.boundaryId ?? null),
  );

  const [blockedEdgeIds, setBlockedEdgeIds] = useState<string[]>([]);
  const [preferHazardFree, setPreferHazardFree] = useState<boolean>(false);
  const [routeDestinationId, setRouteDestinationId] = useState<string | null>(null);
  const [measurePoints, setMeasurePointsState] = useState<MeasurePoint[]>([]);
  const [surgeMeters, setSurgeMetersState] = useState<number>(0);
  const [historicalEra, setHistoricalEra] = useState<'present' | '2001' | '1951' | '1871'>('present');

  const [thermalDemoMode, setThermalDemoMode] = useState<boolean>(false);
  const [rainRadarPlaying, setRainRadarPlaying] = useState<boolean>(true);
  const [rainRadarFrames, setRainRadarFrames] = useState<RainViewerFrame[]>([]);
  const [rainRadarIndex, setRainRadarIndex] = useState<number>(0);
  const [rainRadarStatus, setRainRadarStatus] = useState<RainRadarStatus>('idle');
  const [telemetry, setTelemetryState] = useState<TelemetryState>(INITIAL_TELEMETRY);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [hudHidden, setHudHidden] = useState<boolean>(false);
  const [introPhase, setIntroPhase] = useState<IntroPhase>(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    return shouldSkipIntroOnLoad({
      reducedMotion,
      hasInitialPin: initialUrl.pin !== null,
      hasInitialBoundary: Boolean(initialUrl.boundaryId),
    })
      ? 'complete'
      : 'booting';
  });
  const [introSkipToken, setIntroSkipToken] = useState<number>(0);
  const [orbitActive, setOrbitActive] = useState<boolean>(false);
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>(() => loadSavedPlaces());

  const mapInstanceRef = useRef<MapLibreMap | null>(null);
  const mapControllerRef = useRef<MapController | null>(null);

  const requestSkipIntro = useCallback(() => {
    setIntroSkipToken((prev) => prev + 1);
    setIntroPhase('complete');
  }, []);

  const registerMapController = useCallback((controller: MapController | null) => {
    mapControllerRef.current = controller;
  }, []);

  // Load bundled Camiguin datasets on mount.
  useEffect(() => {
    let cancelled = false;
    setDatasetsLoading(true);
    setDatasetsError(null);

    loadCamiguinDatasets()
      .then((loaded) => {
        if (cancelled) return;
        setDatasets(loaded);
        setDatasetsLoading(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const message =
          error instanceof Error ? error.message : 'Unable to load Camiguin datasets';
        setDatasetsError(message);
        setDatasetsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Keep URL query string synchronized without polluting browser history.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const query = serializeUrlState({
      pin: selectedPin ? { lat: selectedPin.lat, lng: selectedPin.lng } : null,
      boundaryId: selectedPin ? null : selectedBoundaryId,
      layers: [...activeLayers],
      basemap,
      viewMode,
      lang,
    });
    const nextUrl = `${window.location.pathname}${query}${window.location.hash}`;
    window.history.replaceState(null, '', nextUrl);
  }, [selectedPin, selectedBoundaryId, activeLayers, basemap, viewMode, lang]);

  const toggleLayer = useCallback((id: LayerId) => {
    setActiveLayers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const setLayerGroup = useCallback((ids: readonly LayerId[], enabled: boolean) => {
    setActiveLayers((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (enabled) {
          next.add(id);
        } else {
          next.delete(id);
        }
      }
      return next;
    });
  }, []);

  const applyLayerPreset = useCallback((ids: readonly LayerId[]) => {
    setActiveLayers(new Set(ids));
  }, []);

  const setHazardOpacity = useCallback((opacity: number) => {
    const clamped = Math.min(1, Math.max(0, opacity));
    setHazardOpacityState(clamped);
  }, []);

  const setLiveNoahEnabled = useCallback((enabled: boolean) => {
    setLiveNoahEnabledState(enabled);
    if (!enabled) {
      setLiveNoahStatus('fallback');
      return;
    }
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    setLiveNoahStatus(isOffline ? 'fallback' : 'loading');
  }, []);

  const bumpNoahDataVersion = useCallback(() => {
    setNoahDataVersion((prev) => prev + 1);
  }, []);

  const setTerrainExaggeration = useCallback((value: number) => {
    const clamped = Math.min(2.5, Math.max(1.0, Math.round(value * 10) / 10));
    setTerrainExaggerationState(clamped);
  }, []);

  const setSurgeMeters = useCallback((meters: number) => {
    setSurgeMetersState(clampSurgeMeters(meters));
  }, []);

  const toggleDrawer = useCallback((drawer: DrawerId) => {
    setActiveDrawer((prev) => (prev === drawer ? null : drawer));
  }, []);

  const toggleBlockedEdge = useCallback((edgeId: string) => {
    setBlockedEdgeIds((prev) => toggleEdgeIdInList(prev, edgeId));
  }, []);

  const clearBlockedEdges = useCallback(() => {
    setBlockedEdgeIds([]);
  }, []);

  const addMeasurePoint = useCallback((pt: MeasurePoint) => {
    setMeasurePointsState((prev) => [...prev.slice(-19), pt]);
  }, []);

  const undoMeasurePoint = useCallback(() => {
    setMeasurePointsState((prev) => prev.slice(0, -1));
  }, []);

  const clearMeasurePoints = useCallback(() => {
    setMeasurePointsState([]);
  }, []);

  const setMeasurePoints = useCallback((pts: MeasurePoint[]) => {
    setMeasurePointsState(pts.slice(0, 20));
  }, []);

  const roadGraph = useMemo(
    () => (datasets ? buildRoadGraph(datasets.roads) : null),
    [datasets],
  );

  const activeRouteResult = useMemo(() => {
    if (activeDrawer !== 'route') return null;
    return computeActiveEvacuationRoute({
      origin: selectedPin,
      graph: roadGraph,
      pois: datasets?.pois ?? null,
      hazards: datasets?.hazards ?? null,
      blockedEdgeIds,
      preferHazardFree,
      activeLayers,
      targetDestinationId: routeDestinationId,
      savedPlaces,
    });
  }, [
    activeDrawer,
    selectedPin,
    roadGraph,
    datasets,
    blockedEdgeIds,
    preferHazardFree,
    activeLayers,
    routeDestinationId,
    savedPlaces,
  ]);

  const alternativeRoutes = useMemo(() => {
    if (activeDrawer !== 'route' || !selectedPin || !roadGraph || !datasets) {
      return [];
    }
    return computeAlternativeEvacuationRoutes({
      origin: selectedPin,
      graph: roadGraph,
      pois: datasets.pois,
      hazards: datasets.hazards,
      blockedEdgeIds,
      preferHazardFree,
      activeLayers,
      limit: 3,
    });
  }, [
    activeDrawer,
    selectedPin,
    roadGraph,
    datasets,
    blockedEdgeIds,
    preferHazardFree,
    activeLayers,
  ]);

  const setTelemetry = useCallback((update: TelemetryUpdater) => {
    setTelemetryState((prev) =>
      typeof update === 'function' ? update(prev) : { ...prev, ...update },
    );
  }, []);

  const addSavedPlace = useCallback((place: SavePlaceInput) => {
    const next = savePlace(place);
    setSavedPlaces(next);
    return next;
  }, []);

  const deleteSavedPlace = useCallback((id: string) => {
    const next = removeSavedPlace(id);
    setSavedPlaces(next);
  }, []);

  const value = useMemo<TwinStoreValue>(
    () => ({
      datasets,
      datasetsLoading,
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
      setLiveNoahStatus,
      noahDataVersion,
      bumpNoahDataVersion,
      basemap,
      setBasemap,
      viewMode,
      setViewMode,
      lang,
      setLang,
      terrainExaggeration,
      setTerrainExaggeration,
      activeDrawer,
      setActiveDrawer,
      toggleDrawer,
      selectedPin,
      setSelectedPin,
      selectedBoundaryId,
      setSelectedBoundaryId,
      blockedEdgeIds,
      toggleBlockedEdge,
      clearBlockedEdges,
      preferHazardFree,
      setPreferHazardFree,
      roadGraph,
      routeDestinationId,
      setRouteDestinationId,
      activeRouteResult,
      alternativeRoutes,
      measurePoints,
      addMeasurePoint,
      undoMeasurePoint,
      clearMeasurePoints,
      setMeasurePoints,
      surgeMeters,
      setSurgeMeters,
      historicalEra,
      setHistoricalEra,
      setCursorInfo: publishCursorInfo,
      mapInstanceRef,
      mapControllerRef,
      registerMapController,
      thermalDemoMode,
      setThermalDemoMode,
      rainRadarPlaying,
      setRainRadarPlaying,
      rainRadarFrames,
      setRainRadarFrames,
      rainRadarIndex,
      setRainRadarIndex,
      rainRadarStatus,
      setRainRadarStatus,
      telemetry,
      setTelemetry,
      shortcutsOpen,
      setShortcutsOpen,
      hudHidden,
      setHudHidden,
      introPhase,
      setIntroPhase,
      introSkipToken,
      requestSkipIntro,
      orbitActive,
      setOrbitActive,
      savedPlaces,
      addSavedPlace,
      deleteSavedPlace,
    }),
    [
      datasets,
      datasetsLoading,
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
      setLiveNoahStatus,
      noahDataVersion,
      bumpNoahDataVersion,
      basemap,
      viewMode,
      lang,
      terrainExaggeration,
      setTerrainExaggeration,
      activeDrawer,
      toggleDrawer,
      selectedPin,
      selectedBoundaryId,
      blockedEdgeIds,
      toggleBlockedEdge,
      clearBlockedEdges,
      preferHazardFree,
      roadGraph,
      routeDestinationId,
      activeRouteResult,
      alternativeRoutes,
      measurePoints,
      addMeasurePoint,
      undoMeasurePoint,
      clearMeasurePoints,
      setMeasurePoints,
      surgeMeters,
      setSurgeMeters,
      historicalEra,
      registerMapController,
      thermalDemoMode,
      rainRadarPlaying,
      rainRadarFrames,
      rainRadarIndex,
      rainRadarStatus,
      telemetry,
      setTelemetry,
      shortcutsOpen,
      hudHidden,
      introPhase,
      introSkipToken,
      requestSkipIntro,
      orbitActive,
      savedPlaces,
      addSavedPlace,
      deleteSavedPlace,
    ],
  );

  return <TwinStoreContext.Provider value={value}>{children}</TwinStoreContext.Provider>;
}

export function useTwinStore(): TwinStoreValue {
  const ctx = useContext(TwinStoreContext);
  if (!ctx) {
    throw new Error('useTwinStore must be used within a TwinProvider');
  }
  return ctx;
}
