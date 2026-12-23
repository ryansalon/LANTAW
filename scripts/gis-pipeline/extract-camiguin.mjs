import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CAMIGUIN_BBOX,
  HAZARD_CATEGORIES,
  verifyAssetsDirectory,
} from './verify-assets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const DEFAULT_OUT_DIR = path.join(REPO_ROOT, 'apps/web/public/data');

const VALID_STEPS = ['all', 'boundaries', 'terrain', 'base', 'osm', 'buildings', 'noah', 'volcanic'];
const DRIVABLE_HIGHWAY_CLASSES = new Set([
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'unclassified',
  'residential',
]);
const PSGC_MUNICITIES_URL =
  'https://raw.githubusercontent.com/faeldon/philippines-json-maps/master/latest/geojson/provdists/medres/municities-provdist-1001800000.0.01.json';
const CAMIGUIN_MUNICIPALITY_PSGC = Object.freeze([
  '1001801000',
  '1001802000',
  '1001803000',
  '1001804000',
  '1001805000',
]);
const PSGC_MUNICIPALITY_NAMES = Object.freeze({
  '1001801000': 'Catarman',
  '1001802000': 'Guinsiliban',
  '1001803000': 'Mahinog',
  '1001804000': 'Mambajao',
  '1001805000': 'Sagay',
});
function psgcBarangayUrl(psgcCode) {
  return `https://raw.githubusercontent.com/faeldon/philippines-json-maps/master/latest/geojson/municities/medres/bgysubmuns-municity-${psgcCode}.0.01.json`;
}
const MAPTERHORN_PLANET_URL = 'https://download.mapterhorn.com/planet.pmtiles';
const NOAH_HF_DATASET_URL =
  'https://huggingface.co/datasets/bettergovph/project-noah-hazard-maps';
const OVERPASS_API_URL = 'https://overpass-api.de/api/interpreter';
const OVERPASS_MIRROR_URLS = Object.freeze([
  OVERPASS_API_URL,
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
]);
const BBOX_COMMA = CAMIGUIN_BBOX.join(',');
const [MIN_LNG, MIN_LAT, MAX_LNG, MAX_LAT] = CAMIGUIN_BBOX;

const TOOL_SPECS = {
  pmtiles: {
    versionArgs: ['version'],
    install: [
      'Windows: download go-pmtiles release binary from https://github.com/protomaps/go-pmtiles/releases (or `scoop install pmtiles`)',
      'macOS:   brew install protomaps/tap/go-pmtiles',
      'Linux:   download binary from https://github.com/protomaps/go-pmtiles/releases and place in /usr/local/bin',
    ],
  },
  ogr2ogr: {
    versionArgs: ['--version'],
    install: [
      'Windows: install via OSGeo4W (https://trac.osgeo.org/osgeo4w/) or Conda (`conda install -c conda-forge gdal`) or WSL2 `sudo apt install gdal-bin`',
      'macOS:   brew install gdal',
      'Linux:   sudo apt install gdal-bin',
    ],
  },
  ogrinfo: {
    versionArgs: ['--version'],
    install: [
      'Windows: bundled with GDAL via OSGeo4W (https://trac.osgeo.org/osgeo4w/) or Conda (`conda install -c conda-forge gdal`) or WSL2 `sudo apt install gdal-bin`',
      'macOS:   brew install gdal',
      'Linux:   sudo apt install gdal-bin',
    ],
  },
  tippecanoe: {
    versionArgs: ['--version'],
    install: [
      'Windows: run inside WSL2 (`sudo apt install tippecanoe` or build from https://github.com/felt/tippecanoe)',
      'macOS:   brew install tippecanoe',
      'Linux:   sudo apt install tippecanoe (or build from https://github.com/felt/tippecanoe)',
    ],
  },
};

function printHelp() {
  console.log(`LANTAW · Camiguin Offline GIS Extraction Pipeline

Usage:
  node scripts/gis-pipeline/extract-camiguin.mjs [options]

Options:
  --step=<step>           all | boundaries | terrain | base | osm | buildings | noah | volcanic (default: all)
  --dry-run               Print planned commands & steps without executing or writing files
  --protomaps-url=<url>   Protomaps planet PMTiles URL for --step=base
  --noah-dir=<dir>        Local directory containing UP NOAH shapefiles/GeoJSONs (from ${NOAH_HF_DATASET_URL})
  --phivolcs-kmz=<path>   Local DOST-PHIVOLCS Hibok-Hibok hazard .kmz file path
  --out-dir=<dir>         Output directory (default: apps/web/public/data)
  --mark-official         Promote datasetMode to official_extract when no dev-fixture notes remain
  --help, -h              Show this help message
`);
}

/**
 * Parse CLI flags without external dependencies.
 * @param {string[]} argv
 */
function parseArgs(argv) {
  const opts = {
    step: 'all',
    dryRun: false,
    protomapsUrl: null,
    noahDir: null,
    phivolcsKmz: null,
    outDir: DEFAULT_OUT_DIR,
    markOfficial: false,
    help: false,
  };

  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--mark-official') {
      opts.markOfficial = true;
    } else if (arg.startsWith('--step=')) {
      opts.step = arg.slice('--step='.length).trim().toLowerCase();
    } else if (arg.startsWith('--protomaps-url=')) {
      opts.protomapsUrl = arg.slice('--protomaps-url='.length).trim();
    } else if (arg.startsWith('--noah-dir=')) {
      opts.noahDir = path.resolve(arg.slice('--noah-dir='.length).trim());
    } else if (arg.startsWith('--phivolcs-kmz=')) {
      opts.phivolcsKmz = path.resolve(arg.slice('--phivolcs-kmz='.length).trim());
    } else if (arg.startsWith('--out-dir=')) {
      opts.outDir = path.resolve(arg.slice('--out-dir='.length).trim());
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (!VALID_STEPS.includes(opts.step)) {
    throw new Error(
      `Invalid --step "${opts.step}". Expected one of: ${VALID_STEPS.join(', ')}`,
    );
  }
  return opts;
}

/**
 * Check whether an external CLI tool is available on PATH.
 * @param {keyof typeof TOOL_SPECS} name
 * @returns {boolean}
 */
function isToolInstalled(name) {
  const spec = TOOL_SPECS[name];
  const res = spawnSync(name, spec.versionArgs, { stdio: 'ignore' });
  return !(res.error && /** @type {NodeJS.ErrnoException} */ (res.error).code === 'ENOENT');
}

/**
 * Format a command and argument array cleanly for display.
 * @param {string} cmd
 * @param {string[]} args
 * @returns {string}
 */
