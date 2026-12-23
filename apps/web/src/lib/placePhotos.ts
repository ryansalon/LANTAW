export interface CamiguinLandmarkSpot {
  id: string;
  name: string;
  municipality: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  /** Human-curated Wikimedia Commons category (highest accuracy). */
  commonsCategory?: string;
  /** Exact verified Wikimedia Commons filenames (`File:...`). */
  verifiedFiles?: readonly string[];
  /** Exact Wikipedia article title for curated lead image. */
  wikiTitle?: string;
  /** Narrow Commons search query, strictly filtered by `requiredTitleTokens`. */
  commonsQuery?: string;
  /** Every group of tokens must have at least one match in the filename/title. */
  requiredTitleTokens?: readonly (readonly string[])[];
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
    commonsCategory: 'Category:Camiguin_Airport',
    wikiTitle: 'Camiguin_Airport',
    requiredTitleTokens: [['airport', 'rpmh', 'runway', 'terminal', 'mambajao']],
  },
  {
    id: 'white-island',
    name: 'White Island',
    municipality: 'Mambajao',
    lat: 9.2578,
    lng: 124.6558,
    radiusMeters: 950,
    verifiedFiles: ['File:Hibokwhiteisl.jpg'],
    commonsCategory: 'Category:White_Island_(Camiguin)',
    wikiTitle: 'White_Island_(Camiguin)',
    commonsQuery: '"White Island" Camiguin',
    requiredTitleTokens: [['white'], ['island', 'sandbar', 'camiguin', 'hibok']],
  },
  {
    id: 'mantigue-island',
    name: 'Mantigue Island',
    municipality: 'Mahinog',
    lat: 9.1717,
    lng: 124.8253,
    radiusMeters: 1100,
    verifiedFiles: ['File:White_Beach_in_Mantigue_Island,_Camiguin.jpg'],
    commonsCategory: 'Category:Mantigue_Island',
    wikiTitle: 'Mantigue_Island',
    commonsQuery: 'Mantigue Camiguin',
    requiredTitleTokens: [['mantigue', 'magsaysay']],
  },
  {
    id: 'sunken-cemetery',
    name: 'Sunken Cemetery',
    municipality: 'Catarman',
    lat: 9.1938,
    lng: 124.6335,
    radiusMeters: 650,
    commonsCategory: 'Category:Sunken_Cemetery_of_Camiguin',
    commonsQuery: '"Sunken Cemetery" Camiguin',
    requiredTitleTokens: [['sunken', 'cemetery', 'cross']],
  },
  {
    id: 'old-church-ruins',
    name: 'Gui-ob Old Church Ruins',
    municipality: 'Catarman',
    lat: 9.1885,
    lng: 124.6373,
    radiusMeters: 550,
    commonsCategory: 'Category:Gui-ob_Church_ruins',
    commonsQuery: 'Gui-ob OR "Bonbon" church ruins Camiguin',
    requiredTitleTokens: [['gui-ob', 'guiob', 'bonbon', 'ruins', 'church'], ['camiguin', 'catarman', 'ruins', 'gui-ob', 'guiob']],
  },
  {
    id: 'mt-hibok-hibok',
    name: 'Mt. Hibok-Hibok',
    municipality: 'Mambajao',
    lat: 9.203,
    lng: 124.673,
    radiusMeters: 1600,
    commonsCategory: 'Category:Mount_Hibok-Hibok',
    wikiTitle: 'Mount_Hibok-Hibok',
    requiredTitleTokens: [['hibok']],
  },
  {
    id: 'old-vulcan',
    name: 'Old Vulcan (Mt. Vulcan)',
    municipality: 'Catarman',
    lat: 9.214,
    lng: 124.645,
    radiusMeters: 900,
    commonsCategory: 'Category:Mount_Vulcan_(Camiguin)',
    wikiTitle: 'Mount_Vulcan_(Philippines)',
    commonsQuery: '"Mount Vulcan" OR "Old Volcano" Camiguin',
    requiredTitleTokens: [['vulcan', 'volcano'], ['camiguin', 'vulcan', 'catarman']],
  },
  {
    id: 'katibawasan-falls',
    name: 'Katibawasan Falls',
    municipality: 'Mambajao',
    lat: 9.2189,
    lng: 124.7166,
    radiusMeters: 750,
    commonsCategory: 'Category:Katibawasan_Falls',
    wikiTitle: 'Katibawasan_Falls',
    commonsQuery: 'Katibawasan Falls',
    requiredTitleTokens: [['katibawasan']],
  },
  {
    id: 'benoni-port',
    name: 'Benoni Port',
    municipality: 'Mahinog',
    lat: 9.139,
    lng: 124.7942,
    radiusMeters: 650,
    commonsCategory: 'Category:Benoni_Port',
    commonsQuery: 'Benoni Camiguin',
    requiredTitleTokens: [['benoni']],
  },
  {
    id: 'balbagon-port',
    name: 'Balbagon Port',
    municipality: 'Mambajao',
    lat: 9.254,
    lng: 124.745,
    radiusMeters: 650,
    commonsQuery: 'Balbagon Camiguin',
    requiredTitleTokens: [['balbagon']],
  },
  {
    id: 'guinsiliban-port',
    name: 'Guinsiliban Port & Watchtower',
    municipality: 'Guinsiliban',
    lat: 9.104,
    lng: 124.788,
    radiusMeters: 750,
    commonsCategory: 'Category:Guinsiliban',
    commonsQuery: 'Guinsiliban Camiguin',
    requiredTitleTokens: [['guinsiliban']],
  },
  {
    id: 'tuasan-falls',
    name: 'Tuasan Falls',
    municipality: 'Catarman',
    lat: 9.1674,
    lng: 124.6685,
    radiusMeters: 750,
    commonsQuery: 'Tuasan Falls Camiguin',
    requiredTitleTokens: [['tuasan']],
  },
  {
    id: 'ardent-spring',
    name: 'Ardent Hibok-Hibok Spring',
    municipality: 'Mambajao',
    lat: 9.2289,
    lng: 124.6873,
    radiusMeters: 650,
    commonsQuery: 'Ardent Hot Spring Camiguin',
    requiredTitleTokens: [['ardent']],
  },
  {
    id: 'santo-nino-spring',
    name: 'Santo Niño Cold Spring',
    municipality: 'Catarman',
    lat: 9.1462,
    lng: 124.6725,
    radiusMeters: 650,
    commonsQuery: '"Cold Spring" Camiguin',
    requiredTitleTokens: [['spring', 'cold'], ['camiguin', 'nino', 'niño', 'catarman']],
  },
] as const;

