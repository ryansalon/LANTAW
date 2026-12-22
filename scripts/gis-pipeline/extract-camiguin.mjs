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

const VALID_STEPS = ['all', 'terrain', 'base', 'osm', 'noah', 'volcanic'];
const MAPTERHORN_PLANET_URL = 'https://download.mapterhorn.com/planet.pmtiles';
const NOAH_HF_DATASET_URL =
  'https://huggingface.co/datasets/bettergovph/project-noah-hazard-maps';
const OVERPASS_API_URL = 'https://overpass-api.de/api/interpreter';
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
  --step=<step>           all | terrain | base | osm | noah | volcanic (default: all)
  --dry-run               Print planned commands & steps without executing or writing files
  --protomaps-url=<url>   Protomaps planet PMTiles URL for --step=base
  --noah-dir=<dir>        Local directory containing UP NOAH shapefiles/GeoJSONs (from ${NOAH_HF_DATASET_URL})
  --phivolcs-kmz=<path>   Local DOST-PHIVOLCS Hibok-Hibok hazard .kmz file path
  --out-dir=<dir>         Output directory (default: apps/web/public/data)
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
    help: false,
  };

  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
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

function buildOverpassQuery() {
  const bbox = `${MIN_LAT},${MIN_LNG},${MAX_LAT},${MAX_LNG}`;
  return `[out:json][timeout:60];
(
  node["amenity"~"^(hospital|clinic|school|townhall|community_centre|ferry_terminal)$"](${bbox});
  way["amenity"~"^(hospital|clinic|school|townhall|community_centre|ferry_terminal)$"](${bbox});
  node["aeroway"="aerodrome"](${bbox});
  way["aeroway"="aerodrome"](${bbox});
  node["man_made"="pier"](${bbox});
  node["tourism"="attraction"](${bbox});
  node["historic"](${bbox});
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
  return { municipality, barangay };
}

function normalizeOsmResponse(data, boundariesFc, hazardsFc) {
  const elements = Array.isArray(data?.elements) ? data.elements : [];
  const pois = [];
  const seenPoiKeys = new Set();

  for (const el of elements) {
    const category = mapOsmPoiCategory(el.tags);
    if (!category) continue;
    const lng = el.lon ?? el.center?.lon;
    const lat = el.lat ?? el.center?.lat;
    if (!inCamiguinBbox(lng, lat)) continue;
    const name = el.tags?.name?.trim();
    if (!name) continue;
    const dedupeKey = `${category}:${name.toLowerCase()}`;
    if (seenPoiKeys.has(dedupeKey)) continue;
    seenPoiKeys.add(dedupeKey);

    const roundedLng = roundCoord(lng);
    const roundedLat = roundCoord(lat);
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

  // Count node usage across road ways so shared junctions become exact split endpoints.
  const highwayWays = elements.filter(
    (el) =>
      el.type === 'way' &&
      el.tags?.highway &&
      Array.isArray(el.geometry) &&
      el.geometry.length >= 2,
  );
  const nodeCounts = new Map();
  for (const way of highwayWays) {
    for (const pt of way.geometry) {
      if (!inCamiguinBbox(pt.lon, pt.lat)) continue;
      const key = coordKey(pt.lon, pt.lat);
      nodeCounts.set(key, (nodeCounts.get(key) ?? 0) + 1);
    }
  }

  const hazardFeatures = Array.isArray(hazardsFc?.features) ? hazardsFc.features : [];
  const roads = [];

  for (const way of highwayWays) {
    const snapped = way.geometry
      .filter((pt) => inCamiguinBbox(pt.lon, pt.lat))
      .map((pt) => [roundCoord(pt.lon), roundCoord(pt.lat)]);
    if (snapped.length < 2) continue;

    const highwayClass = way.tags.highway;
    const rawName = way.tags.name?.trim() || `Camiguin Road (${highwayClass})`;
    const isCircumferential =
      highwayClass === 'trunk' ||
      highwayClass === 'primary' ||
      /circumferential|national highway/i.test(rawName);

    let segStart = 0;
    let segIdx = 0;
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

function inferSeverityLevel(props) {
  const numericCandidates = [
    props.Var,
    props.VAR,
    props.SSA,
    props.LEVEL,
    props.severity_level,
    props.HAZ_CODE,
  ];
  for (const raw of numericCandidates) {
    if (typeof raw !== 'number' && (typeof raw !== 'string' || raw.trim() === '')) {
      continue;
    }
    const n = Number(raw);
    if (Number.isInteger(n) && n >= 1 && n <= 4) return n;
  }
  const text = JSON.stringify(props).toLowerCase();
  if (text.includes('very high') || text.includes('ssa 4') || text.includes('pdz')) {
    return 4;
  }
  if (text.includes('high') || text.includes('100yr') || text.includes('ssa 3') || text.includes('pyroclastic')) {
    return 3;
  }
  if (text.includes('moderate') || text.includes('medium') || text.includes('25yr') || text.includes('ssa 2') || text.includes('lahar')) {
    return 2;
  }
  return 1;
}

function inferNoahCategory(filePath, props) {
  const haystack = `${path.basename(filePath)} ${JSON.stringify(props)}`.toLowerCase();
  if (haystack.includes('surge') || haystack.includes('ssa')) {
    const level = inferSeverityLevel(props);
    return { category: 'storm_surge', subType: `ssa_${level}`, level };
  }
  if (haystack.includes('landslide') || haystack.includes('slope') || haystack.includes('lnd')) {
    const level = inferSeverityLevel(props);
    return { category: 'landslide', subType: `landslide_${severityLabelFromLevel(level).toLowerCase().replace(/\s+/g, '_')}`, level };
  }
  const level = inferSeverityLevel(props);
  let subType = 'flood_25yr';
  if (haystack.includes('100yr') || haystack.includes('100_yr') || haystack.includes('100-year')) {
    subType = 'flood_100yr';
  } else if (haystack.includes('5yr') || haystack.includes('5_yr') || haystack.includes('5-year')) {
    subType = 'flood_5yr';
  }
  return { category: 'flood', subType, level };
}

function inferVolcanicSubType(props) {
  const text = JSON.stringify(props).toLowerCase();
  if (text.includes('pyroclastic')) return 'pyroclastic_flow';
  if (text.includes('lava')) return 'lava_flow';
  if (text.includes('lahar')) return 'lahar';
  if (text.includes('tephra') || text.includes('ash')) return 'tephra_fall';
  if (text.includes('ballistic')) return 'ballistic_projectile';
  return 'volcanic_hazard';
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

function updateDatasetManifest(outDir, options) {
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
    const keepPriorNote =
      !options.officialExtract &&
      typeof priorCategory.note === 'string' &&
      priorCategory.note.length > 0;
    nextCategories[cat] = {
      status: 'available',
      agencies,
      referenceYear: Number.isFinite(maxYear) ? maxYear : new Date().getUTCFullYear(),
      note: keepPriorNote
        ? priorCategory.note
        : `Normalized ${cat} polygons from ${agencies.join(', ')}.`,
    };
  }

  const nextFiles = { ...(existing.files ?? {}), ...(options.fileUpdates ?? {}) };
  const updated = {
    generatedAt: new Date().toISOString(),
    datasetMode: options.officialExtract
      ? 'official_extract'
      : existing.datasetMode || 'dev_fixture',
    categories: nextCategories,
    files: nextFiles,
  };
  fs.writeFileSync(manifestPath, `${JSON.stringify(updated, null, 2)}\n`, 'utf8');
  console.log(`Updated manifest: ${manifestPath}`);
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
  const response = await fetch(OVERPASS_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      'User-Agent': 'LANTAW-Camiguin-GIS-Pipeline/0.1',
    },
    body: new URLSearchParams({ data: query }).toString(),
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) {
    throw new Error(`Overpass API request failed: ${response.status} ${response.statusText}`);
  }
  const data = await response.json();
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
      `  [dry-run] ${formatCommand('tippecanoe', ['-o', hazardsPmtiles, '--force', '--layer=hazards', '--minimum-zoom=9', '--maximum-zoom=14', '--drop-densest-as-needed', hazardsOut])}`,
    );
    return false;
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
        const { category, subType, level } = inferNoahCategory(
          inputFile,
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

  const tilesOut = runTippecanoeForHazards(hazardsOut, opts.outDir);
  if (tilesOut) {
    fileUpdates.hazardsTiles = {
      path: '/data/camiguin-hazards.pmtiles',
      description: 'Vector tile archive of normalized Camiguin hazard zones.',
    };
  }
  return true;
}

async function runVolcanicStep(opts, fileUpdates) {
  console.log('\n[step: volcanic] DOST-PHIVOLCS Hibok-Hibok KMZ -> normalized volcanic hazards');
  const hazardsOut = path.join(opts.outDir, 'camiguin-hazards-query.geojson');
  const hazardsPmtiles = path.join(opts.outDir, 'camiguin-hazards.pmtiles');
  const kmzPath = opts.phivolcsKmz || '<phivolcs-hibok-hibok.kmz>';

  if (opts.dryRun) {
    console.log(
      `  [dry-run] ${formatCommand('ogr2ogr', ['-f', 'GeoJSON', '-t_srs', 'EPSG:4326', '-clipsrc', String(MIN_LNG), String(MIN_LAT), String(MAX_LNG), String(MAX_LAT), '<tmp-phivolcs.geojson>', kmzPath])}`,
    );
    console.log(
      `  [dry-run] Normalize features to HazardProperties (hazard_category: "volcanic", source_agency: "DOST-PHIVOLCS") -> ${hazardsOut}`,
    );
    console.log(
      `  [dry-run] ${formatCommand('tippecanoe', ['-o', hazardsPmtiles, '--force', '--layer=hazards', '--minimum-zoom=9', '--maximum-zoom=14', '--drop-densest-as-needed', hazardsOut])}`,
    );
    return false;
  }

  if (!opts.phivolcsKmz || !fs.existsSync(opts.phivolcsKmz)) {
    throw new Error(
      'Step "volcanic" requires --phivolcs-kmz=<path> pointing to the DOST-PHIVOLCS GISWeb Hibok-Hibok .kmz file.',
    );
  }
  requireTool('ogr2ogr');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lantaw-phivolcs-'));
  const normalized = [];
  const defaultYear = new Date().getUTCFullYear();
  try {
    const tmpOut = path.join(tmpDir, 'phivolcs.geojson');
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
      tmpOut,
      opts.phivolcsKmz,
    ]);
    const fc = JSON.parse(fs.readFileSync(tmpOut, 'utf8'));
    for (const feat of fc.features ?? []) {
      if (!feat.geometry || !['Polygon', 'MultiPolygon'].includes(feat.geometry.type)) {
        continue;
      }
      if (!filterPositionsInBbox(feat.geometry)) continue;
      const props = feat.properties ?? {};
      const level = inferSeverityLevel(props);
      normalized.push({
        type: 'Feature',
        properties: {
          hazard_category: 'volcanic',
          sub_type: inferVolcanicSubType(props),
          severity_level: level,
          severity_label: severityLabelFromLevel(level),
          source_agency: 'DOST-PHIVOLCS',
          reference_year: Number(props.reference_year) || defaultYear,
        },
        geometry: feat.geometry,
      });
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

  const tilesOut = runTippecanoeForHazards(hazardsOut, opts.outDir);
  if (tilesOut) {
    fileUpdates.hazardsTiles = {
      path: '/data/camiguin-hazards.pmtiles',
      description: 'Vector tile archive of normalized Camiguin hazard zones.',
    };
  }
  return true;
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
    opts.step === 'all' ? ['terrain', 'base', 'osm', 'noah', 'volcanic'] : [opts.step];
  const fileUpdates = {};
  let officialExtract = false;

  for (const step of stepsToRun) {
    if (step === 'terrain') {
      await runTerrainStep(opts, fileUpdates);
    } else if (step === 'base') {
      await runBaseStep(opts, fileUpdates);
    } else if (step === 'osm') {
      await runOsmStep(opts, fileUpdates);
    } else if (step === 'noah') {
      const updated = await runNoahStep(opts, fileUpdates);
      officialExtract = officialExtract || updated;
    } else if (step === 'volcanic') {
      const updated = await runVolcanicStep(opts, fileUpdates);
      officialExtract = officialExtract || updated;
    }
  }

  if (opts.dryRun) {
    console.log(`\n[dry-run] Would update ${path.join(opts.outDir, 'dataset-manifest.json')}`);
    console.log(`[dry-run] Would run verifyAssetsDirectory("${opts.outDir}")`);
    console.log('\nDry-run complete.');
    return;
  }

  updateDatasetManifest(opts.outDir, { fileUpdates, officialExtract });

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

main().catch((err) => {
  console.error(`\nPipeline error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