function formatCommand(cmd, args) {
  const quoted = args.map((a) => (/[\s"']/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a));
  return [cmd, ...quoted].join(' ');
}

/**
 * Ensure a required CLI binary exists, otherwise throw a helpful install guide error.
 * @param {keyof typeof TOOL_SPECS} name
 */
function requireTool(name) {
  if (isToolInstalled(name)) return;
  const instructions = TOOL_SPECS[name].install.map((line) => `  - ${line}`).join('\n');
  throw new Error(
    `Required tool "${name}" was not found on PATH.\nInstall options:\n${instructions}`,
  );
}

/**
 * Run an external CLI command without shell interpolation.
 * @param {string} cmd
 * @param {string[]} args
 */
function runTool(cmd, args) {
  console.log(`> ${formatCommand(cmd, args)}`);
  const res = spawnSync(cmd, args, { stdio: 'inherit' });
  if (res.error) {
    throw new Error(`Failed to run ${cmd}: ${res.error.message}`);
  }
  if (res.status !== 0) {
    throw new Error(`${cmd} exited with status ${res.status}`);
  }
}

function inCamiguinBbox(lng, lat) {
  return (
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= MIN_LNG &&
    lng <= MAX_LNG &&
    lat >= MIN_LAT &&
    lat <= MAX_LAT
  );
}

function roundCoord(value) {
  return Number(value.toFixed(5));
}

function coordKey(lng, lat) {
  return `${roundCoord(lng).toFixed(5)},${roundCoord(lat).toFixed(5)}`;
}

function haversineMeters(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function computeLineLengthMeters(coords) {
  let total = 0;
  for (let i = 1; i < coords.length; i += 1) {
    total += haversineMeters(coords[i - 1], coords[i]);
  }
  return Math.max(1, Math.round(total));
}

function pointInRing(pt, ring) {
  const [x, y] = pt;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersects =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-12) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function pointInPolygonGeometry(pt, geometry) {
  if (!geometry) return false;
  if (geometry.type === 'Polygon') {
    if (!pointInRing(pt, geometry.coordinates[0])) return false;
    for (let h = 1; h < geometry.coordinates.length; h += 1) {
      if (pointInRing(pt, geometry.coordinates[h])) return false;
    }
    return true;
  }
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.some((poly) =>
      pointInPolygonGeometry(pt, { type: 'Polygon', coordinates: poly }),
    );
  }
  return false;
}

function orientation(p, q, r) {
  const val = (q[1] - p[1]) * (r[0] - q[0]) - (q[0] - p[0]) * (r[1] - q[1]);
  if (Math.abs(val) < 1e-12) return 0;
  return val > 0 ? 1 : 2;
}

function onSegment(p, q, r) {
  return (
    q[0] <= Math.max(p[0], r[0]) + 1e-12 &&
    q[0] >= Math.min(p[0], r[0]) - 1e-12 &&
    q[1] <= Math.max(p[1], r[1]) + 1e-12 &&
    q[1] >= Math.min(p[1], r[1]) - 1e-12
  );
}

function segmentsIntersect(a, b, c, d) {
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(a, c, b)) return true;
  if (o2 === 0 && onSegment(a, d, b)) return true;
  if (o3 === 0 && onSegment(c, a, d)) return true;
  if (o4 === 0 && onSegment(c, b, d)) return true;
  return false;
}

function lineIntersectsPolygonGeometry(coords, geometry) {
  if (!geometry) return false;
  for (const pt of coords) {
    if (pointInPolygonGeometry(pt, geometry)) return true;
  }
  const polygons =
    geometry.type === 'Polygon'
      ? [geometry.coordinates]
      : geometry.type === 'MultiPolygon'
        ? geometry.coordinates
        : [];
  for (const poly of polygons) {
    for (const ring of poly) {
      for (let i = 1; i < coords.length; i += 1) {
        const a = coords[i - 1];
        const b = coords[i];
        for (let j = 1; j < ring.length; j += 1) {
          if (segmentsIntersect(a, b, ring[j - 1], ring[j])) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

function loadJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function padPsgc(value) {
  if (value === undefined || value === null) return '';
  const digits = String(value).trim().replace(/\D+/g, '');
  if (!digits) return '';
  return digits.padStart(10, '0');
}

function slugifyName(name) {
  return String(name ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function extractBoundaryName(props, keys) {
  for (const key of keys) {
    const raw = props?.[key];
    if (typeof raw === 'string' && raw.trim().length > 0) {
      return raw.trim();
    }
  }
  return '';
}

function ringSignedArea(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return sum / 2;
}

function ringBbox(ring) {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
}

function ringCentroid(ring) {
  const area = ringSignedArea(ring);
  if (Math.abs(area) < 1e-12) {
    const [minX, minY, maxX, maxY] = ringBbox(ring);
    return [(minX + maxX) / 2, (minY + maxY) / 2];
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[i + 1];
    const cross = x0 * y1 - x1 * y0;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  const factor = 1 / (6 * area);
  return [cx * factor, cy * factor];
}

function largestPolygonCoords(geometry) {
  if (geometry.type === 'Polygon') return geometry.coordinates;
  let best = geometry.coordinates[0];
  let bestArea = -1;
  for (const poly of geometry.coordinates) {
    const area = Math.abs(ringSignedArea(poly[0] ?? []));
    if (area > bestArea) {
      bestArea = area;
      best = poly;
    }
  }
  return best;
}

function findInteriorPoint(polyCoords) {
  const polyGeom = { type: 'Polygon', coordinates: polyCoords };
  const outer = polyCoords[0];
  const centroid = ringCentroid(outer);
  const roundedCentroid = [roundCoord(centroid[0]), roundCoord(centroid[1])];
  if (pointInPolygonGeometry(roundedCentroid, polyGeom)) {
    return roundedCentroid;
  }

  const [minX, minY, maxX, maxY] = ringBbox(outer);
  const steps = 19;
  let bestPt = null;
  let bestSpan = -1;

  for (let s = 1; s <= steps; s += 1) {
    const y = minY + ((maxY - minY) * s) / (steps + 1);
    const xs = [];
    for (const ring of polyCoords) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (yi > y !== yj > y) {
          xs.push(((xj - xi) * (y - yi)) / (yj - yi) + xi);
        }
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const span = xs[k + 1] - xs[k];
      if (span <= bestSpan) continue;
      const candidate = [roundCoord((xs[k] + xs[k + 1]) / 2), roundCoord(y)];
      if (pointInPolygonGeometry(candidate, polyGeom)) {
        bestSpan = span;
        bestPt = candidate;
      }
    }
  }

  if (bestPt) return bestPt;
  return [roundCoord((minX + maxX) / 2), roundCoord((minY + maxY) / 2)];
}

function normalizeRing(rawRing, label) {
  if (!Array.isArray(rawRing) || rawRing.length < 3) {
    throw new Error(`${label}: polygon ring must contain at least 3 coordinates`);
  }
  const ring = [];
  for (const pos of rawRing) {
    if (!Array.isArray(pos) || pos.length < 2) {
      throw new Error(`${label}: invalid coordinate entry`);
    }
    const lng = Number(pos[0]);
    const lat = Number(pos[1]);
    if (!inCamiguinBbox(lng, lat)) {
      throw new Error(
        `${label}: coordinate [${lng}, ${lat}] is outside CAMIGUIN_BBOX [${BBOX_COMMA}]`,
      );
    }
    ring.push([roundCoord(lng), roundCoord(lat)]);
  }
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    ring.push([first[0], first[1]]);
  }
  if (ring.length < 4) {
    throw new Error(`${label}: closed polygon ring must contain at least 4 coordinates`);
  }
  return ring;
}

function normalizeBoundaryGeometry(geometry, label) {
  if (!geometry || typeof geometry !== 'object') {
    throw new Error(`${label}: missing geometry`);
  }
  if (geometry.type === 'Polygon') {
    if (!Array.isArray(geometry.coordinates) || geometry.coordinates.length === 0) {
      throw new Error(`${label}: Polygon has no rings`);
    }
    return {
      type: 'Polygon',
      coordinates: geometry.coordinates.map((ring, idx) =>
        normalizeRing(ring, `${label} ring[${idx}]`),
      ),
    };
  }
  if (geometry.type === 'MultiPolygon') {
    if (!Array.isArray(geometry.coordinates) || geometry.coordinates.length === 0) {
      throw new Error(`${label}: MultiPolygon has no polygons`);
    }
    return {
      type: 'MultiPolygon',
      coordinates: geometry.coordinates.map((poly, pIdx) => {
        if (!Array.isArray(poly) || poly.length === 0) {
          throw new Error(`${label} polygon[${pIdx}]: empty polygon`);
        }
        return poly.map((ring, rIdx) =>
          normalizeRing(ring, `${label} polygon[${pIdx}] ring[${rIdx}]`),
        );
      }),
    };
  }
  throw new Error(
    `${label}: unsupported geometry type "${String(geometry.type)}" (expected Polygon or MultiPolygon)`,
  );
}

/**
 * Normalize PSA/PSGC municipality and barangay GeoJSONs from `faeldon/philippines-json-maps`
 * into LANTAW's `BoundaryFeatureCollection`, preserving `Polygon | MultiPolygon` geometries
 * (for offshore islets such as White Island and Mantigue Island).
 */
export function normalizePsgcBoundaries(municityGeoJson, barangayGeoJsons = []) {
  if (!municityGeoJson || !Array.isArray(municityGeoJson.features)) {
    throw new Error('municityGeoJson must be a GeoJSON FeatureCollection with a features array.');
  }
  if (!Array.isArray(barangayGeoJsons)) {
    throw new Error('barangayGeoJsons must be an array of GeoJSON FeatureCollections.');
  }

  const muniNameByPsgc = new Map(Object.entries(PSGC_MUNICIPALITY_NAMES));
  const usedIds = new Set();
  const makeUniqueId = (baseId, psgcCode) => {
    if (!usedIds.has(baseId)) {
      usedIds.add(baseId);
      return baseId;
    }
    const fallback = psgcCode ? `${baseId}-${psgcCode}` : `${baseId}-${usedIds.size + 1}`;
    usedIds.add(fallback);
    return fallback;
  };

  const municipalities = [];
  for (const [idx, rawFeature] of municityGeoJson.features.entries()) {
    const props = rawFeature?.properties ?? {};
    const psgcCode = padPsgc(
      props.adm3_psgc ?? props.ADM3_PSGC ?? props.psgc_code ?? props.psgc ?? props.code,
    );
    const muniName = extractBoundaryName(props, [
      'adm3_en',
      'ADM3_EN',
      'municipality',
      'name',
      'NAME_3',
    ]);
    if (!muniName) {
      throw new Error(`municipality[${idx}]: missing municipality name property`);
    }
    if (psgcCode) {
      muniNameByPsgc.set(psgcCode, muniName);
    }
    const geometry = normalizeBoundaryGeometry(
      rawFeature.geometry,
      `municipality:${muniName}`,
    );
    const center = findInteriorPoint(largestPolygonCoords(geometry));
    const id = makeUniqueId(`muni-${slugifyName(muniName) || idx}`, psgcCode);

    municipalities.push({
      type: 'Feature',
      properties: {
        id,
        name: muniName,
        level: 'municipality',
        municipality: muniName,
        ...(psgcCode ? { psgc_code: psgcCode } : {}),
        center,
      },
      geometry,
    });
  }

  const barangays = [];
  for (const [fcIdx, fc] of barangayGeoJsons.entries()) {
    if (!fc || !Array.isArray(fc.features)) {
      throw new Error(`barangayGeoJsons[${fcIdx}] must be a GeoJSON FeatureCollection.`);
    }
    for (const [idx, rawFeature] of fc.features.entries()) {
      const props = rawFeature?.properties ?? {};
      const geoLevel =
        typeof props.geo_level === 'string' ? props.geo_level.trim().toLowerCase() : '';
      if (geoLevel && geoLevel !== 'bgy' && geoLevel !== 'barangay') {
        continue;
      }

      const psgcCode = padPsgc(
        props.adm4_psgc ?? props.ADM4_PSGC ?? props.psgc_code ?? props.psgc ?? props.code,
      );
      const muniPsgcFromProps = padPsgc(props.adm3_psgc ?? props.ADM3_PSGC);
      const derivedMuniPsgc =
        psgcCode.length === 10 ? `${psgcCode.slice(0, 7)}000` : '';
      const municipality =
        muniNameByPsgc.get(muniPsgcFromProps) ||
        muniNameByPsgc.get(derivedMuniPsgc) ||
        extractBoundaryName(props, ['adm3_en', 'ADM3_EN', 'municipality', 'NAME_3']);
      if (!municipality) {
        throw new Error(
          `barangayGeoJsons[${fcIdx}][${idx}]: unable to resolve parent municipality`,
        );
      }

      const brgyName = extractBoundaryName(props, [
        'adm4_en',
        'ADM4_EN',
        'name',
        'NAME_4',
        'barangay',
      ]);
      if (!brgyName) {
        throw new Error(
          `barangayGeoJsons[${fcIdx}][${idx}]: missing barangay name property`,
        );
      }

      const geometry = normalizeBoundaryGeometry(
        rawFeature.geometry,
        `barangay:${municipality}/${brgyName}`,
      );
      const center = findInteriorPoint(largestPolygonCoords(geometry));
      const muniSlug = slugifyName(municipality) || 'unknown';
      const brgySlug = slugifyName(brgyName) || String(idx);
      const id = makeUniqueId(`brgy-${muniSlug}-${brgySlug}`, psgcCode);

      barangays.push({
        type: 'Feature',
        properties: {
          id,
          name: brgyName,
          level: 'barangay',
          municipality,
          ...(psgcCode ? { psgc_code: psgcCode } : {}),
          center,
        },
        geometry,
      });
    }
  }

  const sortByPsgcThenId = (a, b) => {
    const codeA = a.properties.psgc_code ?? '';
    const codeB = b.properties.psgc_code ?? '';
    if (codeA !== codeB) return codeA.localeCompare(codeB);
    return a.properties.id.localeCompare(b.properties.id);
  };
  municipalities.sort(sortByPsgcThenId);
  barangays.sort(sortByPsgcThenId);

  return {
    type: 'FeatureCollection',
    features: [...municipalities, ...barangays],
  };
}

function buildOverpassQuery() {
  const bbox = `${MIN_LAT},${MIN_LNG},${MAX_LAT},${MAX_LNG}`;
  return `[out:json][timeout:60];
(
  node["amenity"~"^(hospital|clinic|school|townhall|community_centre|ferry_terminal)$"](${bbox});
  way["amenity"~"^(hospital|clinic|school|townhall|community_centre|ferry_terminal)$"](${bbox});
  node["aeroway"="aerodrome"](${bbox});
  way["aeroway"="aerodrome"](${bbox});
  node["man_made"="pier"](${bbox});
  way["man_made"="pier"](${bbox});
  node["tourism"="attraction"](${bbox});
  node["historic"](${bbox});
  way["historic"](${bbox});
  way["highway"~"^(trunk|primary|secondary|tertiary|unclassified|residential)$"](${bbox});
);
out body center geom;`;
}

function mapOsmPoiCategory(tags = {}) {
  if (tags.amenity === 'hospital' || tags.amenity === 'clinic') return 'hospital';
  if (tags.amenity === 'school') return 'school';
  if (tags.amenity === 'townhall' || tags.amenity === 'community_centre') {
    return 'barangay_hall';
  }
  if (tags.aeroway === 'aerodrome') return 'airport';
  if (tags.amenity === 'ferry_terminal' || tags.man_made === 'pier') return 'port';
  if (tags.tourism === 'attraction' || tags.historic) return 'landmark';
  return null;
}

function minDistanceMetersToGeometry(lng, lat, geometry) {
  if (!geometry) return Number.POSITIVE_INFINITY;
  const polys =
    geometry.type === 'Polygon'
      ? [geometry.coordinates]
      : geometry.type === 'MultiPolygon'
        ? geometry.coordinates
        : [];
  let minDist = Number.POSITIVE_INFINITY;
  for (const poly of polys) {
    for (const ring of poly) {
      for (const pos of ring) {
        const d = haversineMeters([lng, lat], pos);
        if (d < minDist) minDist = d;
      }
    }
  }
  return minDist;
}

function resolveAdminLocation(lng, lat, boundariesFc) {
  if (!boundariesFc || !Array.isArray(boundariesFc.features)) {
    return { municipality: 'Unknown', barangay: 'Unassigned' };
  }
  let municipality = 'Unknown';
  let barangay = 'Unassigned';
  for (const feature of boundariesFc.features) {
    if (!pointInPolygonGeometry([lng, lat], feature.geometry)) continue;
    if (feature.properties?.level === 'barangay') {
      barangay = feature.properties.name || barangay;
      municipality = feature.properties.municipality || municipality;
    } else if (feature.properties?.level === 'municipality' && municipality === 'Unknown') {
      municipality = feature.properties.name || municipality;
    }
  }

  // Fallback for coastal piers/ports extending slightly past simplified medres shorelines.
  if (barangay === 'Unassigned' || municipality === 'Unknown') {
    const MAX_SNAP_M = 1500;
    let bestBrgy = null;
    let bestBrgyDist = MAX_SNAP_M;
    let bestMuni = null;
    let bestMuniDist = MAX_SNAP_M;

    for (const feature of boundariesFc.features) {
      const dist = minDistanceMetersToGeometry(lng, lat, feature.geometry);
      if (feature.properties?.level === 'barangay' && dist <= bestBrgyDist) {
        bestBrgyDist = dist;
        bestBrgy = feature;
      } else if (feature.properties?.level === 'municipality' && dist <= bestMuniDist) {
        bestMuniDist = dist;
        bestMuni = feature;
      }
    }

    if (barangay === 'Unassigned' && bestBrgy) {
      barangay = bestBrgy.properties.name || barangay;
      if (municipality === 'Unknown') {
        municipality = bestBrgy.properties.municipality || municipality;
      }
    }
    if (municipality === 'Unknown' && bestMuni) {
      municipality = bestMuni.properties.name || municipality;
    }
  }

  return { municipality, barangay };
}

export function normalizeOsmResponse(data, boundariesFc, hazardsFc) {
  const elements = Array.isArray(data?.elements) ? data.elements : [];
  const pois = [];
  const seenPoiKeys = new Set();

  for (const el of elements) {
    const category = mapOsmPoiCategory(el.tags);
    if (!category) continue;
    let lng = el.lon ?? el.center?.lon;
    let lat = el.lat ?? el.center?.lat;
    if ((lng === undefined || lat === undefined) && el.bounds) {
      lng = (Number(el.bounds.minlon) + Number(el.bounds.maxlon)) / 2;
      lat = (Number(el.bounds.minlat) + Number(el.bounds.maxlat)) / 2;
    }
    if (
      (lng === undefined || lat === undefined) &&
      Array.isArray(el.geometry) &&
      el.geometry.length > 0
    ) {
      let sumLon = 0;
      let sumLat = 0;
      let count = 0;
      for (const pt of el.geometry) {
        if (Number.isFinite(pt?.lon) && Number.isFinite(pt?.lat)) {
          sumLon += pt.lon;
          sumLat += pt.lat;
          count += 1;
        }
      }
      if (count > 0) {
        lng = sumLon / count;
        lat = sumLat / count;
      }
    }
    if (!inCamiguinBbox(lng, lat)) continue;
    const name = el.tags?.name?.trim();
    if (!name) continue;

    const roundedLng = roundCoord(lng);
    const roundedLat = roundCoord(lat);
    const dedupeKey =
      el.type && el.id !== undefined && el.id !== null
        ? `${el.type}-${el.id}`
        : `${category}:${name.toLowerCase()}:${roundedLat.toFixed(4)},${roundedLng.toFixed(4)}`;
    if (seenPoiKeys.has(dedupeKey)) continue;
    seenPoiKeys.add(dedupeKey);

    const { municipality, barangay } = resolveAdminLocation(
      roundedLng,
      roundedLat,
      boundariesFc,
    );

    pois.push({
      type: 'Feature',
      properties: {
        id: `osm-${el.type}-${el.id}`,
        name,
        category,
        municipality,
        barangay,
        verification_status: 'osm_unverified',
        notes: `Extracted from OpenStreetMap (${el.type}/${el.id}). Verify official status with Camiguin PDRRMO/MDRRMO.`,
      },
      geometry: {
        type: 'Point',
        coordinates: [roundedLng, roundedLat],
      },
    });
  }

  // Split each drivable highway way into contiguous in-bbox runs with consecutive duplicates removed.
  const highwayWays = elements.filter(
    (el) =>
      el.type === 'way' &&
      DRIVABLE_HIGHWAY_CLASSES.has(el.tags?.highway) &&
      Array.isArray(el.geometry) &&
      el.geometry.length >= 2,
  );
  const preparedWays = [];
  const nodeCounts = new Map();

  for (const way of highwayWays) {
    const runs = [];
    let currentRun = [];
    for (const pt of way.geometry) {
      if (!inCamiguinBbox(pt.lon, pt.lat)) {
        if (currentRun.length >= 2) runs.push(currentRun);
        currentRun = [];
        continue;
      }
      const rounded = [roundCoord(pt.lon), roundCoord(pt.lat)];
      const prev = currentRun[currentRun.length - 1];
      if (prev && coordKey(prev[0], prev[1]) === coordKey(rounded[0], rounded[1])) {
        continue;
      }
      currentRun.push(rounded);
    }
    if (currentRun.length >= 2) runs.push(currentRun);
    if (runs.length === 0) continue;

    for (const run of runs) {
      for (const coord of run) {
        const key = coordKey(coord[0], coord[1]);
        nodeCounts.set(key, (nodeCounts.get(key) ?? 0) + 1);
      }
    }
    preparedWays.push({ way, runs });
  }

  const hazardFeatures = Array.isArray(hazardsFc?.features) ? hazardsFc.features : [];
  const roads = [];

  for (const { way, runs } of preparedWays) {
    const highwayClass = way.tags.highway;
    const rawName = way.tags.name?.trim() || `Camiguin Road (${highwayClass})`;
    const isCircumferential =
      highwayClass === 'trunk' ||
      highwayClass === 'primary' ||
      /circumferential|national highway/i.test(rawName);

    let segIdx = 0;
    for (const snapped of runs) {
      let segStart = 0;
      for (let i = 1; i < snapped.length; i += 1) {
        const key = coordKey(snapped[i][0], snapped[i][1]);
        const isSharedJunction = (nodeCounts.get(key) ?? 0) > 1;
        const isEnd = i === snapped.length - 1;
        if (!isSharedJunction && !isEnd) continue;

        const coords = snapped.slice(segStart, i + 1);
        segStart = i;
        if (coords.length < 2) continue;
        if (
          coordKey(coords[0][0], coords[0][1]) ===
            coordKey(coords[coords.length - 1][0], coords[coords.length - 1][1]) &&
          coords.length === 2
        ) {
          continue;
        }

        const hazards = [
          ...new Set(
            hazardFeatures
              .filter(
                (h) =>
                  h.properties?.hazard_category &&
                  lineIntersectsPolygonGeometry(coords, h.geometry),
              )
              .map((h) => h.properties.hazard_category),
          ),
        ].sort();

        roads.push({
          type: 'Feature',
          properties: {
            edge_id: `osm-way-${way.id}-${segIdx}`,
            name: rawName,
            highway_class: highwayClass,
            is_circumferential: isCircumferential,
            length_m: computeLineLengthMeters(coords),
            hazards,
          },
          geometry: {
            type: 'LineString',
            coordinates: coords,
          },
        });
        segIdx += 1;
      }
    }
  }

  return {
    poiCollection: { type: 'FeatureCollection', features: pois },
    roadCollection: { type: 'FeatureCollection', features: roads },
  };
}

function severityLabelFromLevel(level) {
  if (level === 4) return 'Very High';
  if (level === 3) return 'High';
  if (level === 2) return 'Moderate';
  return 'Low';
}

function extractPropertyValuesText(props) {
  if (!props || typeof props !== 'object') return '';
  const values = [];
  const stack = Object.values(props);
  while (stack.length > 0) {
    const value = stack.pop();
    if (typeof value === 'string' || typeof value === 'number') {
      values.push(String(value));
    } else if (Array.isArray(value)) {
      for (const item of value) stack.push(item);
    } else if (value && typeof value === 'object') {
      for (const nested of Object.values(value)) stack.push(nested);
    }
  }
  return values.join(' ').toLowerCase();
}

const RE_SURGE = /(?:^|[^a-z0-9])(storm[\s_-]?surge|surge|ssa)(?:$|[^a-z0-9])/i;
const RE_LANDSLIDE = /(?:^|[^a-z0-9])(landslide|slope|lnd)(?:$|[^a-z0-9])/i;
const RE_100YR = /(?:^|[^a-z0-9])100[\s_-]?(?:yr|year)(?:$|[^a-z0-9])/i;
const RE_25YR = /(?:^|[^a-z0-9])25[\s_-]?(?:yr|year)(?:$|[^a-z0-9])/i;
const RE_5YR = /(?:^|[^a-z0-9])5[\s_-]?(?:yr|year)(?:$|[^a-z0-9])/i;
const RE_VERY_HIGH = /(?:^|[^a-z0-9])(very[\s_-]+high|ssa[\s_-]*4|pdz|permanent[\s_-]+danger[\s_-]+zone)(?:$|[^a-z0-9])/i;
const RE_HIGH = /(?:^|[^a-z0-9])(high|ssa[\s_-]*3)(?:$|[^a-z0-9])/i;
const RE_MODERATE = /(?:^|[^a-z0-9])(moderate|medium|ssa[\s_-]*2)(?:$|[^a-z0-9])/i;
const RE_LOW = /(?:^|[^a-z0-9])(low|ssa[\s_-]*1)(?:$|[^a-z0-9])/i;
const RE_PYROCLASTIC = /(?:^|[^a-z0-9])(pyroclastic(?:[\s_-]+density[\s_-]+current|[\s_-]+flow)?|pdc)(?:$|[^a-z0-9])/i;
const RE_LAVA = /(?:^|[^a-z0-9])lava(?:[\s_-]+flow)?(?:$|[^a-z0-9])/i;
const RE_LAHAR = /(?:^|[^a-z0-9])lahar(?:$|[^a-z0-9])/i;
const RE_BALLISTIC = /(?:^|[^a-z0-9])ballistic(?:[\s_-]+projectile)?(?:$|[^a-z0-9])/i;
const RE_TEPHRA = /(?:^|[^a-z0-9])(tephra|ash(?:fall)?)(?:$|[^a-z0-9])/i;

const SUBTYPE_DEFAULT_SEVERITY = {
  pyroclastic_density_current: 4,
  pyroclastic_flow: 4,
  lava_flow: 4,
  ballistic_projectile: 4,
  ssa_4: 4,
  lahar: 3,
  flood_100yr: 3,
  ssa_3: 3,
  flood_25yr: 2,
  tephra_fall: 2,
  ssa_2: 2,
  flood_5yr: 1,
  ssa_1: 1,
};

export function inferSeverityLevel(props = {}, context = {}) {
  const safeProps = props && typeof props === 'object' ? props : {};
  const numericCandidates = [
    safeProps.Var,
    safeProps.VAR,
    safeProps.SSA,
    safeProps.LEVEL,
    safeProps.severity_level,
    safeProps.HAZ_CODE,
  ];
  for (const raw of numericCandidates) {
    if (typeof raw !== 'number' && (typeof raw !== 'string' || raw.trim() === '')) {
      continue;
    }
    const n = Number(raw);
    if (Number.isInteger(n) && n >= 1 && n <= 4) return n;
  }

  const valuesText = extractPropertyValuesText(safeProps);
  if (RE_VERY_HIGH.test(valuesText)) return 4;
  if (RE_HIGH.test(valuesText) || RE_100YR.test(valuesText)) return 3;
  if (RE_MODERATE.test(valuesText) || RE_25YR.test(valuesText)) return 2;
  if (RE_LOW.test(valuesText) || RE_5YR.test(valuesText)) return 1;

  if (context?.subType && context.subType in SUBTYPE_DEFAULT_SEVERITY) {
    return SUBTYPE_DEFAULT_SEVERITY[context.subType];
  }
  if (
    RE_PYROCLASTIC.test(valuesText) ||
    RE_LAVA.test(valuesText) ||
    RE_BALLISTIC.test(valuesText)
  ) {
    return 4;
  }
  if (RE_LAHAR.test(valuesText)) return 3;
  if (RE_TEPHRA.test(valuesText)) return 2;
  return 1;
}

export function inferNoahCategory(filePath, props = {}) {
  const normalizedPath = String(filePath ?? '').replace(/\\/g, '/').toLowerCase();
  const valuesText = extractPropertyValuesText(props);
  const haystack = `${normalizedPath} ${valuesText}`;

  if (RE_SURGE.test(haystack)) {
    const level = inferSeverityLevel(props, { category: 'storm_surge' });
    return { category: 'storm_surge', subType: `ssa_${level}`, level };
  }
  if (RE_LANDSLIDE.test(haystack)) {
    const level = inferSeverityLevel(props, { category: 'landslide' });
    return {
      category: 'landslide',
      subType: `landslide_${severityLabelFromLevel(level).toLowerCase().replace(/\s+/g, '_')}`,
      level,
    };
  }

  let subType = 'flood_25yr';
  if (RE_100YR.test(haystack)) {
    subType = 'flood_100yr';
  } else if (RE_5YR.test(haystack)) {
    subType = 'flood_5yr';
  } else if (RE_25YR.test(haystack)) {
    subType = 'flood_25yr';
  }
  const level = inferSeverityLevel(props, { category: 'flood', subType });
  return { category: 'flood', subType, level };
}

export function inferVolcanicSubType(props = {}, layerName = '') {
  const haystack = `${String(layerName ?? '').toLowerCase()} ${extractPropertyValuesText(props)}`;
  if (RE_PYROCLASTIC.test(haystack)) return 'pyroclastic_density_current';
  if (RE_LAVA.test(haystack)) return 'lava_flow';
  if (RE_LAHAR.test(haystack)) return 'lahar';
  if (RE_BALLISTIC.test(haystack)) return 'ballistic_projectile';
  if (RE_TEPHRA.test(haystack)) return 'tephra_fall';
  return 'volcanic_hazard';
}

export function parseOgrinfoLayers(stdout) {
  const layers = [];
  const seen = new Set();
  for (const line of String(stdout ?? '').split(/\r?\n/)) {
    const match = line.match(/^\s*\d+:\s*(.+?)(?:\s+\([^()]+\))?\s*$/);
    if (!match) continue;
    const name = match[1].trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    layers.push(name);
  }
  return layers;
}

function filterPositionsInBbox(geometry) {
  const stack = [geometry?.coordinates];
  let found = false;
  while (stack.length > 0) {
    const item = stack.pop();
    if (!Array.isArray(item)) continue;
    if (item.length >= 2 && typeof item[0] === 'number' && typeof item[1] === 'number') {
      if (!inCamiguinBbox(item[0], item[1])) return false;
      found = true;
    } else {
      for (const child of item) stack.push(child);
    }
  }
  return found;
}

function listHazardVectorFiles(dir) {
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...listHazardVectorFiles(abs));
    } else if (/\.(shp|geojson|gpkg)$/i.test(entry.name)) {
      found.push(abs);
    }
  }
  return found.sort();
}

function runTippecanoeForHazards(hazardsGeoJsonPath, outDir) {
  const outPmtiles = path.join(outDir, 'camiguin-hazards.pmtiles');
  if (!isToolInstalled('tippecanoe')) {
    console.warn(
      'Skipping camiguin-hazards.pmtiles generation because "tippecanoe" is not installed.',
    );
    return null;
  }
  runTool('tippecanoe', [
    '-o',
    outPmtiles,
    '--force',
    '--layer=hazards',
    '--minimum-zoom=9',
    '--maximum-zoom=14',
    '--drop-densest-as-needed',
    hazardsGeoJsonPath,
  ]);
  return outPmtiles;
}

export function updateDatasetManifest(outDir, options = {}) {
  const manifestPath = path.join(outDir, 'dataset-manifest.json');
  const existing = loadJsonIfExists(manifestPath) ?? {
    generatedAt: new Date().toISOString(),
    datasetMode: 'dev_fixture',
    categories: {},
    files: {},
  };

  const hazardsPath = path.join(outDir, 'camiguin-hazards-query.geojson');
  const hazardsFc = loadJsonIfExists(hazardsPath);
  const features = Array.isArray(hazardsFc?.features) ? hazardsFc.features : [];
  const refreshedSet = new Set(options.refreshedCategories ?? []);

  const nextCategories = { ...(existing.categories ?? {}) };
  for (const cat of HAZARD_CATEGORIES) {
    const matching = features.filter((f) => f.properties?.hazard_category === cat);
    if (matching.length === 0) {
      nextCategories[cat] = {
        status: 'unavailable',
        agencies: [],
        note: `No ${cat} polygons present in camiguin-hazards-query.geojson.`,
      };
      continue;
    }
    const agencies = [
      ...new Set(matching.map((f) => f.properties?.source_agency).filter(Boolean)),
    ];
    const maxYear = Math.max(
      ...matching
        .map((f) => Number(f.properties?.reference_year))
        .filter((y) => Number.isFinite(y) && y > 1900),
    );
    const priorCategory = existing.categories?.[cat] ?? {};
    const wasRefreshed = refreshedSet.has(cat);
    const note = wasRefreshed
      ? `Normalized ${cat} polygons from ${agencies.join(', ')}.`
      : typeof priorCategory.note === 'string' && priorCategory.note.length > 0
        ? priorCategory.note
        : `Loaded ${cat} polygons from ${agencies.join(', ')}.`;

    nextCategories[cat] = {
      status: 'available',
      agencies,
      referenceYear: Number.isFinite(maxYear) ? maxYear : new Date().getUTCFullYear(),
      note,
    };
  }

  const hasFixtureNote = HAZARD_CATEGORIES.some((cat) =>
    /dev\s+fixture/i.test(String(nextCategories[cat]?.note ?? '')),
  );
  const allCategoriesRefreshed = HAZARD_CATEGORIES.every((cat) =>
    refreshedSet.has(cat),
  );

  let nextDatasetMode = existing.datasetMode || 'dev_fixture';
  if (hasFixtureNote) {
    nextDatasetMode = 'dev_fixture';
  } else if (allCategoriesRefreshed || options.markOfficial) {
    nextDatasetMode = 'official_extract';
  }

  const nextFiles = { ...(existing.files ?? {}), ...(options.fileUpdates ?? {}) };
  const updated = {
    generatedAt: new Date().toISOString(),
    datasetMode: nextDatasetMode,
    categories: nextCategories,
    files: nextFiles,
  };
  fs.writeFileSync(manifestPath, `${JSON.stringify(updated, null, 2)}\n`, 'utf8');
  console.log(`Updated manifest: ${manifestPath}`);
}

async function fetchJsonOrThrow(url, label) {
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'LANTAW-Camiguin-GIS-Pipeline/0.1',
    },
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) {
    throw new Error(`${label} request failed (${url}): ${response.status} ${response.statusText}`);
  }
  return response.json();
}

async function runBoundariesStep(opts, fileUpdates) {
  console.log('\n[step: boundaries] PSA/PSGC (faeldon/philippines-json-maps) -> camiguin-boundaries.geojson');
  const outPath = path.join(opts.outDir, 'camiguin-boundaries.geojson');
  const barangayUrls = CAMIGUIN_MUNICIPALITY_PSGC.map(psgcBarangayUrl);

  if (opts.dryRun) {
    console.log(`  [dry-run] GET ${PSGC_MUNICITIES_URL}`);
    for (const url of barangayUrls) {
      console.log(`  [dry-run] GET ${url}`);
    }
    console.log(`  [dry-run] Normalize 5 municipalities + 58 barangays (Polygon | MultiPolygon) inside CAMIGUIN_BBOX -> ${outPath}`);
    console.log('  [dry-run] Register manifest files.boundaries -> /data/camiguin-boundaries.geojson');
    return;
  }

  console.log(`Fetching Camiguin municipalities from ${PSGC_MUNICITIES_URL}...`);
  const municityFc = await fetchJsonOrThrow(PSGC_MUNICITIES_URL, 'PSGC municipalities');
  const barangayFcs = [];
  for (const psgcCode of CAMIGUIN_MUNICIPALITY_PSGC) {
    const url = psgcBarangayUrl(psgcCode);
    console.log(`Fetching barangays for ${PSGC_MUNICIPALITY_NAMES[psgcCode]} (${psgcCode})...`);
    barangayFcs.push(await fetchJsonOrThrow(url, `PSGC barangays (${psgcCode})`));
  }

  const normalized = normalizePsgcBoundaries(municityFc, barangayFcs);
  const muniCount = normalized.features.filter((f) => f.properties.level === 'municipality').length;
  const brgyCount = normalized.features.filter((f) => f.properties.level === 'barangay').length;
  if (muniCount !== 5) {
    throw new Error(`Expected 5 Camiguin municipalities, got ${muniCount}.`);
  }
  if (brgyCount !== 58) {
    throw new Error(`Expected 58 Camiguin PSA/PSGC barangays, got ${brgyCount}.`);
  }

  fs.writeFileSync(outPath, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8');
  console.log(`  Wrote ${muniCount} municipalities and ${brgyCount} barangays -> ${outPath}`);
  fileUpdates.boundaries = {
    path: '/data/camiguin-boundaries.geojson',
    description: `${muniCount} Camiguin municipalities and ${brgyCount} official PSA/PSGC barangays (faeldon/philippines-json-maps medres).`,
  };
}

async function runTerrainStep(opts, fileUpdates) {
  console.log('\n[step: terrain] Mapterhorn DEM -> camiguin-terrain.pmtiles');
  const outPath = path.join(opts.outDir, 'camiguin-terrain.pmtiles');
  const args = [
    'extract',
    MAPTERHORN_PLANET_URL,
    outPath,
    `--bbox=${BBOX_COMMA}`,
    '--maxzoom=12',
  ];
  if (opts.dryRun) {
    console.log(`  [dry-run] ${formatCommand('pmtiles', args)}`);
    console.log(`  [dry-run] Register manifest files.terrain -> /data/camiguin-terrain.pmtiles`);
    return;
  }
  requireTool('pmtiles');
  runTool('pmtiles', args);
  fileUpdates.terrain = {
    path: '/data/camiguin-terrain.pmtiles',
    description: 'Camiguin Terrarium DEM extracted from Mapterhorn planet PMTiles (maxzoom 12).',
  };
}

async function runBaseStep(opts, fileUpdates) {
  console.log('\n[step: base] Protomaps vector basemap -> camiguin-base.pmtiles');
  const outPath = path.join(opts.outDir, 'camiguin-base.pmtiles');
  const sourceUrl = opts.protomapsUrl || '<protomaps-planet-url>';
  const args = [
    'extract',
    sourceUrl,
    outPath,
    `--bbox=${BBOX_COMMA}`,
    '--maxzoom=14',
  ];
  if (opts.dryRun) {
    console.log(`  [dry-run] ${formatCommand('pmtiles', args)}`);
    if (!opts.protomapsUrl) {
      console.log(
        '  [dry-run] Note: pass --protomaps-url=https://build.protomaps.com/<YYYYMMDD>.pmtiles when executing.',
      );
    }
    console.log(`  [dry-run] Register manifest files.basemap -> /data/camiguin-base.pmtiles`);
    return;
  }
  if (!opts.protomapsUrl) {
    throw new Error(
      'Step "base" requires --protomaps-url=<url> (e.g. latest daily build from https://maps.protomaps.com/builds/).',
    );
  }
  requireTool('pmtiles');
  runTool('pmtiles', args);
  fileUpdates.basemap = {
    path: '/data/camiguin-base.pmtiles',
    description: 'Camiguin vector basemap extracted from Protomaps planet PMTiles (maxzoom 14).',
  };
}

async function fetchOverpassJson(query, label, timeoutMs = 60000) {
  let lastError = null;
  for (const endpoint of OVERPASS_MIRROR_URLS) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'LANTAW-Camiguin-GIS-Pipeline/0.1',
        },
        body: new URLSearchParams({ data: query }).toString(),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        lastError = new Error(
          `${label} failed (${endpoint}): ${response.status} ${response.statusText}`,
        );
        console.warn(`  ${lastError.message} — trying next mirror...`);
        continue;
      }
      const data = await response.json();
      if (typeof data?.remark === 'string' && data.remark.trim().length > 0) {
        if (/error|timed? out|out of memory|abort|limit/i.test(data.remark)) {
          lastError = new Error(`Overpass API returned error remark (${endpoint}): ${data.remark}`);
          console.warn(`  ${lastError.message} — trying next mirror...`);
          continue;
        }
        console.warn(`  Overpass remark: ${data.remark}`);
      }
      if (!Array.isArray(data?.elements)) {
        lastError = new Error(`${label} response (${endpoint}) is missing an elements array.`);
        continue;
      }
      return data;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      console.warn(`  ${label} error (${endpoint}): ${lastError.message} — trying next mirror...`);
    }
  }
  throw lastError ?? new Error(`${label} failed across all Overpass mirrors.`);
}

