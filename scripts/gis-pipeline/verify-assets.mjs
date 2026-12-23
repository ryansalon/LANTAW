import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Camiguin Island strict bounding box: [minLng, minLat, maxLng, maxLat]. */
export const CAMIGUIN_BBOX = Object.freeze([124.55, 9.02, 124.9, 9.35]);

/** Cloudflare Pages individual static file limit (strictly under 25 MiB). */
export const MAX_ASSET_BYTES = 25 * 1024 * 1024;

export const HAZARD_CATEGORIES = Object.freeze([
  'flood',
  'landslide',
  'storm_surge',
  'volcanic',
]);

export const SEVERITY_LABELS = Object.freeze([
  'Low',
  'Moderate',
  'High',
  'Very High',
]);

export const DATASET_MODES = Object.freeze(['dev_fixture', 'official_extract']);

/** PMTiles v3 magic header prefix: ASCII "PMTiles" (0x50 0x4d 0x54 0x69 0x6c 0x65 0x73). */
export const PMTILES_MAGIC = Buffer.from([
  0x50, 0x4d, 0x54, 0x69, 0x6c, 0x65, 0x73,
]);

const VALID_POI_STATUSES = new Set(['osm_unverified', 'official_mdrrmo']);
const VALID_BOUNDARY_LEVELS = new Set(['municipality', 'barangay']);
const VALID_CATEGORY_STATUSES = new Set(['available', 'unavailable']);
const VALID_SEVERITY_LEVELS = new Set([1, 2, 3, 4]);
const HAZARD_CATEGORY_SET = new Set(HAZARD_CATEGORIES);
const SEVERITY_LABEL_SET = new Set(SEVERITY_LABELS);

/**
 * Recursively list regular files under `rootDir` using POSIX-style relative paths.
 * @param {string} rootDir
 * @param {string} [currentDir]
 * @returns {Array<{ relPath: string; absPath: string; bytes: number }>}
 */
function listFilesRecursively(rootDir, currentDir = rootDir) {
  const results = [];
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const absPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursively(rootDir, absPath));
    } else if (entry.isFile()) {
      const relPath = path.relative(rootDir, absPath).split(path.sep).join('/');
      const { size } = fs.statSync(absPath);
      results.push({ relPath, absPath, bytes: size });
    }
  }
  return results;
}

/**
 * Extract all numeric [lng, lat] positions from a GeoJSON geometry object.
 * @param {unknown} geometry
 * @param {Array<[number, number]>} [out]
 * @returns {Array<[number, number]>}
 */
function collectGeometryPositions(geometry, out = []) {
  if (!geometry || typeof geometry !== 'object') return out;
  const geom = /** @type {{ type?: string; coordinates?: unknown; geometries?: unknown[] }} */ (
    geometry
  );
  if (geom.type === 'GeometryCollection' && Array.isArray(geom.geometries)) {
    for (const child of geom.geometries) {
      collectGeometryPositions(child, out);
    }
    return out;
  }
  collectCoordinateArray(geom.coordinates, out);
  return out;
}

/**
 * @param {unknown} coords
 * @param {Array<[number, number]>} out
 */
function collectCoordinateArray(coords, out) {
  if (!Array.isArray(coords)) return;
  if (
    coords.length >= 2 &&
    typeof coords[0] === 'number' &&
    typeof coords[1] === 'number'
  ) {
    out.push([coords[0], coords[1]]);
    return;
  }
  for (const item of coords) {
    collectCoordinateArray(item, out);
  }
}

/**
 * Resolve a manifest path (e.g. "/data/foo.geojson" or "foo.geojson") strictly inside `dataDir`.
 * @param {string} dataDir
 * @param {string} manifestPath
 * @returns {string | null}
 */
