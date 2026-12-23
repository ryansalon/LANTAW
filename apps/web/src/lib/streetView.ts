export interface StreetViewCameraOpts {
  heading?: number;
  pitch?: number;
  fov?: number;
}

export interface CamiguinStreetSpot {
  id: string;
  name: string;
  municipality: string;
  subtitle: string;
  lat: number;
  lng: number;
  heading: number;
}

export const STREET_LEVEL_CAMERA_ZOOM = 17.5;
export const STREET_LEVEL_CAMERA_PITCH = 74;

/**
 * Curated Camiguin circumferential road & lifeline viewpoints with strong
 * Google Street View coverage and 3D building/terrain geometry.
 */
export const CAMIGUIN_STREET_SPOTS: readonly CamiguinStreetSpot[] = [
  {
    id: 'mambajao-plaza',
    name: 'Mambajao Poblacion',
    municipality: 'Mambajao',
    subtitle: 'Provincial capital · Circumferential Road',
    lat: 9.2504,
    lng: 124.7219,
    heading: 210,
  },
  {
    id: 'hubangon-bridge',
    name: 'Hubangon Bridge & Highway',
    municipality: 'Mahinog',
    subtitle: 'Hubangon River crossing · East coast',
    lat: 9.1678,
    lng: 124.7832,
    heading: 255,
  },
  {
    id: 'benoni-port',
    name: 'Benoni Ferry Port',
    municipality: 'Mahinog',
    subtitle: 'Primary RoRo gateway · Benoni–Balingoan',
    lat: 9.139,
    lng: 124.7942,
    heading: 110,
  },
  {
    id: 'sunken-cemetery',
    name: 'Sunken Cemetery Coastal Road',
    municipality: 'Catarman',
    subtitle: 'Bonbon · Old Vulcan west coast',
    lat: 9.1938,
    lng: 124.6335,
    heading: 290,
  },
  {
    id: 'sagay-poblacion',
    name: 'Sagay Coastal Highway',
    municipality: 'Sagay',
    subtitle: 'Poblacion · South circumferential road',
    lat: 9.1062,
    lng: 124.716,
    heading: 340,
  },
  {
    id: 'guinsiliban-port',
    name: 'Guinsiliban Coastal Road',
    municipality: 'Guinsiliban',
    subtitle: 'Southeast coast & port approach',
    lat: 9.1004,
    lng: 124.786,
    heading: 15,
  },
] as const;

function clampHeading(heading: number | undefined): number {
  if (typeof heading !== 'number' || !Number.isFinite(heading)) return 0;
  return Math.round(((heading % 360) + 360) % 360);
}

function clampPitch(pitch: number | undefined): number {
  if (typeof pitch !== 'number' || !Number.isFinite(pitch)) return 0;
  return Math.max(-80, Math.min(80, Math.round(pitch)));
}

function clampFov(fov: number | undefined): number {
  if (typeof fov !== 'number' || !Number.isFinite(fov)) return 85;
  return Math.max(30, Math.min(100, Math.round(fov)));
}

/**
 * Reads optional Google Maps Embed API key from Vite environment variables.
 * Returns `null` when unset so the app gracefully stays in keyless hybrid mode.
 */
export function getGoogleMapsEmbedApiKey(
  rawKey: unknown = import.meta.env?.VITE_GOOGLE_MAPS_API_KEY,
): string | null {
  if (typeof rawKey !== 'string') return null;
  const trimmed = rawKey.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Builds an official keyless Google Maps 360° Street View URL at the given coordinates.
 */
export function buildGoogleStreetViewExternalUrl(
  lat: number,
  lng: number,
  opts: StreetViewCameraOpts = {},
): string {
  const params = new URLSearchParams({
    api: '1',
    map_action: 'pano',
    viewpoint: `${lat.toFixed(6)},${lng.toFixed(6)}`,
    heading: String(clampHeading(opts.heading)),
    pitch: String(clampPitch(opts.pitch)),
    fov: String(clampFov(opts.fov)),
  });
  return `https://www.google.com/maps/@?${params.toString()}`;
}

/**
 * Builds a Google Maps Embed API Street View iframe URL when an API key is configured.
 * Returns `null` if no API key is present.
 */
export function buildGoogleStreetViewEmbedUrl(
  lat: number,
  lng: number,
  apiKey: string | null | undefined,
  opts: StreetViewCameraOpts = {},
): string | null {
  const cleanKey = getGoogleMapsEmbedApiKey(apiKey);
  if (!cleanKey) return null;

  const params = new URLSearchParams({
    key: cleanKey,
    location: `${lat.toFixed(6)},${lng.toFixed(6)}`,
    heading: String(clampHeading(opts.heading)),
    pitch: String(clampPitch(opts.pitch)),
    fov: String(clampFov(opts.fov)),
  });
  return `https://www.google.com/maps/embed/v1/streetview?${params.toString()}`;
}