async function runOsmStep(opts, fileUpdates) {
  console.log('\n[step: osm] OpenStreetMap Overpass -> camiguin-poi.geojson + camiguin-roads.geojson');
  const poiOut = path.join(opts.outDir, 'camiguin-poi.geojson');
  const roadsOut = path.join(opts.outDir, 'camiguin-roads.geojson');
  if (opts.dryRun) {
    console.log(`  [dry-run] POST ${OVERPASS_API_URL} (bbox south,west,north,east = ${MIN_LAT},${MIN_LNG},${MAX_LAT},${MAX_LNG})`);
    console.log(`  [dry-run] Normalize POIs -> ${poiOut} (all tagged verification_status: "osm_unverified")`);
    console.log(`  [dry-run] Snap road graph & tag hazard intersections -> ${roadsOut}`);
    return;
  }

  const query = buildOverpassQuery();
  console.log(`Fetching Overpass API data for Camiguin bbox [${BBOX_COMMA}]...`);
  const data = await fetchOverpassJson(query, 'Overpass API request', 60000);
  const boundariesFc = loadJsonIfExists(path.join(opts.outDir, 'camiguin-boundaries.geojson'));
  const hazardsFc = loadJsonIfExists(path.join(opts.outDir, 'camiguin-hazards-query.geojson'));
  const { poiCollection, roadCollection } = normalizeOsmResponse(data, boundariesFc, hazardsFc);

  if (poiCollection.features.length === 0) {
    throw new Error('Overpass API returned 0 normalized POIs inside CAMIGUIN_BBOX.');
  }
  if (roadCollection.features.length === 0) {
    throw new Error('Overpass API returned 0 normalized road edges inside CAMIGUIN_BBOX.');
  }

  fs.writeFileSync(poiOut, `${JSON.stringify(poiCollection, null, 2)}\n`, 'utf8');
  fs.writeFileSync(roadsOut, `${JSON.stringify(roadCollection, null, 2)}\n`, 'utf8');
  console.log(`  Wrote ${poiCollection.features.length} POIs -> ${poiOut}`);
  console.log(`  Wrote ${roadCollection.features.length} road edges -> ${roadsOut}`);
  fileUpdates.poi = {
    path: '/data/camiguin-poi.geojson',
    description: 'OSM-extracted hospitals, schools, halls, ports, airport, and landmarks (osm_unverified).',
  };
  fileUpdates.roads = {
    path: '/data/camiguin-roads.geojson',
    description: 'OSM-extracted snapped Camiguin road network with hazard intersection tags.',
  };
}

