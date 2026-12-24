import type {
  Feature,
  FeatureCollection,
  LineString,
  MultiPolygon,
  Point,
  Polygon,
} from 'geojson';

export type HazardCategory = 'flood' | 'landslide' | 'storm_surge' | 'volcanic';

export type SupportedLanguage = 'en' | 'ceb';

export type HazardSeverityLevel = 1 | 2 | 3 | 4;

export type HazardSeverityLabel = 'Low' | 'Moderate' | 'High' | 'Very High';

export interface HazardProperties {
  hazard_category: HazardCategory;
  sub_type: string;
  severity_level: HazardSeverityLevel;
  severity_label: HazardSeverityLabel;
  source_agency: string;
  reference_year: number;
}

export type HazardFeature = Feature<Polygon | MultiPolygon, HazardProperties>;

export type HazardFeatureCollection = FeatureCollection<
  Polygon | MultiPolygon,
  HazardProperties
>;

export interface DatasetCategoryStatus {
  status: 'available' | 'unavailable';
  agencies: string[];
  referenceYear?: number;
  note?: string;
}

export interface DatasetManifest {
  generatedAt: string;
  datasetMode: 'dev_fixture' | 'official_extract';
  categories: Record<HazardCategory, DatasetCategoryStatus>;
  files: Record<string, { path: string; description: string }>;
}

export interface BoundaryProperties {
  id: string;
  name: string;
  level: 'municipality' | 'barangay';
  municipality: string;
  psgc_code?: string;
  /** Representative point in GeoJSON [lng, lat] order. */
  center: [number, number];
}

export type BoundaryFeature = Feature<Polygon | MultiPolygon, BoundaryProperties>;

export type BoundaryFeatureCollection = FeatureCollection<
  Polygon | MultiPolygon,
  BoundaryProperties
>;

export type PoiCategory =
  | 'evacuation_center'
  | 'hospital'
  | 'school'
  | 'barangay_hall'
  | 'port'
  | 'airport'
  | 'landmark';

export type VerificationStatus = 'osm_unverified' | 'official_mdrrmo';

export interface PoiProperties {
  id: string;
  name: string;
  category: PoiCategory;
  municipality: string;
  barangay: string;
  verification_status: VerificationStatus;
  notes?: string;
}

export type PoiFeature = Feature<Point, PoiProperties>;

export type PoiFeatureCollection = FeatureCollection<Point, PoiProperties>;

export interface RoadEdgeProperties {
  edge_id: string;
  name: string;
  highway_class: string;
  is_circumferential: boolean;
  length_m: number;
  hazards: HazardCategory[];
}

export type RoadEdgeFeature = Feature<LineString, RoadEdgeProperties>;

export type RoadEdgeFeatureCollection = FeatureCollection<
  LineString,
  RoadEdgeProperties
>;

export type HistoricalEra = '2001' | '1951' | '1871';

export interface HistoricalZoneProperties {
  id: string;
  era: HistoricalEra;
  title: string;
  year: number;
  summary: string;
  impact_notes: string;
  source: string;
  verification_status: 'illustrative';
}

export type HistoricalZoneFeature = Feature<
  Polygon | MultiPolygon,
  HistoricalZoneProperties
>;

export type HistoricalZoneFeatureCollection = FeatureCollection<
  Polygon | MultiPolygon,
  HistoricalZoneProperties
>;

export type TelemetryFeedName =
  | 'quakes'
  | 'weather'
  | 'thermal'
  | 'volcano'
  | 'marine'
  | 'cyclones';

export type MarineSeaStateLevel = 'calm' | 'moderate' | 'rough' | 'very_rough';

export interface MarinePortStatus {
  id: 'benoni' | 'balbagon' | 'guinsiliban';
  name: string;
  municipality: string;
  lat: number;
  lng: number;
  waveHeightM: number;
  swellWaveHeightM: number;
  waveDirectionDeg: number;
  wavePeriodS: number;
  seaState: MarineSeaStateLevel;
}

export interface MarineSeaStateData {
  ports: MarinePortStatus[];
  maxWaveHeightM: number;
  worstSeaState: MarineSeaStateLevel;
  guidanceNote: string;
}

export type TelemetryStatus = 'live' | 'stale' | 'fallback' | 'unavailable';

export interface TelemetryEnvelope<T> {
  feed: TelemetryFeedName;
  status: TelemetryStatus;
  fetchedAt: string;
  source: string;
  sourceUrl: string;
  warning: string | null;
  data: T;
}

export interface QuakeItem {
  id: string;
  time: string;
  magnitude: number;
  depthKm: number;
  lat: number;
  lng: number;
  place: string;
  distanceKm: number;
  source: string;
  url?: string;
}

export interface WeatherGridPoint {
  lat: number;
  lng: number;
  rainMmH: number;
  windSpeedKmh: number;
  windDirDeg: number;
  temperatureC: number;
  pressureHpa: number;
}

