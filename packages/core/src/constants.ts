import type { FlyToPreset, HazardCategory, PoiCategory } from './types';

export const BRAND_NAME = 'LANTAW';
export const BRAND_TAGLINE = 'LANTAW · CAMIGUIN ISLAND AWARENESS TWIN';

/** Bounding box in [minLng, minLat, maxLng, maxLat] order. */
export const CAMIGUIN_BBOX: [number, number, number, number] = [
  124.55, 9.02, 124.9, 9.35,
];

export const CAMIGUIN_CENTER: { lat: number; lng: number } = {
  lat: 9.17,
  lng: 124.72,
};

export const SEISMIC_RADIUS_KM = 300;

export const HIBOK_HIBOK_CRATER: { lat: number; lng: number } = {
  lat: 9.203,
  lng: 124.673,
};

export const CAMIGUIN_MUNICIPALITIES = [
  'Mambajao',
  'Mahinog',
  'Guinsiliban',
  'Sagay',
  'Catarman',
] as const;

export const HAZARD_CATEGORIES: readonly HazardCategory[] = [
  'flood',
  'landslide',
  'storm_surge',
  'volcanic',
] as const;

export const REFUGE_CATEGORIES: readonly PoiCategory[] = [
  'evacuation_center',
  'hospital',
  'school',
  'barangay_hall',
] as const;

export const AGENCY_LINKS = {
  PHIVOLCS: 'https://www.phivolcs.dost.gov.ph/',
  PAGASA_WEATHER: 'https://bagong.pagasa.dost.gov.ph/',
  PAGASA_RAINFALL: 'https://bagong.pagasa.dost.gov.ph/weather#heavy-rainfall-warning',
  PAGASA_MINDANAO_PRSD: 'https://bagong.pagasa.dost.gov.ph/regional-forecast/minprsd',
  PAGASA_TCB: 'https://bagong.pagasa.dost.gov.ph/tropical-cyclone/severe-weather-bulletin',
  UP_NOAH: 'https://noah.up.edu.ph/',
  MGB: 'https://mgb.gov.ph/',
  USGS: 'https://earthquake.usgs.gov/',
  OPEN_METEO: 'https://open-meteo.com/',
  NASA_FIRMS: 'https://firms.modaps.eosdis.nasa.gov/',
  OSM: 'https://www.openstreetmap.org/',
} as const;

export const CAMIGUIN_PORTS = [
  {
    id: 'benoni',
    name: 'Benoni Port',
    municipality: 'Mahinog',
    routeHint: 'Benoni–Balingoan',
    lat: 9.138,
    lng: 124.795,
  },
  {
    id: 'balbagon',
    name: 'Balbagon Port',
    municipality: 'Mambajao',
    routeHint: 'Balbagon–Jagna / Balingoan',
    lat: 9.254,
    lng: 124.745,
  },
  {
    id: 'guinsiliban',
    name: 'Guinsiliban Port',
    municipality: 'Guinsiliban',
    routeHint: 'Guinsiliban–Balingoan',
    lat: 9.104,
    lng: 124.788,
  },
] as const;

export const LIFELINE_LINKS = {
  PCG: 'https://coastguard.gov.ph/',
  PCG_NORTHERN_MINDANAO:
    'https://www.facebook.com/search/top?q=Coast%20Guard%20District%20Northern%20Mindanao',
  CAAP: 'https://www.caap.gov.ph/',
  CAMIGUIN_AIRPORT_AIS: 'https://ais.caap.gov.ph/',
  CAMELCO: 'https://www.facebook.com/search/top?q=CAMELCO%20Camiguin',
  OPEN_METEO_MARINE: 'https://open-meteo.com/en/docs/marine-weather-api',
} as const;

export const MESSAGE_KEYS = {
  DISCLAIMER_OFFICIAL: 'disclaimer.official_verification',
  HAZARD_DATASET_UNAVAILABLE: 'hazard.dataset_unavailable',
  LOCATION_OFFSHORE: 'location.offshore',
  LOCATION_OUT_OF_BOUNDS: 'location.out_of_bounds',
  POI_OSM_UNVERIFIED: 'poi.osm_unverified',
  HISTORY_ILLUSTRATIVE: 'history.illustrative',
} as const;