function buildOverpassBuildingsQuery() {
  const bbox = `${MIN_LAT},${MIN_LNG},${MAX_LAT},${MAX_LNG}`;
  return `[out:json][timeout:90];
(
  way["building"](${bbox});
);
out body geom;`;
}

const BUILDING_DEFAULT_HEIGHT_M = Object.freeze({
  church: 12,
  cathedral: 12,
  hospital: 10.5,
  apartments: 10.5,
  hotel: 9.6,
  college: 9.6,
  university: 9.6,
  school: 7.5,
  commercial: 7.5,
  retail: 7.5,
  office: 7.5,
  public: 7.5,
  civic: 7.5,
  government: 7.5,
  industrial: 7.5,
  warehouse: 7.5,
  chapel: 7.5,
  house: 5.5,
  residential: 5.5,
  detached: 5.5,
  bungalow: 5.5,
  semidetached_house: 5.5,
  terrace: 5.5,
  shed: 4.5,
  hut: 4.5,
  roof: 4.5,
  garage: 4.5,
  garages: 4.5,
  kiosk: 4.5,
  barn: 4.5,
  greenhouse: 4.5,
});

function computeBuildingHeightMeters(tags = {}) {
  const rawLevels = tags['building:levels'];
  if (rawLevels !== undefined && rawLevels !== null && String(rawLevels).trim() !== '') {
    const parsedLevels = Number(String(rawLevels).trim());
    if (Number.isFinite(parsedLevels) && parsedLevels > 0) {
      return {
        levels: parsedLevels,
        heightM: Number(Math.min(60, Math.max(3, parsedLevels * 3.2)).toFixed(1)),
      };
    }
  }
  const typeKey = String(tags.building ?? '').trim().toLowerCase();
  const fallback =
    typeKey in BUILDING_DEFAULT_HEIGHT_M ? BUILDING_DEFAULT_HEIGHT_M[typeKey] : 5.0;
  return {
    levels: null,
    heightM: fallback,
  };
}