export type RainAdvisoryLevel = 'dry' | 'light' | 'yellow' | 'orange' | 'red';

export type RainAccumulationWatchLevel = 'normal' | 'watch' | 'high';

export interface RainAccumulationTotals {
  past1hMm: number;
  past3hMm: number;
  past6hMm: number;
  past24hMm: number;
  next24hMm: number;
}

export interface RainHourlyPoint {
  time: string;
  rainMmH: number;
  probPct: number | null;
  isForecast: boolean;
}

export interface MunicipalityRainStatus {
  id:
    | 'mambajao'
    | 'mahinog'
    | 'catarman'
    | 'sagay'
    | 'guinsiliban'
    | 'mantigue'
    | 'white_island';
  name: string;
  municipality: string;
  basinHint: string;
  lat: number;
  lng: number;
  currentMmH: number;
  past3hMm: number;
  past24hMm: number;
  next24hMm: number;
  advisoryLevel: RainAdvisoryLevel;
}

export interface RainMonitorSummary {
  advisoryLevel: RainAdvisoryLevel;
  rateLevel: RainAdvisoryLevel;
  accumulationWatch: RainAccumulationWatchLevel;
  currentMaxMmH: number;
  totals: RainAccumulationTotals;
  peakForecastMmH: number;
  peakForecastTime: string | null;
  hourly: RainHourlyPoint[];
  municipalities: MunicipalityRainStatus[];
  isSimulated?: boolean;
}

export interface WeatherGridData {
  islandSummary: {
    rainMmH: number;
    windSpeedKmh: number;
    windDirDeg: number;
    temperatureC: number;
    pressureHpa: number;
    condition: string;
  };
  points: WeatherGridPoint[];
  rainMonitor?: RainMonitorSummary;
}

export interface ThermalHotspot {
  id: string;
  lat: number;
  lng: number;
  brightness: number;
  confidence: string | number;
  acqDateTime: string;
  satellite: string;
  frp: number;
}

export type CycloneProximityLevel = 'direct_watch' | 'par_watch' | 'regional';

export interface CycloneItem {
  id: string;
  name: string;
  category: string;
  alertLevel: 'green' | 'orange' | 'red';
  maxWindKmh: number | null;
  lat: number;
  lng: number;
  distanceKm: number;
  bearingDeg: number;
  bearingCompass: string;
  inPar: boolean;
  proximity: CycloneProximityLevel;
  updatedAt: string;
  source: string;
  url: string;
}

export interface VolcanoStatus {
  volcano: string;
  alertLevel: number | null;
  label: string;
  summary: string;
  updatedAt: string | null;
}

export interface HazardCategoryAssessment {
  category: HazardCategory;
  status: 'present' | 'clear' | 'unavailable';
  highestSeverityLevel: HazardSeverityLevel | null;
  highestSeverityLabel: HazardSeverityLabel | null;
  agencies: string[];
  referenceYears: number[];
  subTypes: string[];
  headline: string;
  guidance: string;
}

export interface FacilityDistance {
  id: string;
  name: string;
  category: PoiCategory;
  municipality: string;
  barangay: string;
  verification_status: VerificationStatus;
  distanceKm: number;
  lat: number;
  lng: number;
}

export interface PointRiskReport {
  locationStatus: 'on_island' | 'offshore' | 'out_of_bounds';
  lat: number;
  lng: number;
  elevationM: number | null;
  slopeDeg: number | null;
  barangay: string | null;
  municipality: string | null;
  distanceToHibokHibokKm: number | null;
  overallHeadline: string;
  categories: HazardCategoryAssessment[];
  nearestHospital: FacilityDistance | null;
  nearestRefuge: FacilityDistance | null;
  disclaimer: string;
}

export interface AreaRiskReport {
  boundaryId: string;
  name: string;
  municipality: string;
  locationType: 'barangay' | 'municipality';
  /** Representative point in GeoJSON [lng, lat] order. */
  center: [number, number];
  overallHeadline: string;
  categories: HazardCategoryAssessment[];
  disclaimer: string;
}

export interface EvacuationRouteResult {
  status: 'ok' | 'unreachable' | 'out_of_bounds' | 'no_destinations';
  destination: FacilityDistance | null;
  distanceMeters: number | null;
  estimatedDriveMinutes: number | null;
  estimatedWalkMinutes: number | null;
  edgeIds: string[];
  blockingEdgeIds: string[];
  hazardsCrossed: HazardCategory[];
  destinationHazards: HazardCategory[];
  hazardFreeUnavailable: boolean;
  warning: string | null;
  routeGeoJson: Feature<LineString> | null;
}

export interface FlyToPreset {
  id: string;
  label: string;
  category: 'municipality' | 'volcano' | 'landmark' | 'port' | 'airport';
  lat: number;
  lng: number;
  zoom: number;
  pitch: number;
  bearing: number;
  subtitle?: string;
}