function resolveManifestFilePath(dataDir, manifestPath) {
  if (typeof manifestPath !== 'string' || manifestPath.trim().length === 0) {
    return null;
  }
  let relative = manifestPath.trim();
  if (relative.startsWith('/data/')) {
    relative = relative.slice('/data/'.length);
  } else if (relative.startsWith('/')) {
    relative = relative.slice(1);
  }
  const resolvedRoot = path.resolve(dataDir);
  const resolvedTarget = path.resolve(resolvedRoot, relative);
  if (
    resolvedTarget !== resolvedRoot &&
    !resolvedTarget.startsWith(resolvedRoot + path.sep)
  ) {
    return null;
  }
  return resolvedTarget;
}

/**
 * Detect dataset role from manifest key or relative filename.
 * @param {string} relPath
 * @param {Map<string, string>} manifestKeyByRelPath
 * @returns {'hazards' | 'poi' | 'history' | 'roads' | 'boundaries' | 'buildings' | null}
 */
function detectGeoJsonRole(relPath, manifestKeyByRelPath) {
  const manifestKey = manifestKeyByRelPath.get(relPath);
  if (manifestKey === 'hazardsQuery' || manifestKey === 'hazards') return 'hazards';
  if (manifestKey === 'poi') return 'poi';
  if (manifestKey === 'history') return 'history';
  if (manifestKey === 'roads') return 'roads';
  if (manifestKey === 'boundaries') return 'boundaries';
  if (manifestKey === 'buildings') return 'buildings';

  const base = path.posix.basename(relPath).toLowerCase();
  if (base.includes('hazard')) return 'hazards';
  if (base.includes('poi')) return 'poi';
  if (base.includes('history')) return 'history';
  if (base.includes('road')) return 'roads';
  if (base.includes('boundar')) return 'boundaries';
  if (base.includes('building')) return 'buildings';
  return null;
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Validate required properties for a single GeoJSON feature according to file role.
 * @param {string} relPath
 * @param {number} idx
 * @param {'hazards' | 'poi' | 'history' | 'roads' | 'boundaries' | 'buildings' | null} role
 * @param {Record<string, unknown>} props
 * @param {string[]} errors
 */
function validateFeatureProperties(relPath, idx, role, props, errors) {
  const label = `${relPath}[${idx}]`;

  if (role === 'hazards') {
    if (!HAZARD_CATEGORY_SET.has(/** @type {string} */ (props.hazard_category))) {
      errors.push(
        `${label}: missing or invalid hazard_category (${String(props.hazard_category)})`,
      );
    }
    if (!isNonEmptyString(props.sub_type)) {
      errors.push(`${label}: missing or empty sub_type`);
    }
    if (!VALID_SEVERITY_LEVELS.has(/** @type {number} */ (props.severity_level))) {
      errors.push(
        `${label}: missing or invalid severity_level (${String(props.severity_level)}; expected 1..4)`,
      );
    }
    if (!SEVERITY_LABEL_SET.has(/** @type {string} */ (props.severity_label))) {
      errors.push(
        `${label}: missing or invalid severity_label (${String(props.severity_label)})`,
      );
    }
    if (!isNonEmptyString(props.source_agency)) {
      errors.push(`${label}: missing or empty source_agency`);
    }
    if (
      typeof props.reference_year !== 'number' ||
      !Number.isFinite(props.reference_year) ||
      props.reference_year < 1900
    ) {
      errors.push(
        `${label}: missing or invalid reference_year (${String(props.reference_year)})`,
      );
    }
    return;
  }

  if (role === 'poi') {
    if (!VALID_POI_STATUSES.has(/** @type {string} */ (props.verification_status))) {
      errors.push(
        `${label}: missing or invalid verification_status (${String(props.verification_status)}; expected osm_unverified or official_mdrrmo)`,
      );
    }
    return;
  }

  if (role === 'history') {
    if (props.verification_status !== 'illustrative') {
      errors.push(
        `${label}: historical zone verification_status must be "illustrative" (got ${String(props.verification_status)})`,
      );
    }
    return;
  }

  if (role === 'roads') {
    if (!isNonEmptyString(props.edge_id)) {
      errors.push(`${label}: missing or empty edge_id`);
    }
    if (
      typeof props.length_m !== 'number' ||
      !Number.isFinite(props.length_m) ||
      props.length_m <= 0
    ) {
      errors.push(
        `${label}: missing or invalid length_m (${String(props.length_m)}; expected > 0)`,
      );
    }
    if (!Array.isArray(props.hazards)) {
      errors.push(`${label}: missing or invalid hazards array`);
    } else {
      for (const item of props.hazards) {
        if (!HAZARD_CATEGORY_SET.has(/** @type {string} */ (item))) {
          errors.push(`${label}: invalid hazards entry (${String(item)})`);
        }
      }
    }
    return;
  }

  if (role === 'boundaries') {
    if (!isNonEmptyString(props.id)) {
      errors.push(`${label}: missing or empty id`);
    }
    if (!VALID_BOUNDARY_LEVELS.has(/** @type {string} */ (props.level))) {
      errors.push(
        `${label}: missing or invalid level (${String(props.level)}; expected municipality or barangay)`,
      );
    }
    if (!isNonEmptyString(props.municipality)) {
      errors.push(`${label}: missing or empty municipality`);
    }
    return;
  }

  if (role === 'buildings') {
    if (
      typeof props.height_m !== 'number' ||
      !Number.isFinite(props.height_m) ||
      props.height_m <= 0
    ) {
      errors.push(
        `${label}: missing or invalid height_m (${String(props.height_m)}; expected finite > 0)`,
      );
    }
  }
}

/**
 * Validate `dataset-manifest.json` and populate a map of relative paths to manifest keys.
 * @param {string} dataDir
 * @param {string[]} errors
 * @returns {Map<string, string>}
 */
function validateManifest(dataDir, errors) {
  const manifestKeyByRelPath = new Map();
  const manifestPath = path.join(dataDir, 'dataset-manifest.json');
  if (!fs.existsSync(manifestPath)) {
    errors.push('Missing required file: dataset-manifest.json');
    return manifestKeyByRelPath;
  }

  /** @type {Record<string, unknown>} */
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    errors.push(
      `dataset-manifest.json: invalid JSON (${err instanceof Error ? err.message : String(err)})`,
    );
    return manifestKeyByRelPath;
  }

  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    errors.push('dataset-manifest.json: root must be a JSON object');
    return manifestKeyByRelPath;
  }

  if (!DATASET_MODES.includes(/** @type {string} */ (manifest.datasetMode))) {
    errors.push(
      `dataset-manifest.json: invalid datasetMode (${String(manifest.datasetMode)}; expected dev_fixture or official_extract)`,
    );
  }

  if (!isNonEmptyString(manifest.generatedAt)) {
    errors.push('dataset-manifest.json: missing or empty generatedAt');
  }

  const categories = manifest.categories;
  if (!categories || typeof categories !== 'object' || Array.isArray(categories)) {
    errors.push('dataset-manifest.json: missing or invalid categories object');
  } else {
    const catRecord = /** @type {Record<string, unknown>} */ (categories);
    for (const cat of HAZARD_CATEGORIES) {
      const entry = catRecord[cat];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        errors.push(`dataset-manifest.json: missing hazard category "${cat}"`);
        continue;
      }
      const typed = /** @type {Record<string, unknown>} */ (entry);
      if (!VALID_CATEGORY_STATUSES.has(/** @type {string} */ (typed.status))) {
        errors.push(
          `dataset-manifest.json: invalid status for category "${cat}" (${String(typed.status)})`,
        );
      }
      if (!Array.isArray(typed.agencies)) {
        errors.push(
          `dataset-manifest.json: category "${cat}" must define an agencies array`,
        );
      }
    }
  }

  const files = manifest.files;
  if (!files || typeof files !== 'object' || Array.isArray(files)) {
    errors.push('dataset-manifest.json: missing or invalid files object');
  } else {
    const filesRecord = /** @type {Record<string, unknown>} */ (files);
    for (const [key, value] of Object.entries(filesRecord)) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        errors.push(`dataset-manifest.json: files.${key} must be an object`);
        continue;
      }
      const filePath = /** @type {{ path?: unknown }} */ (value).path;
      if (!isNonEmptyString(filePath)) {
        errors.push(`dataset-manifest.json: files.${key}.path must be a non-empty string`);
        continue;
      }
      const resolved = resolveManifestFilePath(dataDir, /** @type {string} */ (filePath));
      if (!resolved) {
        errors.push(
          `dataset-manifest.json: files.${key}.path escapes data directory (${String(filePath)})`,
        );
        continue;
      }
      if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
        errors.push(
          `dataset-manifest.json: files.${key} references missing file (${String(filePath)})`,
        );
        continue;
      }
      const relPath = path.relative(dataDir, resolved).split(path.sep).join('/');
      manifestKeyByRelPath.set(relPath, key);
    }
  }

  return manifestKeyByRelPath;
}

