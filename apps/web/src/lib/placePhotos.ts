export interface CamiguinLandmarkSpot {
  id: string;
  name: string;
  municipality: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  wikiTitle?: string;
  commonsQuery: string;
}

export interface PlacePhotoItem {
  id: string;
  url: string;
  fullUrl: string;
  title: string;
  caption: string | null;
  author: string | null;
  license: string | null;
  sourceLabel: string;
  sourceUrl: string;
  distanceMeters: number | null;
  isAreaReference: boolean;
}

export interface PlacePhotoResult {
  landmark: CamiguinLandmarkSpot | null;
  photos: PlacePhotoItem[];
}

export const CAMIGUIN_PHOTO_LANDMARKS: readonly CamiguinLandmarkSpot[] = [
  {
    id: 'camiguin-airport',
    name: 'Camiguin Airport (RPMH)',
    municipality: 'Mambajao',
    lat: 9.2535,
    lng: 124.707,
    radiusMeters: 750,
    wikiTitle: 'Camiguin_Airport',
    commonsQuery: 'Camiguin Airport',
  },
  {
    id: 'white-island',
    name: 'White Island',
    municipality: 'Mambajao',
    lat: 9.2578,
    lng: 124.6558,
    radiusMeters: 950,
    wikiTitle: 'White_Island_(Camiguin)',
    commonsQuery: 'White Island Camiguin',
  },
  {
    id: 'mantigue-island',
    name: 'Mantigue Island',
    municipality: 'Mahinog',
    lat: 9.1717,
    lng: 124.8253,
    radiusMeters: 1100,
    wikiTitle: 'Mantigue_Island',
    commonsQuery: 'Mantigue Island Camiguin',
  },
  {
    id: 'sunken-cemetery',
    name: 'Sunken Cemetery',
    municipality: 'Catarman',
    lat: 9.1938,
    lng: 124.6335,
    radiusMeters: 650,
    wikiTitle: 'Sunken_Cemetery',
    commonsQuery: 'Sunken Cemetery Camiguin',
  },
  {
    id: 'old-church-ruins',
    name: 'Gui-ob Old Church Ruins',
    municipality: 'Catarman',
    lat: 9.1885,
    lng: 124.6373,
    radiusMeters: 550,
    commonsQuery: 'Old Church Ruins Camiguin',
  },
  {
    id: 'mt-hibok-hibok',
    name: 'Mt. Hibok-Hibok',
    municipality: 'Mambajao',
    lat: 9.203,
    lng: 124.673,
    radiusMeters: 1600,
    wikiTitle: 'Mount_Hibok-Hibok',
    commonsQuery: 'Mount Hibok-Hibok',
  },
  {
    id: 'old-vulcan',
    name: 'Old Vulcan (Mt. Vulcan)',
    municipality: 'Catarman',
    lat: 9.214,
    lng: 124.645,
    radiusMeters: 900,
    wikiTitle: 'Mount_Vulcan_(Philippines)',
    commonsQuery: 'Mount Vulcan Camiguin',
  },
  {
    id: 'katibawasan-falls',
    name: 'Katibawasan Falls',
    municipality: 'Mambajao',
    lat: 9.2189,
    lng: 124.7166,
    radiusMeters: 750,
    wikiTitle: 'Katibawasan_Falls',
    commonsQuery: 'Katibawasan Falls Camiguin',
  },
  {
    id: 'benoni-port',
    name: 'Benoni Port',
    municipality: 'Mahinog',
    lat: 9.139,
    lng: 124.7942,
    radiusMeters: 650,
    commonsQuery: 'Benoni Port Camiguin',
  },
  {
    id: 'balbagon-port',
    name: 'Balbagon Port',
    municipality: 'Mambajao',
    lat: 9.254,
    lng: 124.745,
    radiusMeters: 650,
    commonsQuery: 'Balbagon Port Camiguin',
  },
  {
    id: 'guinsiliban-port',
    name: 'Guinsiliban Port & Watchtower',
    municipality: 'Guinsiliban',
    lat: 9.104,
    lng: 124.788,
    radiusMeters: 750,
    wikiTitle: 'Guinsiliban',
    commonsQuery: 'Guinsiliban Camiguin',
  },
  {
    id: 'tuasan-falls',
    name: 'Tuasan Falls',
    municipality: 'Catarman',
    lat: 9.1674,
    lng: 124.6685,
    radiusMeters: 750,
    commonsQuery: 'Tuasan Falls Camiguin',
  },
  {
    id: 'ardent-spring',
    name: 'Ardent Hibok-Hibok Spring',
    municipality: 'Mambajao',
    lat: 9.2289,
    lng: 124.6873,
    radiusMeters: 650,
    commonsQuery: 'Ardent Hot Spring Camiguin',
  },
  {
    id: 'santo-nino-spring',
    name: 'Santo Niño Cold Spring',
    municipality: 'Catarman',
    lat: 9.1462,
    lng: 124.6725,
    radiusMeters: 650,
    commonsQuery: 'Santo Nino Cold Spring Camiguin',
  },
] as const;

