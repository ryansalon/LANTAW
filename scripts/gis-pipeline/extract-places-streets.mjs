import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAMIGUIN_BBOX, verifyAssetsDirectory } from './verify-assets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const DATA_DIR = path.join(REPO_ROOT, 'apps/web/public/data');
const OUT_PATH = path.join(DATA_DIR, 'camiguin-places.geojson');
const BOUNDARIES_PATH = path.join(DATA_DIR, 'camiguin-boundaries.geojson');

const [MIN_LNG, MIN_LAT, MAX_LNG, MAX_LAT] = CAMIGUIN_BBOX;
const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

function insideBbox(lng, lat) {
  return (
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= MIN_LNG &&
    lng <= MAX_LNG &&
    lat >= MIN_LAT &&
    lat <= MAX_LAT
  );
}

function roundCoord(val) {
  return Math.round(val * 1e5) / 1e5;
}

function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersects =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function pointInPolygon(lng, lat, geometry) {
  if (!geometry) return false;
  if (geometry.type === 'Polygon') {
    const [outer, ...holes] = geometry.coordinates;
    if (!outer || !pointInRing(lng, lat, outer)) return false;
    return !holes.some((h) => pointInRing(lng, lat, h));
  }
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.some((poly) => {
      const [outer, ...holes] = poly;
      if (!outer || !pointInRing(lng, lat, outer)) return false;
      return !holes.some((h) => pointInRing(lng, lat, h));
    });
  }
  return false;
}

function loadMunicipalityPolygons() {
  if (!fs.existsSync(BOUNDARIES_PATH)) return [];
  const fc = JSON.parse(fs.readFileSync(BOUNDARIES_PATH, 'utf8'));
  return (fc.features ?? []).filter((f) => f.properties?.level === 'municipality');
}

function resolveMunicipality(lng, lat, muniPolygons) {
  for (const feature of muniPolygons) {
    if (pointInPolygon(lng, lat, feature.geometry)) {
      return feature.properties.name;
    }
  }
  // Nearest municipality center fallback (e.g. offshore islets / coastal piers)
  let best = 'Camiguin';
  let bestDist = Number.POSITIVE_INFINITY;
  for (const feature of muniPolygons) {
    const center = feature.properties?.center;
    if (!Array.isArray(center) || center.length < 2) continue;
    const d = (center[0] - lng) ** 2 + (center[1] - lat) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = feature.properties.name;
    }
  }
  return best;
}

function classifyPlace(tags) {
  if (tags.place) {
    const p = tags.place.toLowerCase();
    if (['hamlet', 'neighbourhood', 'quarter', 'suburb', 'isolated_dwelling', 'locality'].includes(p)) {
      return { category: 'sitio', priority: 1 };
    }
    if (['island', 'islet'].includes(p)) {
      return { category: 'islet', priority: 1 };
    }
    return null; // Towns/villages/barangays are already covered by official PSA boundaries
  }
  if (tags.natural) {
    const n = tags.natural.toLowerCase();
    if (['beach', 'waterfall', 'spring', 'hot_spring', 'peak', 'volcano', 'bay', 'cape', 'reef'].includes(n)) {
      return { category: n === 'hot_spring' ? 'spring' : n, priority: 1 };
    }
  }
  if (tags.waterway === 'waterfall' || tags.waterway === 'river') {
    return { category: tags.waterway, priority: 1 };
  }
  if (tags.tourism) {
    const t = tags.tourism.toLowerCase();
    if (['attraction', 'viewpoint', 'museum', 'artwork'].includes(t)) {
      return { category: 'landmark', priority: 1 };
    }
    if (['resort', 'hotel', 'guest_house', 'hostel', 'motel', 'chalet', 'camp_site'].includes(t)) {
      return { category: 'resort', priority: 2 };
    }
    return { category: 'tourism', priority: 2 };
  }
  if (tags.historic) {
    return { category: 'historic', priority: 1 };
  }
  if (tags.leisure) {
    const l = tags.leisure.toLowerCase();
    if (['park', 'resort', 'beach_resort', 'nature_reserve', 'swimming_pool', 'sports_centre', 'stadium', 'playground'].includes(l)) {
      return { category: l.includes('resort') ? 'resort' : 'park', priority: 2 };
    }
  }
  if (tags.amenity) {
    const a = tags.amenity.toLowerCase();
    if (['place_of_worship'].includes(a)) return { category: 'church', priority: 1 };
    if (['hospital', 'clinic', 'doctors', 'pharmacy'].includes(a)) return { category: 'health', priority: 1 };
    if (['school', 'college', 'university', 'kindergarten'].includes(a)) return { category: 'school', priority: 2 };
    if (['townhall', 'community_centre', 'police', 'fire_station', 'post_office', 'courthouse'].includes(a)) {
      return { category: 'civic', priority: 1 };
    }
    if (['marketplace'].includes(a)) return { category: 'market', priority: 1 };
    if (['ferry_terminal', 'bus_station', 'fuel', 'bank', 'atm'].includes(a)) {
      return { category: a === 'ferry_terminal' ? 'port' : a, priority: 2 };
    }
    if (['restaurant', 'cafe', 'fast_food', 'bar', 'pub'].includes(a)) {
      return { category: 'dining', priority: 3 };
    }
    return { category: 'amenity', priority: 3 };
  }
  if (tags.aeroway === 'aerodrome' || tags.aeroway === 'terminal') {
    return { category: 'airport', priority: 1 };
  }
  if (tags.man_made === 'pier' || tags.man_made === 'lighthouse' || tags.man_made === 'bridge') {
    return { category: tags.man_made, priority: 2 };
  }
  if (tags.shop) {
    return { category: 'shop', priority: 3 };
  }
  if (tags.office) {
    return { category: 'office', priority: 3 };
  }
  if (tags.building && tags.building !== 'yes' && tags.building !== 'house') {
    return { category: 'building', priority: 3 };
  }
  return null;
}