/**
 * Validate a single GeoJSON file.
 * @param {{ relPath: string; absPath: string }} file
 * @param {Map<string, string>} manifestKeyByRelPath
 * @param {string[]} errors
 */
function validateGeoJsonFile(file, manifestKeyByRelPath, errors) {
  /** @type {unknown} */
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(file.absPath, 'utf8'));
  } catch (err) {
    errors.push(
      `${file.relPath}: invalid JSON (${err instanceof Error ? err.message : String(err)})`,
    );
    return;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    errors.push(`${file.relPath}: GeoJSON root must be an object`);
    return;
  }

  const fc = /** @type {{ type?: unknown; features?: unknown }} */ (parsed);
  if (fc.type !== 'FeatureCollection') {
    errors.push(
      `${file.relPath}: expected FeatureCollection (got ${String(fc.type)})`,
    );
    return;
  }
  if (!Array.isArray(fc.features) || fc.features.length === 0) {
    errors.push(`${file.relPath}: FeatureCollection must contain at least 1 feature`);
    return;
  }

  const role = detectGeoJsonRole(file.relPath, manifestKeyByRelPath);
  const [minLng, minLat, maxLng, maxLat] = CAMIGUIN_BBOX;

  for (const [idx, rawFeature] of fc.features.entries()) {
    if (!rawFeature || typeof rawFeature !== 'object' || Array.isArray(rawFeature)) {
      errors.push(`${file.relPath}[${idx}]: feature must be an object`);
      continue;
    }
    const feature = /** @type {{ geometry?: unknown; properties?: unknown }} */ (
      rawFeature
    );
    if (role === 'buildings') {
      const geomType = /** @type {{ type?: unknown } | null | undefined} */ (feature.geometry)
        ?.type;
      if (geomType !== 'Polygon' && geomType !== 'MultiPolygon') {
        errors.push(
          `${file.relPath}[${idx}]: building geometry must be Polygon or MultiPolygon (got ${String(geomType)})`,
        );
      }
    }
    const positions = collectGeometryPositions(feature.geometry);
    if (positions.length === 0) {
      errors.push(`${file.relPath}[${idx}]: geometry has no valid coordinates`);
    } else {
      for (const [lng, lat] of positions) {
        if (
          !Number.isFinite(lng) ||
          !Number.isFinite(lat) ||
          lng < minLng ||
          lng > maxLng ||
          lat < minLat ||
          lat > maxLat
        ) {
          errors.push(
            `${file.relPath}[${idx}]: coordinate [${lng}, ${lat}] is outside CAMIGUIN_BBOX [${CAMIGUIN_BBOX.join(', ')}]`,
          );
          break;
        }
      }
    }

    const props =
      feature.properties &&
      typeof feature.properties === 'object' &&
      !Array.isArray(feature.properties)
        ? /** @type {Record<string, unknown>} */ (feature.properties)
        : null;
    if (!props) {
      if (role) {
        errors.push(`${file.relPath}[${idx}]: missing properties object`);
      }
      continue;
    }

    validateFeatureProperties(file.relPath, idx, role, props, errors);
  }
}