export const DEFAULT_DISCLAIMER =
  'Informational awareness tool only. Always verify evacuation orders, hazard boundaries, and shelter status with Camiguin PDRRMO, your local MDRRMO, and DOST-PHIVOLCS.';

export const FLY_TO_PRESETS: FlyToPreset[] = [
  {
    id: 'mambajao',
    label: 'Mambajao',
    category: 'municipality',
    lat: 9.2504,
    lng: 124.7219,
    zoom: 13.4,
    pitch: 52,
    bearing: -15,
    subtitle: 'Provincial capital · North coast',
  },
  {
    id: 'mahinog',
    label: 'Mahinog',
    category: 'municipality',
    lat: 9.152,
    lng: 124.782,
    zoom: 13.4,
    pitch: 50,
    bearing: -35,
    subtitle: 'Municipality · East coast',
  },
  {
    id: 'guinsiliban',
    label: 'Guinsiliban',
    category: 'municipality',
    lat: 9.099,
    lng: 124.773,
    zoom: 13.6,
    pitch: 48,
    bearing: -20,
    subtitle: 'Municipality · Southeast coast',
  },
  {
    id: 'sagay',
    label: 'Sagay',
    category: 'municipality',
    lat: 9.106,
    lng: 124.716,
    zoom: 13.4,
    pitch: 50,
    bearing: 10,
    subtitle: 'Municipality · South coast',
  },
  {
    id: 'catarman',
    label: 'Catarman',
    category: 'municipality',
    lat: 9.131,
    lng: 124.644,
    zoom: 13.4,
    pitch: 52,
    bearing: 35,
    subtitle: 'Municipality · West coast',
  },
  {
    id: 'hibok-hibok',
    label: 'Mt. Hibok-Hibok',
    category: 'volcano',
    lat: 9.203,
    lng: 124.673,
    zoom: 13.2,
    pitch: 62,
    bearing: 30,
    subtitle: 'Active stratovolcano · Crater summit',
  },
  {
    id: 'sunken-cemetery',
    label: 'Old Vulcan / Sunken Cemetery',
    category: 'landmark',
    lat: 9.1938,
    lng: 124.6335,
    zoom: 14.0,
    pitch: 55,
    bearing: 50,
    subtitle: '1871 eruption subsidence landmark',
  },
  {
    id: 'mantigue-island',
    label: 'Mantigue Island',
    category: 'landmark',
    lat: 9.1717,
    lng: 124.8253,
    zoom: 14.6,
    pitch: 50,
    bearing: -45,
    subtitle: 'Offshore marine sanctuary · Mahinog',
  },
  {
    id: 'white-island',
    label: 'White Island',
    category: 'landmark',
    lat: 9.2578,
    lng: 124.6558,
    zoom: 14.8,
    pitch: 52,
    bearing: 20,
    subtitle: 'Offshore tidal sandbar · Mambajao',
  },
  {
    id: 'benoni-port',
    label: 'Benoni Port',
    category: 'port',
    lat: 9.1385,
    lng: 124.7895,
    zoom: 14.2,
    pitch: 48,
    bearing: -40,
    subtitle: 'Primary ferry gateway · Mahinog',
  },
  {
    id: 'balbagon-port',
    label: 'Balbagon Port',
    category: 'port',
    lat: 9.247,
    lng: 124.7495,
    zoom: 14.2,
    pitch: 48,
    bearing: -20,
    subtitle: 'Ferry port · Mambajao',
  },
  {
    id: 'guinsiliban-port',
    label: 'Guinsiliban Port',
    category: 'port',
    lat: 9.0975,
    lng: 124.7865,
    zoom: 14.2,
    pitch: 48,
    bearing: -35,
    subtitle: 'Ferry port · Guinsiliban',
  },
  {
    id: 'camiguin-airport',
    label: 'Camiguin Airport (RPMH)',
    category: 'airport',
    lat: 9.2535,
    lng: 124.707,
    zoom: 14.2,
    pitch: 45,
    bearing: 15,
    subtitle: 'Domestic airport · Mambajao',
  },
];
