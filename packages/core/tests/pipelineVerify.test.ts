import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// @ts-expect-error ESM verification script lives outside @lantaw/core src
import { verifyAssetsDirectory } from '../../../scripts/gis-pipeline/verify-assets.mjs';
// @ts-expect-error ESM extraction script lives outside @lantaw/core src
import {
  inferNoahCategory,
  inferSeverityLevel,
  inferVolcanicSubType,
  normalizeOsmResponse,
  normalizePsgcBoundaries,
  parseOgrinfoLayers,
  updateDatasetManifest,
} from '../../../scripts/gis-pipeline/extract-camiguin.mjs';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REAL_DATA_DIR = path.resolve(__dirname, '../../../apps/web/public/data');

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lantaw-verify-'));
  tempDirs.push(dir);
  return dir;
}

function copyRealFixturesTo(targetDir: string): void {
  for (const entry of fs.readdirSync(REAL_DATA_DIR)) {
    fs.copyFileSync(path.join(REAL_DATA_DIR, entry), path.join(targetDir, entry));
  }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('verifyAssetsDirectory', () => {
  it('passes cleanly on the real bundled apps/web/public/data fixtures', () => {
    const result = verifyAssetsDirectory(REAL_DATA_DIR);

    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.checkedFiles.length).toBeGreaterThanOrEqual(6);

    const names = result.checkedFiles.map((f: { file: string }) => f.file);
    expect(names).toContain('dataset-manifest.json');
    expect(names).toContain('camiguin-boundaries.geojson');
    expect(names).toContain('camiguin-hazards-query.geojson');
    expect(names).toContain('camiguin-poi.geojson');
    expect(names).toContain('camiguin-roads.geojson');
    expect(names).toContain('camiguin-history.geojson');
  });

  it('fails with an explicit size-limit error when a file exceeds maxBytes', () => {
    const dir = createTempDir();
    copyRealFixturesTo(dir);
    fs.writeFileSync(path.join(dir, 'oversized.bin'), Buffer.alloc(1025, 0x41));

    const result = verifyAssetsDirectory(dir, { maxBytes: 1024 });

    expect(result.ok).toBe(false);
    expect(
      result.errors.some(
        (err: string) =>
          err.includes('oversized.bin') &&
          err.includes('1025') &&
          err.includes('1024'),
      ),
    ).toBe(true);
  });

  it('fails cleanly when dataset-manifest.json is missing', () => {
    const dir = createTempDir();
    copyRealFixturesTo(dir);
    fs.unlinkSync(path.join(dir, 'dataset-manifest.json'));

    const result = verifyAssetsDirectory(dir);

    expect(result.ok).toBe(false);
    expect(
      result.errors.some((err: string) =>
        err.toLowerCase().includes('dataset-manifest.json'),
      ),
    ).toBe(true);
  });

  it('fails cleanly when dataset-manifest.json references a missing file', () => {
    const dir = createTempDir();
    copyRealFixturesTo(dir);
    const manifestPath = path.join(dir, 'dataset-manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.files.terrain = {
      path: '/data/missing-terrain.pmtiles',
      description: 'Non-existent terrain archive',
    };
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    const result = verifyAssetsDirectory(dir);

    expect(result.ok).toBe(false);
    expect(
      result.errors.some((err: string) => err.includes('missing-terrain.pmtiles')),
    ).toBe(true);
  });

  it('fails cleanly when dataset-manifest.json omits a hazard category or uses invalid datasetMode', () => {
    const dir = createTempDir();
    copyRealFixturesTo(dir);
    const manifestPath = path.join(dir, 'dataset-manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.datasetMode = 'unknown_mode';
    delete manifest.categories.volcanic;
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    const result = verifyAssetsDirectory(dir);

    expect(result.ok).toBe(false);
    expect(result.errors.some((err: string) => err.includes('datasetMode'))).toBe(
      true,
    );
    expect(result.errors.some((err: string) => err.includes('volcanic'))).toBe(
      true,
    );
  });

  it('fails cleanly when a .geojson file contains malformed JSON', () => {
    const dir = createTempDir();
    copyRealFixturesTo(dir);
    fs.writeFileSync(path.join(dir, 'camiguin-poi.geojson'), '{ not valid json');

    const result = verifyAssetsDirectory(dir);

    expect(result.ok).toBe(false);
    expect(
      result.errors.some(
        (err: string) =>
          err.includes('camiguin-poi.geojson') &&
          err.toLowerCase().includes('json'),
      ),
    ).toBe(true);
  });

  it('fails cleanly when a .geojson file contains coordinates outside CAMIGUIN_BBOX', () => {
    const dir = createTempDir();
    copyRealFixturesTo(dir);
    const poiPath = path.join(dir, 'camiguin-poi.geojson');
    const pois = JSON.parse(fs.readFileSync(poiPath, 'utf8'));
    pois.features[0].geometry.coordinates = [125.12, 9.25];
    fs.writeFileSync(poiPath, JSON.stringify(pois, null, 2));

    const result = verifyAssetsDirectory(dir);

    expect(result.ok).toBe(false);
    expect(
      result.errors.some(
        (err: string) =>
          err.includes('camiguin-poi.geojson') &&
          err.toLowerCase().includes('bbox'),
      ),
    ).toBe(true);
  });

  it('fails cleanly when required GeoJSON properties are missing per file type', () => {
    const dir = createTempDir();
    copyRealFixturesTo(dir);

    const hazardsPath = path.join(dir, 'camiguin-hazards-query.geojson');
    const hazards = JSON.parse(fs.readFileSync(hazardsPath, 'utf8'));
    delete hazards.features[0].properties.source_agency;
    fs.writeFileSync(hazardsPath, JSON.stringify(hazards, null, 2));

    const poiPath = path.join(dir, 'camiguin-poi.geojson');
    const pois = JSON.parse(fs.readFileSync(poiPath, 'utf8'));
    delete pois.features[0].properties.verification_status;
    fs.writeFileSync(poiPath, JSON.stringify(pois, null, 2));

    const historyPath = path.join(dir, 'camiguin-history.geojson');
    const history = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
    history.features[0].properties.verification_status = 'verified';
    fs.writeFileSync(historyPath, JSON.stringify(history, null, 2));

    const roadsPath = path.join(dir, 'camiguin-roads.geojson');
    const roads = JSON.parse(fs.readFileSync(roadsPath, 'utf8'));
    delete roads.features[0].properties.edge_id;
    fs.writeFileSync(roadsPath, JSON.stringify(roads, null, 2));

    const boundariesPath = path.join(dir, 'camiguin-boundaries.geojson');
    const boundaries = JSON.parse(fs.readFileSync(boundariesPath, 'utf8'));
    delete boundaries.features[0].properties.municipality;
    fs.writeFileSync(boundariesPath, JSON.stringify(boundaries, null, 2));

    const result = verifyAssetsDirectory(dir);

    expect(result.ok).toBe(false);
    expect(result.errors.some((e: string) => e.includes('source_agency'))).toBe(true);
    expect(result.errors.some((e: string) => e.includes('camiguin-poi.geojson') && e.includes('verification_status'))).toBe(true);
    expect(result.errors.some((e: string) => e.includes('camiguin-history.geojson') && e.includes('illustrative'))).toBe(true);
    expect(result.errors.some((e: string) => e.includes('edge_id'))).toBe(true);
    expect(result.errors.some((e: string) => e.includes('municipality'))).toBe(true);
  });

  it('fails cleanly when a .pmtiles file has an invalid magic header', () => {
    const dir = createTempDir();
    copyRealFixturesTo(dir);
    fs.writeFileSync(path.join(dir, 'camiguin-terrain.pmtiles'), Buffer.from('NOTPMTL\x03\x00'));

    const result = verifyAssetsDirectory(dir);

    expect(result.ok).toBe(false);
    expect(
      result.errors.some(
        (err: string) =>
          err.includes('camiguin-terrain.pmtiles') &&
          err.toLowerCase().includes('pmtiles'),
      ),
    ).toBe(true);
  });

  it('passes when a .pmtiles file starts with valid PMTiles header bytes', () => {
    const dir = createTempDir();
    copyRealFixturesTo(dir);
    const validHeader = Buffer.concat([
      Buffer.from([0x50, 0x4d, 0x54, 0x69, 0x6c, 0x65, 0x73, 0x03]),
      Buffer.alloc(32, 0x00),
    ]);
    fs.writeFileSync(path.join(dir, 'camiguin-terrain.pmtiles'), validHeader);

    const result = verifyAssetsDirectory(dir);

    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(
      result.checkedFiles.some((f: { file: string }) => f.file === 'camiguin-terrain.pmtiles'),
    ).toBe(true);
  });
});

describe('extract-camiguin pure helpers', () => {
  it('infers NOAH category from parent directories and ignores substrings and property keys', () => {
    const surgeFromDir = inferNoahCategory('/tmp/noah/storm_surge/camiguin.shp', {});
    expect(surgeFromDir.category).toBe('storm_surge');

    const landslideFromDir = inferNoahCategory('/tmp/noah/landslide/layer.shp', {
      LEVEL: '3',
    });
    expect(landslideFromDir).toEqual({
      category: 'landslide',
      subType: 'landslide_high',
      level: 3,
    });

    const flood100 = inferNoahCategory('/tmp/noah/flood_100yr/camiguin.shp', {
      high_risk_flag: 'none',
      note: 'road passable in dry weather',
    });
    expect(flood100).toEqual({
      category: 'flood',
      subType: 'flood_100yr',
      level: 3,
    });
  });

  it('infers severe defaults for uncoded volcanic layers and flood_100yr without matching keys', () => {
    expect(
      inferSeverityLevel({ description: 'Hibok-Hibok zone' }, {
        category: 'volcanic',
        subType: 'pyroclastic_density_current',
      }),
    ).toBe(4);
    expect(
      inferSeverityLevel({}, { category: 'volcanic', subType: 'lava_flow' }),
    ).toBe(4);
    expect(
      inferSeverityLevel({}, { category: 'volcanic', subType: 'ballistic_projectile' }),
    ).toBe(4);
    expect(
      inferSeverityLevel({}, { category: 'volcanic', subType: 'lahar' }),
    ).toBe(3);
    expect(
      inferSeverityLevel({}, { category: 'flood', subType: 'flood_100yr' }),
    ).toBe(3);
    expect(
      inferSeverityLevel({ very_high_field: 'unknown' }, { category: 'flood' }),
    ).toBe(1);
    expect(inferSeverityLevel({ Var: true }, {})).toBe(1);

    expect(inferVolcanicSubType({}, 'Pyroclastic Flow Hazard')).toBe(
      'pyroclastic_density_current',
    );
    expect(inferVolcanicSubType({}, 'Lahar_Channels')).toBe('lahar');
  });

  it('parses multi-layer ogrinfo output cleanly', () => {
    const sample = [
      '1: Pyroclastic Density Current (Polygon)',
      '2: Lava Flow (3D Multi Polygon)',
      '3: Lahar Hazard Zone',
      '4: Pyroclastic Density Current (Polygon)',
    ].join('\n');

    expect(parseOgrinfoLayers(sample)).toEqual([
      'Pyroclastic Density Current',
      'Lava Flow',
      'Lahar Hazard Zone',
    ]);
  });

  it('preserves distinct identically named OSM POIs across Camiguin and splits intersecting road ways', () => {
    const data = {
      elements: [
        {
          type: 'node',
          id: 101,
          lat: 9.25,
          lon: 124.72,
          tags: { amenity: 'townhall', name: 'Barangay Hall' },
        },
        {
          type: 'node',
          id: 102,
          lat: 9.15,
          lon: 124.78,
          tags: { amenity: 'townhall', name: 'Barangay Hall' },
        },
        {
          type: 'node',
          id: 102,
          lat: 9.15,
          lon: 124.78,
          tags: { amenity: 'townhall', name: 'Barangay Hall' },
        },
        {
          type: 'way',
          id: 500,
          tags: { highway: 'primary', name: 'Camiguin Circumferential Road' },
          geometry: [
            { lon: 124.71, lat: 9.24 },
            { lon: 124.72, lat: 9.24 },
            { lon: 124.73, lat: 9.24 },
          ],
        },
        {
          type: 'way',
          id: 501,
          tags: { highway: 'secondary', name: 'Inland Spur' },
          geometry: [
            { lon: 124.72, lat: 9.24 },
            { lon: 124.72, lat: 9.22 },
          ],
        },
      ],
    };

    const { poiCollection, roadCollection } = normalizeOsmResponse(data, null, null);
    expect(poiCollection.features).toHaveLength(2);
    expect(poiCollection.features.map((f: { properties: { id: string } }) => f.properties.id)).toEqual([
      'osm-node-101',
      'osm-node-102',
    ]);
    for (const feat of poiCollection.features) {
      expect(feat.properties.verification_status).toBe('osm_unverified');
    }
    expect(roadCollection.features.map((e: { properties: { edge_id: string } }) => e.properties.edge_id)).toEqual([
      'osm-way-500-0',
      'osm-way-500-1',
      'osm-way-501-0',
    ]);
  });

  it('normalizes PSA/PSGC Polygon and MultiPolygon boundaries with interior centers and CAMIGUIN_BBOX validation', () => {
    const municityFc = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            adm3_psgc: 1001804000,
            adm3_en: 'Mambajao',
            geo_level: 'Mun',
          },
          geometry: {
            type: 'MultiPolygon',
            coordinates: [
              [
                [
                  [124.64, 9.21],
                  [124.77, 9.21],
                  [124.77, 9.25],
                  [124.64, 9.25],
                  [124.64, 9.21],
                ],
              ],
              [
                [
                  [124.652, 9.255],
                  [124.66, 9.255],
                  [124.66, 9.261],
                  [124.652, 9.261],
                  [124.652, 9.255],
                ],
              ],
            ],
          },
        },
        {
          type: 'Feature',
          properties: {
            adm3_psgc: 1001803000,
            adm3_en: 'Mahinog',
            geo_level: 'Mun',
          },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [124.76, 9.13],
                [124.795, 9.13],
                [124.795, 9.19],
                [124.76, 9.19],
                [124.76, 9.13],
              ],
            ],
          },
        },
      ],
    };

    const barangayFcs = [
      {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {
              adm3_psgc: 1001804000,
              adm4_psgc: 1001804001,
              adm4_en: 'Agoho',
              geo_level: 'Bgy',
            },
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [124.67, 9.23],
                  [124.7, 9.23],
                  [124.7, 9.25],
                  [124.67, 9.25],
                ],
              ],
            },
          },
          {
            type: 'Feature',
            properties: {
              adm3_psgc: 1001804000,
              adm4_psgc: 1001804015,
              adm4_en: 'Yumbing',
              geo_level: 'Bgy',
            },
            geometry: {
              type: 'MultiPolygon',
              coordinates: [
                [
                  [
                    [124.64, 9.22],
                    [124.665, 9.22],
                    [124.665, 9.242],
                    [124.64, 9.242],
                    [124.64, 9.22],
                  ],
                ],
                [
                  [
                    [124.652, 9.255],
                    [124.66, 9.255],
                    [124.66, 9.261],
                    [124.652, 9.261],
                    [124.652, 9.255],
                  ],
                ],
              ],
            },
          },
          {
            type: 'Feature',
            properties: {
              adm3_psgc: 1001804000,
              adm4_psgc: 1001804999,
              adm4_en: 'Ignored SubMun',
              geo_level: 'SubMun',
            },
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [124.67, 9.23],
                  [124.68, 9.23],
                  [124.68, 9.24],
                  [124.67, 9.24],
                  [124.67, 9.23],
                ],
              ],
            },
          },
        ],
      },
      {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {
              adm3_psgc: 1001803000,
              adm4_psgc: 1001803001,
              adm4_en: 'Benoni',
              geo_level: 'Bgy',
            },
            geometry: {
              type: 'MultiPolygon',
              coordinates: [
                // Concave C-shape whose bbox midpoint/centroid sits outside the ring.
                [
                  [
                    [124.77, 9.13],
                    [124.795, 9.13],
                    [124.795, 9.134],
                    [124.775, 9.134],
                    [124.775, 9.146],
                    [124.795, 9.146],
                    [124.795, 9.15],
                    [124.77, 9.15],
                    [124.77, 9.13],
                  ],
                ],
              ],
            },
          },
        ],
      },
    ];

    const normalized = normalizePsgcBoundaries(municityFc, barangayFcs);
    expect(normalized.type).toBe('FeatureCollection');
    expect(normalized.features).toHaveLength(5);

    const mambajao = normalized.features.find((f: { properties: { id: string } }) => f.properties.id === 'muni-mambajao');
    expect(mambajao?.geometry.type).toBe('MultiPolygon');
    expect(mambajao?.properties).toMatchObject({
      name: 'Mambajao',
      level: 'municipality',
      municipality: 'Mambajao',
      psgc_code: '1001804000',
    });

    const mahinog = normalized.features.find((f: { properties: { id: string } }) => f.properties.id === 'muni-mahinog');
    expect(mahinog?.geometry.type).toBe('Polygon');

    const agoho = normalized.features.find((f: { properties: { id: string } }) => f.properties.id === 'brgy-mambajao-agoho');
    expect(agoho?.geometry.type).toBe('Polygon');
    const agohoRing = agoho.geometry.coordinates[0];
    expect(agohoRing[0]).toEqual(agohoRing[agohoRing.length - 1]);

    const yumbing = normalized.features.find((f: { properties: { id: string } }) => f.properties.id === 'brgy-mambajao-yumbing');
    expect(yumbing?.geometry.type).toBe('MultiPolygon');

    for (const feature of normalized.features) {
      expect(booleanPointInPolygon(feature.properties.center, feature)).toBe(true);
    }

    expect(() =>
      normalizePsgcBoundaries({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { adm3_psgc: 1001804000, adm3_en: 'Outside' },
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [125.1, 9.2],
                  [125.2, 9.2],
                  [125.2, 9.3],
                  [125.1, 9.2],
                ],
              ],
            },
          },
        ],
      }),
    ).toThrow(/CAMIGUIN_BBOX/);
  });

  it('keeps dev_fixture on partial official extracts and preserves untouched category notes', () => {
    const dir = createTempDir();
    copyRealFixturesTo(dir);

    updateDatasetManifest(dir, {
      refreshedCategories: ['volcanic'],
      fileUpdates: {
        hazardsQuery: {
          path: '/data/camiguin-hazards-query.geojson',
          description: 'Normalized Camiguin polygon hazard query dataset.',
        },
      },
    });

    const partial = JSON.parse(
      fs.readFileSync(path.join(dir, 'dataset-manifest.json'), 'utf8'),
    );
    expect(partial.datasetMode).toBe('dev_fixture');
    expect(partial.categories.flood.note).toContain('dev fixture');
    expect(partial.categories.landslide.note).toContain('dev fixture');
    expect(partial.categories.storm_surge.note).toContain('dev fixture');
    expect(partial.categories.volcanic.note).not.toContain('dev fixture');
    expect(partial.files.hazardsQuery.path).toBe('/data/camiguin-hazards-query.geojson');

    // Even with --mark-official, fixture notes remaining must keep dev_fixture.
    updateDatasetManifest(dir, {
      refreshedCategories: ['volcanic'],
      markOfficial: true,
    });
    const stillPartial = JSON.parse(
      fs.readFileSync(path.join(dir, 'dataset-manifest.json'), 'utf8'),
    );
    expect(stillPartial.datasetMode).toBe('dev_fixture');

    // Refreshing all 4 categories clears all fixture notes and promotes to official_extract.
    updateDatasetManifest(dir, {
      refreshedCategories: ['flood', 'landslide', 'storm_surge', 'volcanic'],
    });
    const full = JSON.parse(
      fs.readFileSync(path.join(dir, 'dataset-manifest.json'), 'utf8'),
    );
    expect(full.datasetMode).toBe('official_extract');
    for (const cat of ['flood', 'landslide', 'storm_surge', 'volcanic']) {
      expect(full.categories[cat].note).not.toContain('dev fixture');
    }
  });
});