function classifyRoadPriority(highway) {
  switch (highway) {
    case 'trunk':
    case 'primary':
    case 'secondary':
      return 1;
    case 'tertiary':
    case 'unclassified':
      return 2;
    default:
      return 3;
  }
}

async function queryOverpass(query) {
  let lastError = null;
  for (const mirror of OVERPASS_MIRRORS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45_000);
      const res = await fetch(mirror, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          Accept: 'application/json',
          'User-Agent': 'LANTAW-Camiguin-GIS/1.0',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} from ${mirror}`);
      }
      return await res.json();
    } catch (err) {
      lastError = err;
      console.warn(`Mirror ${mirror} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  throw lastError ?? new Error('All Overpass mirrors failed');
}

function extractElementCenter(el) {
  if (typeof el.lon === 'number' && typeof el.lat === 'number') {
    return [el.lon, el.lat];
  }
  if (el.center && typeof el.center.lon === 'number' && typeof el.center.lat === 'number') {
    return [el.center.lon, el.center.lat];
  }
  if (el.bounds) {
    return [
      (el.bounds.minlon + el.bounds.maxlon) / 2,
      (el.bounds.minlat + el.bounds.maxlat) / 2,
    ];
  }
  if (Array.isArray(el.geometry) && el.geometry.length > 0) {
    let sumLon = 0;
    let sumLat = 0;
    let count = 0;
    for (const pt of el.geometry) {
      if (typeof pt?.lon === 'number' && typeof pt?.lat === 'number') {
        sumLon += pt.lon;
        sumLat += pt.lat;
        count += 1;
      }
    }
    if (count > 0) return [sumLon / count, sumLat / count];
  }
  return null;
}

async function main() {
  const bbox = `${MIN_LAT},${MIN_LNG},${MAX_LAT},${MAX_LNG}`;
  const query = `
[out:json][timeout:45];
(
  way["highway"]["name"](${bbox});
  node["name"](${bbox});
  way["name"][!"highway"][!"boundary"](${bbox});
);
out body center geom;
`;

  console.log(`Querying OpenStreetMap Overpass for all named Camiguin streets & places (${bbox})...`);
  const json = await queryOverpass(query);
  const elements = Array.isArray(json?.elements) ? json.elements : [];
  console.log(`Received ${elements.length} named OSM elements.`);

  const muniPolygons = loadMunicipalityPolygons();
  const features = [];
  const seenPlaces = new Set();
  let streetCount = 0;
  let placeCount = 0;

  for (const el of elements) {
    const tags = el.tags ?? {};
    const rawName = typeof tags.name === 'string' ? tags.name.trim() : '';
    if (!rawName || rawName.length < 2) continue;

    // 1. Named streets / roads (LineString)
    if (el.type === 'way' && typeof tags.highway === 'string' && Array.isArray(el.geometry)) {
      const coords = el.geometry
        .filter((pt) => typeof pt?.lon === 'number' && typeof pt?.lat === 'number' && insideBbox(pt.lon, pt.lat))
        .map((pt) => [roundCoord(pt.lon), roundCoord(pt.lat)]);
      if (coords.length < 2) continue;

      const mid = coords[Math.floor(coords.length / 2)];
      const municipality = resolveMunicipality(mid[0], mid[1], muniPolygons);
      features.push({
        type: 'Feature',
        properties: {
          id: `osm-street-${el.id}`,
          kind: 'street',
          name: rawName,
          category: tags.highway,
          municipality,
          priority: classifyRoadPriority(tags.highway),
        },
        geometry: {
          type: 'LineString',
          coordinates: coords,
        },
      });
      streetCount += 1;
      continue;
    }

    // 2. Named places / landmarks / sitios / amenities (Point)
    const classified = classifyPlace(tags);
    if (!classified) continue;

    const center = extractElementCenter(el);
    if (!center) continue;
    const [lon, lat] = center;
    if (!insideBbox(lon, lat)) continue;

    // Deduplicate identical name within ~100m
    const dedupeKey = `${rawName.toLowerCase()}:${Math.round(lon * 1000)}:${Math.round(lat * 1000)}`;
    if (seenPlaces.has(dedupeKey)) continue;
    seenPlaces.add(dedupeKey);

    const municipality = resolveMunicipality(lon, lat, muniPolygons);
    features.push({
      type: 'Feature',
      properties: {
        id: `osm-place-${el.type}-${el.id}`,
        kind: 'place',
        name: rawName,
        category: classified.category,
        municipality,
        priority: classified.priority,
      },
      geometry: {
        type: 'Point',
        coordinates: [roundCoord(lon), roundCoord(lat)],
      },
    });
    placeCount += 1;
  }

  const uniqueStreets = new Set(
    features.filter((f) => f.properties.kind === 'street').map((f) => f.properties.name),
  );
  const fc = {
    type: 'FeatureCollection',
    features,
  };

  fs.writeFileSync(OUT_PATH, JSON.stringify(fc), 'utf8');
  const sizeKiB = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
  console.log(
    `Wrote ${OUT_PATH} (${sizeKiB} KiB): ${streetCount} street segments (${uniqueStreets.size} unique street names) + ${placeCount} named places.`,
  );

  const verification = verifyAssetsDirectory(DATA_DIR);
  if (!verification.ok) {
    console.error('Asset verification failed:', verification.errors);
    process.exit(1);
  }
  console.log('Asset verification passed cleanly!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