/**
 * Normalize OpenStreetMap Overpass `way["building"]` elements into compact GeoJSON polygons
 * strictly inside `CAMIGUIN_BBOX` with estimated `height_m` for MapLibre 3D fill-extrusion.
 */
export function normalizeOsmBuildingsResponse(data) {
  const elements = Array.isArray(data?.elements) ? data.elements : [];
  const features = [];
  const seenIds = new Set();

  for (const el of elements) {
    if (el?.type !== 'way') continue;
    const rawBuilding = typeof el.tags?.building === 'string' ? el.tags.building.trim() : '';
    if (!rawBuilding || rawBuilding.toLowerCase() === 'no') continue;
    if (!Array.isArray(el.geometry) || el.geometry.length < 3) continue;

    if (el.id !== undefined && el.id !== null) {
      const dedupeKey = `way-${el.id}`;
      if (seenIds.has(dedupeKey)) continue;
      seenIds.add(dedupeKey);
    }

    const ring = [];
    let allInBounds = true;
    for (const pt of el.geometry) {
      if (!inCamiguinBbox(pt?.lon, pt?.lat)) {
        allInBounds = false;
        break;
      }
      const rounded = [roundCoord(pt.lon), roundCoord(pt.lat)];
      const prev = ring[ring.length - 1];
      if (prev && prev[0] === rounded[0] && prev[1] === rounded[1]) continue;
      ring.push(rounded);
    }
    if (!allInBounds || ring.length < 3) continue;

    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      ring.push([first[0], first[1]]);
    }
    if (ring.length < 4) continue;

    const { levels, heightM } = computeBuildingHeightMeters(el.tags);
    const trimmedName = typeof el.tags?.name === 'string' ? el.tags.name.trim() : '';

    features.push({
      type: 'Feature',
      properties: {
        id: `osm-way-${el.id}`,
        ...(trimmedName ? { name: trimmedName } : {}),
        building_type: rawBuilding,
        ...(levels !== null ? { levels } : {}),
        height_m: heightM,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [ring],
      },
    });
  }

  return {
    type: 'FeatureCollection',
    features,
  };
}