const MUNICIPALITY_WIKI_MAP: Record<string, string> = {
  mambajao: 'Mambajao',
  mahinog: 'Mahinog',
  catarman: 'Catarman,_Camiguin',
  sagay: 'Sagay,_Camiguin',
  guinsiliban: 'Guinsiliban',
};

const NON_PHOTO_PATTERNS =
  /\.(svg|pdf|tif|tiff|ogg|ogv|webm|djvu|gif)(\?|$)|ph_locator|locator_map|flag_of|seal_of|coat_of_arms|blank_map|logo|icon|map_of_/i;

const PHOTO_CACHE = new Map<string, PlacePhotoResult>();
const MAX_PHOTOS_PER_PLACE = 5;

function haversineMeters(
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number,
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function matchCamiguinLandmark(
  lat: number,
  lng: number,
): CamiguinLandmarkSpot | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  let best: CamiguinLandmarkSpot | null = null;
  let bestDist = Number.POSITIVE_INFINITY;

  for (const spot of CAMIGUIN_PHOTO_LANDMARKS) {
    const dist = haversineMeters(lat, lng, spot.lat, spot.lng);
    if (dist <= spot.radiusMeters && dist < bestDist) {
      best = spot;
      bestDist = dist;
    }
  }
  return best;
}

export function isLikelyPhotographUrl(url: string, title = ''): boolean {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  if (NON_PHOTO_PATTERNS.test(url) || NON_PHOTO_PATTERNS.test(title)) {
    return false;
  }
  return true;
}

function stripHtmlTags(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const clean = raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > 0 ? clean.slice(0, 140) : null;
}

function cleanCommonsTitle(rawTitle: string): string {
  return rawTitle
    .replace(/^File:/i, '')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/_/g, ' ')
    .trim();
}

async function fetchJsonSafe<T>(
  url: string,
  signal?: AbortSignal,
): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

interface WikiSummaryResponse {
  title?: string;
  description?: string;
  thumbnail?: { source?: string };
  originalimage?: { source?: string };
  content_urls?: { desktop?: { page?: string } };
}

async function fetchWikipediaSummaryPhoto(
  wikiTitle: string,
  opts: { isAreaReference: boolean; displayTitle?: string },
  signal?: AbortSignal,
): Promise<PlacePhotoItem | null> {
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
    wikiTitle,
  )}`;
  const data = await fetchJsonSafe<WikiSummaryResponse>(url, signal);
  const thumb = data?.thumbnail?.source;
  const full = data?.originalimage?.source ?? thumb;
  if (!thumb || !full) return null;
  if (!isLikelyPhotographUrl(thumb, wikiTitle) || !isLikelyPhotographUrl(full, wikiTitle)) {
    return null;
  }

  return {
    id: `wiki-${wikiTitle}`,
    url: thumb,
    fullUrl: full,
    title: opts.displayTitle ?? data?.title ?? wikiTitle.replace(/_/g, ' '),
    caption: data?.description ?? null,
    author: null,
    license: 'Wikipedia / CC',
    sourceLabel: 'Wikipedia',
    sourceUrl:
      data?.content_urls?.desktop?.page ??
      `https://en.wikipedia.org/wiki/${encodeURIComponent(wikiTitle)}`,
    distanceMeters: null,
    isAreaReference: opts.isAreaReference,
  };
}