const MUNICIPALITY_COMMONS_CATEGORY: Record<string, string> = {
  mambajao: 'Category:Mambajao',
  mahinog: 'Category:Mahinog',
  catarman: 'Category:Catarman,_Camiguin',
  sagay: 'Category:Sagay,_Camiguin',
  guinsiliban: 'Category:Guinsiliban',
};

const NON_PHOTO_PATTERNS =
  /\.(svg|pdf|tif|tiff|ogg|ogv|webm|djvu|gif)(\?|$)|ph_locator|locator_map|flag_of|seal_of|coat_of_arms|blank_map|logo|icon|map_of_|ph_fil_|camiguin_in_philippines|in_camiguin|municipal_seal|official_seal|insignia|banner|chart|diagram|graph/i;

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

/**
 * Ensures search-matched Commons images actually refer to the target landmark
 * by requiring every token group to match either the filename title or caption.
 */
export function matchesRequiredTitleTokens(
  title: string,
  caption: string | null,
  requiredGroups?: readonly (readonly string[])[],
): boolean {
  if (!requiredGroups || requiredGroups.length === 0) return true;
  const haystack = `${title} ${caption ?? ''}`.toLowerCase();
  return requiredGroups.every((group) =>
    group.some((token) => haystack.includes(token.toLowerCase())),
  );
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
  requiredTitleTokens?: readonly (readonly string[])[],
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

    const cleanedTitle = cleanCommonsTitle(rawTitle) || 'Camiguin Photo';
    const caption = stripHtmlTags(info?.extmetadata?.ImageDescription?.value);
    if (!matchesRequiredTitleTokens(cleanedTitle, caption, requiredTitleTokens)) {
      continue;
    }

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
      title: cleanedTitle,
      caption,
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

async function fetchCommonsFiles(
  fileTitles: readonly string[],
  isAreaReference: boolean,
  signal?: AbortSignal,
): Promise<PlacePhotoItem[]> {
  if (fileTitles.length === 0) return [];
  const params = new URLSearchParams({
    action: 'query',
    titles: fileTitles.join('|'),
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

async function fetchCommonsCategoryPhotos(
  categoryTitle: string,
  isAreaReference: boolean,
  signal?: AbortSignal,
): Promise<PlacePhotoItem[]> {
  const params = new URLSearchParams({
    action: 'query',
    generator: 'categorymembers',
    gcmtitle: categoryTitle,
    gcmtype: 'file',
    gcmlimit: '10',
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
  requiredTitleTokens: readonly (readonly string[])[] | undefined,
  signal?: AbortSignal,
): Promise<PlacePhotoItem[]> {
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: `${query} filetype:bitmap`,
    gsrlimit: '8',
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
  return parseCommonsPages(data, null, isAreaReference, requiredTitleTokens);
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
  /** True when inspecting a whole barangay/municipality overview rather than a specific point. */
  isAreaOverview?: boolean;
}

/**
 * High-accuracy place photo resolver for Camiguin Island:
 * 1. Exact curated landmarks: verified Commons files + human-curated Commons Categories + Wikipedia lead photo.
 *    (Never polluted with random nearby geosearch photos from 1.5 km away!)
 * 2. Specific map pins (non-landmark): tight geotagged Wikimedia Commons search (350m, then 700m).
 *    If no exact geotagged photo exists within 700m, returns empty so the UI shows an honest
 *    1-click 360° Google Street View prompt instead of an inaccurate unrelated photo.
 * 3. Barangay / Municipality Overview mode: human-curated Wikimedia Commons municipality category photos.
 */
export async function fetchPlacePhotosForLocation(
  input: FetchPlacePhotosInput,
  signal?: AbortSignal,
): Promise<PlacePhotoResult> {
  const landmark = input.isAreaOverview
    ? null
    : matchCamiguinLandmark(input.lat, input.lng);

  const cacheKey = landmark
    ? `landmark:${landmark.id}`
    : input.isAreaOverview
      ? `area:${(input.municipality ?? '').toLowerCase()}:${(input.barangay ?? '').toLowerCase()}`
      : `pin:${input.lat.toFixed(4)},${input.lng.toFixed(4)}`;

  const cached = PHOTO_CACHE.get(cacheKey);
  if (cached) return cached;

  const collected: PlacePhotoItem[] = [];

  if (landmark) {
    // Tier 1 (Highest accuracy): Verified exact files + human-curated Commons Category + Wikipedia
    const highConfidenceTasks: Array<Promise<PlacePhotoItem[]>> = [];
    if (landmark.verifiedFiles?.length) {
      highConfidenceTasks.push(
        fetchCommonsFiles(landmark.verifiedFiles, false, signal),
      );
    }
    if (landmark.commonsCategory) {
      highConfidenceTasks.push(
        fetchCommonsCategoryPhotos(landmark.commonsCategory, false, signal),
      );
    }
    if (landmark.wikiTitle) {
      highConfidenceTasks.push(
        fetchWikipediaSummaryPhoto(
          landmark.wikiTitle,
          { isAreaReference: false, displayTitle: landmark.name },
          signal,
        ).then((item) => (item ? [item] : [])),
      );
    }

    const batches = await Promise.all(highConfidenceTasks);
    for (const batch of batches) {
      collected.push(...batch);
    }

    // Only fall back to strictly title-filtered Commons search if curated sources yielded < 2 photos
    if (collected.length < 2 && landmark.commonsQuery && !signal?.aborted) {
      const searched = await fetchCommonsSearchPhotos(
        landmark.commonsQuery,
        false,
        landmark.requiredTitleTokens,
        signal,
      );
      collected.push(...searched);
    }
  } else if (input.isAreaOverview) {
    // Whole municipality / barangay view: use human-curated municipality Commons Category
    const muniKey = (input.municipality ?? '').trim().toLowerCase();
    const category = MUNICIPALITY_COMMONS_CATEGORY[muniKey];
    if (category) {
      const catPhotos = await fetchCommonsCategoryPhotos(category, true, signal);
      collected.push(...catPhotos);
    }
  } else {
    // Arbitrary point click: tight 350m geotagged search first, then 700m max (never 1.8km!)
    const tight = await fetchCommonsGeosearchPhotos(
      input.lat,
      input.lng,
      350,
      signal,
    );
    collected.push(...tight);

    if (collected.length === 0 && !signal?.aborted) {
      const local = await fetchCommonsGeosearchPhotos(
        input.lat,
        input.lng,
        700,
        signal,
      );
      collected.push(...local);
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