async function runBuildingsStep(opts, fileUpdates) {
  console.log('\n[step: buildings] OpenStreetMap Overpass -> camiguin-buildings.geojson');
  const outPath = path.join(opts.outDir, 'camiguin-buildings.geojson');
  if (opts.dryRun) {
    console.log(`  [dry-run] POST ${OVERPASS_API_URL} way["building"] (bbox south,west,north,east = ${MIN_LAT},${MIN_LNG},${MAX_LAT},${MAX_LNG})`);
    console.log(`  [dry-run] Compute height_m (building:levels * 3.2 or 4.5-12m default by type) -> ${outPath} (compact JSON)`);
    console.log('  [dry-run] Register manifest files.buildings -> /data/camiguin-buildings.geojson');
    return;
  }

  const query = buildOverpassBuildingsQuery();
  console.log(`Fetching Overpass API building footprints for Camiguin bbox [${BBOX_COMMA}]...`);
  const data = await fetchOverpassJson(query, 'Overpass API buildings request', 90000);

  const buildingsFc = normalizeOsmBuildingsResponse(data);
  if (buildingsFc.features.length === 0) {
    throw new Error('Overpass API returned 0 normalized building footprints inside CAMIGUIN_BBOX.');
  }

  fs.writeFileSync(outPath, JSON.stringify(buildingsFc), 'utf8');
  console.log(`  Wrote ${buildingsFc.features.length} building footprints -> ${outPath}`);
  fileUpdates.buildings = {
    path: '/data/camiguin-buildings.geojson',
    description: 'OSM-extracted Camiguin building footprints with estimated height_m for 3D extrusion.',
  };
}