interface CommonsPage {
  pageid?: number;
  title?: string;
  coordinates?: Array<{ lat?: number; lon?: number }>;
  imageinfo?: Array<{
    thumburl?: string;
    url?: string;
    descriptionurl?: string;
    extmetadata?: {
      Artist?: { value?: string };
      LicenseShortName?: { value?: string };
      ImageDescription?: { value?: string };
    };
  }>;
}

interface CommonsQueryResponse {
  query?: {
    pages?: Record<string, CommonsPage>;
  };
}

function parseCommonsPages(
  data: CommonsQueryResponse | null,
  refCoord: { lat: number; lng: number } | null,
  isAreaReference: boolean,
): PlacePhotoItem[] {
  const pages = data?.query?.pages;
  if (!pages) return [];
  const items: PlacePhotoItem[] = [];

  for (const page of Object.values(pages)) {
    const info = page.imageinfo?.[0];
    const thumb = info?.thumburl ?? info?.url;
    const full = info?.url ?? thumb;
    const rawTitle = page.title ?? '';
    if (!thumb || !full || !isLikelyPhotographUrl(thumb, rawTitle)) continue;

    const coord = page.coordinates?.[0];
    const dist =
      refCoord &&
      typeof coord?.lat === 'number' &&
      typeof coord?.lon === 'number'
        ? Math.round(haversineMeters(refCoord.lat, refCoord.lng, coord.lat, coord.lon))
        : null;

    items.push({
      id: `commons-${page.pageid ?? rawTitle}`,
      url: thumb,
      fullUrl: full,
      title: cleanCommonsTitle(rawTitle) || 'Camiguin Photo',
      caption: stripHtmlTags(info?.extmetadata?.ImageDescription?.value),
      author: stripHtmlTags(info?.extmetadata?.Artist?.value),
      license: stripHtmlTags(info?.extmetadata?.LicenseShortName?.value),
      sourceLabel: 'Wikimedia Commons',
      sourceUrl:
        info?.descriptionurl ??
        `https://commons.wikimedia.org/wiki/${encodeURIComponent(rawTitle)}`,
      distanceMeters: dist,
      isAreaReference,
    });
  }

  return items.sort((a, b) => {
    if (a.distanceMeters !== null && b.distanceMeters !== null) {
      return a.distanceMeters - b.distanceMeters;
    }
    return 0;
  });
}

async function fetchCommonsGeosearchPhotos(
  lat: number,
  lng: number,
  radiusMeters: number,
  signal?: AbortSignal,
): Promise<PlacePhotoItem[]> {
  const params = new URLSearchParams({
    action: 'query',
    generator: 'geosearch',
    ggscoord: `${lat.toFixed(5)}|${lng.toFixed(5)}`,
    ggsradius: String(radiusMeters),
    ggsnamespace: '6',
    ggslimit: '6',
    prop: 'imageinfo|coordinates',
    iiprop: 'url|extmetadata',
    iiurlwidth: '640',
    format: 'json',
    origin: '*',
  });
  const data = await fetchJsonSafe<CommonsQueryResponse>(
    `https://commons.wikimedia.org/w/api.php?${params.toString()}`,
    signal,
  );
  return parseCommonsPages(data, { lat, lng }, false);
}