/**
 * Validate that a `.pmtiles` file begins with the PMTiles magic header bytes.
 * @param {{ relPath: string; absPath: string }} file
 * @param {string[]} errors
 */
function validatePmtilesHeader(file, errors) {
  const header = Buffer.alloc(PMTILES_MAGIC.length);
  let fd;
  let bytesRead = 0;
  try {
    fd = fs.openSync(file.absPath, 'r');
    bytesRead = fs.readSync(fd, header, 0, PMTILES_MAGIC.length, 0);
  } catch (err) {
    errors.push(
      `${file.relPath}: unable to read PMTiles header (${err instanceof Error ? err.message : String(err)})`,
    );
    return;
  } finally {
    if (fd !== undefined) {
      fs.closeSync(fd);
    }
  }

  if (bytesRead < PMTILES_MAGIC.length || !header.equals(PMTILES_MAGIC)) {
    errors.push(
      `${file.relPath}: invalid PMTiles magic header (expected "PMTiles" / 0x504d54696c6573)`,
    );
  }
}

/**
 * Verify all static GIS assets in `dataDir` for LANTAW deployment readiness.
 *
 * @param {string} dataDir
 * @param {{ maxBytes?: number }} [options]
 * @returns {{ ok: boolean; checkedFiles: Array<{ file: string; bytes: number }>; errors: string[] }}
 */