async function runNoahStep(opts, fileUpdates) {
  console.log('\n[step: noah] UP NOAH (BetterGovPH mirror) -> normalized hazards');
  const hazardsOut = path.join(opts.outDir, 'camiguin-hazards-query.geojson');
  const hazardsPmtiles = path.join(opts.outDir, 'camiguin-hazards.pmtiles');
  const noahDir = opts.noahDir || '<noah-dir>';

  if (opts.dryRun) {
    console.log(`  [dry-run] Source mirror: ${NOAH_HF_DATASET_URL}`);
    console.log(
      `  [dry-run] ${formatCommand('ogr2ogr', ['-f', 'GeoJSON', '-t_srs', 'EPSG:4326', '-clipsrc', String(MIN_LNG), String(MIN_LAT), String(MAX_LNG), String(MAX_LAT), '-simplify', '0.0001', '<tmp-noah.geojson>', path.join(noahDir, '<layer>.shp')])}`,
    );
    console.log(
      `  [dry-run] Normalize features to HazardProperties (source_agency: "UP NOAH") -> ${hazardsOut}`,
    );
    console.log(
      `  [dry-run] Register manifest files.hazardsQuery -> /data/camiguin-hazards-query.geojson`,
    );
    console.log(
      `  [dry-run] ${formatCommand('tippecanoe', ['-o', hazardsPmtiles, '--force', '--layer=hazards', '--minimum-zoom=9', '--maximum-zoom=14', '--drop-densest-as-needed', hazardsOut])}`,
    );
    return [];
  }

  if (!opts.noahDir || !fs.existsSync(opts.noahDir) || !fs.statSync(opts.noahDir).isDirectory()) {
    throw new Error(
      `Step "noah" requires --noah-dir=<dir> pointing to downloaded UP NOAH files from ${NOAH_HF_DATASET_URL}.`,
    );
  }
  requireTool('ogr2ogr');

  const inputFiles = listHazardVectorFiles(opts.noahDir);
  if (inputFiles.length === 0) {
    throw new Error(`No .shp, .geojson, or .gpkg files found in ${opts.noahDir}`);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lantaw-noah-'));
  const normalized = [];
  const defaultYear = new Date().getUTCFullYear();
  try {
    for (const [idx, inputFile] of inputFiles.entries()) {
      const tmpOut = path.join(tmpDir, `noah-${idx}.geojson`);
      runTool('ogr2ogr', [
        '-f',
        'GeoJSON',
        '-t_srs',
        'EPSG:4326',
        '-clipsrc',
        String(MIN_LNG),
        String(MIN_LAT),
        String(MAX_LNG),
        String(MAX_LAT),
        '-simplify',
        '0.0001',
        tmpOut,
        inputFile,
      ]);
      const fc = JSON.parse(fs.readFileSync(tmpOut, 'utf8'));
      for (const feat of fc.features ?? []) {
        if (!feat.geometry || !['Polygon', 'MultiPolygon'].includes(feat.geometry.type)) {
          continue;
        }
        if (!filterPositionsInBbox(feat.geometry)) continue;
        const relativeInput = path.relative(opts.noahDir, inputFile);
        const { category, subType, level } = inferNoahCategory(
          relativeInput,
          feat.properties ?? {},
        );
        normalized.push({
          type: 'Feature',
          properties: {
            hazard_category: category,
            sub_type: subType,
            severity_level: level,
            severity_label: severityLabelFromLevel(level),
            source_agency: 'UP NOAH',
            reference_year: Number(feat.properties?.reference_year) || defaultYear,
          },
          geometry: feat.geometry,
        });
      }
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  if (normalized.length === 0) {
    throw new Error('NOAH extraction produced 0 polygon features inside CAMIGUIN_BBOX.');
  }

  const existing = loadJsonIfExists(hazardsOut);
  const retained = (existing?.features ?? []).filter(
    (f) => f.properties?.source_agency !== 'UP NOAH',
  );
  const merged = {
    type: 'FeatureCollection',
    features: [...retained, ...normalized],
  };
  fs.writeFileSync(hazardsOut, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
  console.log(`  Merged ${normalized.length} UP NOAH hazard features -> ${hazardsOut}`);
  fileUpdates.hazardsQuery = {
    path: '/data/camiguin-hazards-query.geojson',
    description: 'Normalized Camiguin polygon hazard query dataset.',
  };

  const tilesOut = runTippecanoeForHazards(hazardsOut, opts.outDir);
  if (tilesOut) {
    fileUpdates.hazardsTiles = {
      path: '/data/camiguin-hazards.pmtiles',
      description: 'Vector tile archive of normalized Camiguin hazard zones.',
    };
  }
  return [...new Set(normalized.map((f) => f.properties.hazard_category))];
}

async function runVolcanicStep(opts, fileUpdates) {
  console.log('\n[step: volcanic] DOST-PHIVOLCS Hibok-Hibok KMZ -> normalized volcanic hazards');
  const hazardsOut = path.join(opts.outDir, 'camiguin-hazards-query.geojson');
  const hazardsPmtiles = path.join(opts.outDir, 'camiguin-hazards.pmtiles');
  const kmzPath = opts.phivolcsKmz || '<phivolcs-hibok-hibok.kmz>';

  if (opts.dryRun) {
    console.log(`  [dry-run] ${formatCommand('ogrinfo', ['-so', '-q', kmzPath])}`);
    console.log(
      `  [dry-run] ${formatCommand('ogr2ogr', ['-f', 'GeoJSON', '-t_srs', 'EPSG:4326', '-clipsrc', String(MIN_LNG), String(MIN_LAT), String(MAX_LNG), String(MAX_LAT), '<tmp-phivolcs-layer.geojson>', kmzPath, '<layerName>'])}`,
    );
    console.log(
      `  [dry-run] Normalize each KMZ layer via inferVolcanicSubType(props, layerName) -> ${hazardsOut}`,
    );
    console.log(
      `  [dry-run] Register manifest files.hazardsQuery -> /data/camiguin-hazards-query.geojson`,
    );
    console.log(
      `  [dry-run] ${formatCommand('tippecanoe', ['-o', hazardsPmtiles, '--force', '--layer=hazards', '--minimum-zoom=9', '--maximum-zoom=14', '--drop-densest-as-needed', hazardsOut])}`,
    );
    return [];
  }

  if (!opts.phivolcsKmz || !fs.existsSync(opts.phivolcsKmz)) {
    throw new Error(
      'Step "volcanic" requires --phivolcs-kmz=<path> pointing to the DOST-PHIVOLCS GISWeb Hibok-Hibok .kmz file.',
    );
  }
  requireTool('ogr2ogr');

  let layerNames = [];
  if (isToolInstalled('ogrinfo')) {
    const infoRes = spawnSync('ogrinfo', ['-so', '-q', opts.phivolcsKmz], {
      encoding: 'utf8',
    });
    if (infoRes.status === 0 && infoRes.stdout) {
      layerNames = parseOgrinfoLayers(infoRes.stdout);
    } else if (infoRes.stderr) {
      console.warn(`ogrinfo warning (falling back to default layer): ${infoRes.stderr.trim()}`);
    }
  } else {
    console.warn('ogrinfo not found on PATH; falling back to default single-layer KMZ read.');
  }
  const layersToConvert = layerNames.length > 0 ? layerNames : [null];

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lantaw-phivolcs-'));
  const normalized = [];
  const defaultYear = new Date().getUTCFullYear();
  try {
    for (const [idx, layerName] of layersToConvert.entries()) {
      const tmpOut = path.join(tmpDir, `phivolcs-${idx}.geojson`);
      const args = [
        '-f',
        'GeoJSON',
        '-t_srs',
        'EPSG:4326',
        '-clipsrc',
        String(MIN_LNG),
        String(MIN_LAT),
        String(MAX_LNG),
        String(MAX_LAT),
        tmpOut,
        opts.phivolcsKmz,
      ];
      if (layerName !== null) {
        args.push(layerName);
      }
      runTool('ogr2ogr', args);
      if (!fs.existsSync(tmpOut)) continue;
      const fc = JSON.parse(fs.readFileSync(tmpOut, 'utf8'));
      for (const feat of fc.features ?? []) {
        if (!feat.geometry || !['Polygon', 'MultiPolygon'].includes(feat.geometry.type)) {
          continue;
        }
        if (!filterPositionsInBbox(feat.geometry)) continue;
        const props = feat.properties ?? {};
        const subType = inferVolcanicSubType(props, layerName || '');
        const level = inferSeverityLevel(props, { category: 'volcanic', subType });
        normalized.push({
          type: 'Feature',
          properties: {
            hazard_category: 'volcanic',
            sub_type: subType,
            severity_level: level,
            severity_label: severityLabelFromLevel(level),
            source_agency: 'DOST-PHIVOLCS',
            reference_year: Number(props.reference_year) || defaultYear,
          },
          geometry: feat.geometry,
        });
      }
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  if (normalized.length === 0) {
    throw new Error('PHIVOLCS KMZ conversion produced 0 polygon features inside CAMIGUIN_BBOX.');
  }

  const existing = loadJsonIfExists(hazardsOut);
  const retained = (existing?.features ?? []).filter(
    (f) =>
      !(
        f.properties?.hazard_category === 'volcanic' &&
        f.properties?.source_agency === 'DOST-PHIVOLCS'
      ),
  );
  const merged = {
    type: 'FeatureCollection',
    features: [...retained, ...normalized],
  };
  fs.writeFileSync(hazardsOut, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
  console.log(`  Merged ${normalized.length} DOST-PHIVOLCS volcanic features -> ${hazardsOut}`);
  fileUpdates.hazardsQuery = {
    path: '/data/camiguin-hazards-query.geojson',
    description: 'Normalized Camiguin polygon hazard query dataset.',
  };

  const tilesOut = runTippecanoeForHazards(hazardsOut, opts.outDir);
  if (tilesOut) {
    fileUpdates.hazardsTiles = {
      path: '/data/camiguin-hazards.pmtiles',
      description: 'Vector tile archive of normalized Camiguin hazard zones.',
    };
  }
  return ['volcanic'];
}

function logPrerequisiteStatus() {
  console.log('Prerequisite CLI status:');
  for (const name of Object.keys(TOOL_SPECS)) {
    const ok = isToolInstalled(/** @type {keyof typeof TOOL_SPECS} */ (name));
    console.log(`  - ${name}: ${ok ? 'installed' : 'missing'}`);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  console.log('LANTAW · Camiguin Offline GIS Extraction Pipeline');
  console.log(`  BBox:    [${BBOX_COMMA}] (strict Camiguin bounds)`);
  console.log(`  Step:    ${opts.step}`);
  console.log(`  Out dir: ${opts.outDir}`);
  console.log(`  Mode:    ${opts.dryRun ? 'dry-run (no files modified)' : 'execute'}`);

  logPrerequisiteStatus();

  if (!opts.dryRun) {
    fs.mkdirSync(opts.outDir, { recursive: true });
  }

  const stepsToRun =
    opts.step === 'all'
      ? ['boundaries', 'terrain', 'base', 'noah', 'volcanic', 'osm', 'buildings']
      : [opts.step];
  const fileUpdates = {};
  const refreshedCategories = new Set();

  for (const step of stepsToRun) {
    if (step === 'boundaries') {
      await runBoundariesStep(opts, fileUpdates);
    } else if (step === 'terrain') {
      await runTerrainStep(opts, fileUpdates);
    } else if (step === 'base') {
      await runBaseStep(opts, fileUpdates);
    } else if (step === 'osm') {
      await runOsmStep(opts, fileUpdates);
    } else if (step === 'buildings') {
      await runBuildingsStep(opts, fileUpdates);
    } else if (step === 'noah') {
      const updatedCats = await runNoahStep(opts, fileUpdates);
      for (const cat of updatedCats) refreshedCategories.add(cat);
    } else if (step === 'volcanic') {
      const updatedCats = await runVolcanicStep(opts, fileUpdates);
      for (const cat of updatedCats) refreshedCategories.add(cat);
    }
  }

  if (opts.dryRun) {
    console.log(`\n[dry-run] Would update ${path.join(opts.outDir, 'dataset-manifest.json')}`);
    console.log(`[dry-run] Would run verifyAssetsDirectory("${opts.outDir}")`);
    console.log('\nDry-run complete.');
    return;
  }

  updateDatasetManifest(opts.outDir, {
    fileUpdates,
    refreshedCategories,
    markOfficial: opts.markOfficial,
  });

  console.log('\nRunning asset verification...');
  const result = verifyAssetsDirectory(opts.outDir);
  if (!result.ok) {
    console.error(`Asset verification FAILED (${result.errors.length} error(s)):`);
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exitCode = 1;
    return;
  }
  console.log(
    `Verification OK: ${result.checkedFiles.length} file(s) validated in ${opts.outDir}.`,
  );
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  main().catch((err) => {
    console.error(`\nPipeline error: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  });
}