async function fetchCommonsSearchPhotos(
  query: string,
  isAreaReference: boolean,
  signal?: AbortSignal,
): Promise<PlacePhotoItem[]> {
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: `${query} filetype:bitmap`,
    gsrlimit: '5',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiurlwidth: '640',
    format: 'json',
    origin: '*',
  });
  const data = await fetchJsonSafe<CommonsQueryResponse>(
    `https://commons.wikimedia.org/w/api.php?${params.toString()}`,
    signal,
  );
  return parseCommonsPages(data, null, isAreaReference);
}

function dedupePhotos(items: readonly PlacePhotoItem[]): PlacePhotoItem[] {
  const seen = new Set<string>();
  const out: PlacePhotoItem[] = [];
  for (const item of items) {
    const key = item.fullUrl.split('?')[0].toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= MAX_PHOTOS_PER_PLACE) break;
  }
  return out;
}

export interface FetchPlacePhotosInput {
  lat: number;
  lng: number;
  municipality?: string | null;
  barangay?: string | null;
}

/**
 * Fetches real, zero-API-key place photos for any clicked spot on Camiguin Island
 * using curated landmark recognition + Wikimedia Commons Geosearch + Wikipedia fallback.
 */
export async function fetchPlacePhotosForLocation(
  input: FetchPlacePhotosInput,
  signal?: AbortSignal,
): Promise<PlacePhotoResult> {
  const landmark = matchCamiguinLandmark(input.lat, input.lng);
  const cacheKey = landmark
    ? `landmark:${landmark.id}`
    : `coord:${input.lat.toFixed(3)},${input.lng.toFixed(3)}:${(input.municipality ?? '').toLowerCase()}:${(input.barangay ?? '').toLowerCase()}`;

  const cached = PHOTO_CACHE.get(cacheKey);
  if (cached) return cached;

  const collected: PlacePhotoItem[] = [];

  // Tier 1 & 2 in parallel: Landmark Wikipedia/Commons + live geotagged Commons photos
  const tasks: Array<Promise<PlacePhotoItem[]>> = [];

  if (landmark?.wikiTitle) {
    tasks.push(
      fetchWikipediaSummaryPhoto(
        landmark.wikiTitle,
        { isAreaReference: false, displayTitle: landmark.name },
        signal,
      ).then((item) => (item ? [item] : [])),
    );
  }
  if (landmark?.commonsQuery) {
    tasks.push(fetchCommonsSearchPhotos(landmark.commonsQuery, false, signal));
  }
  tasks.push(fetchCommonsGeosearchPhotos(input.lat, input.lng, 1800, signal));

  const initialBatches = await Promise.all(tasks);
  for (const batch of initialBatches) {
    collected.push(...batch);
  }

  // Tier 3: If still empty, try barangay / municipality Commons search + Wikipedia summary fallback
  if (collected.length === 0 && !signal?.aborted) {
    const fallbackTasks: Array<Promise<PlacePhotoItem[]>> = [];
    const muniKey = (input.municipality ?? '').trim().toLowerCase();
    const wikiSlug = MUNICIPALITY_WIKI_MAP[muniKey] ?? 'Camiguin';

    if (input.barangay && input.municipality) {
      fallbackTasks.push(
        fetchCommonsSearchPhotos(
          `${input.barangay} ${input.municipality} Camiguin`,
          false,
          signal,
        ),
      );
    }
    fallbackTasks.push(
      fetchWikipediaSummaryPhoto(
        wikiSlug,
        {
          isAreaReference: true,
          displayTitle: input.municipality
            ? `${input.municipality}, Camiguin`
            : 'Camiguin Island',
        },
        signal,
      ).then((item) => (item ? [item] : [])),
    );
    if (input.municipality) {
      fallbackTasks.push(
        fetchCommonsSearchPhotos(`${input.municipality} Camiguin`, true, signal),
      );
    }

    const fallbackBatches = await Promise.all(fallbackTasks);
    for (const batch of fallbackBatches) {
      collected.push(...batch);
    }
  }

  const result: PlacePhotoResult = {
    landmark,
    photos: dedupePhotos(collected),
  };

  if (!signal?.aborted) {
    PHOTO_CACHE.set(cacheKey, result);
  }
  return result;
}