export function verifyAssetsDirectory(dataDir, options = {}) {
  const maxBytes = options.maxBytes ?? MAX_ASSET_BYTES;
  /** @type {Array<{ file: string; bytes: number }>} */
  const checkedFiles = [];
  /** @type {string[]} */
  const errors = [];

  if (!dataDir || !fs.existsSync(dataDir) || !fs.statSync(dataDir).isDirectory()) {
    errors.push(`Asset directory does not exist or is not a directory: ${String(dataDir)}`);
    return { ok: false, checkedFiles, errors };
  }

  const files = listFilesRecursively(dataDir);
  for (const file of files) {
    checkedFiles.push({ file: file.relPath, bytes: file.bytes });
    if (file.bytes >= maxBytes) {
      errors.push(
        `${file.relPath}: size ${file.bytes} bytes exceeds limit (must be strictly under ${maxBytes} bytes / ${(maxBytes / (1024 * 1024)).toFixed(2)} MiB)`,
      );
    }
  }

  const manifestKeyByRelPath = validateManifest(dataDir, errors);

  for (const file of files) {
    const lower = file.relPath.toLowerCase();
    if (lower.endsWith('.geojson')) {
      validateGeoJsonFile(file, manifestKeyByRelPath, errors);
    } else if (lower.endsWith('.pmtiles')) {
      validatePmtilesHeader(file, errors);
    }
  }

  return {
    ok: errors.length === 0,
    checkedFiles,
    errors,
  };
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

function runCli() {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const defaultDir = path.resolve(__dirname, '../../apps/web/public/data');
  const targetDir = process.argv[2] ? path.resolve(process.argv[2]) : defaultDir;

  const result = verifyAssetsDirectory(targetDir);
  console.log(`LANTAW Asset Verification: ${targetDir}`);
  for (const entry of result.checkedFiles) {
    const limitMark = entry.bytes < MAX_ASSET_BYTES ? 'OK' : 'TOO_LARGE';
    console.log(`  [${limitMark}] ${entry.file} (${formatBytes(entry.bytes)})`);
  }

  if (!result.ok) {
    console.error(`\nVerification FAILED (${result.errors.length} error(s)):`);
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    `\nVerification OK: ${result.checkedFiles.length} file(s) strictly under 25 MiB and valid inside CAMIGUIN_BBOX [${CAMIGUIN_BBOX.join(', ')}].`,
  );
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  runCli();
}
