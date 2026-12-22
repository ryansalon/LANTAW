import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// @ts-expect-error ESM verification script lives outside @lantaw/core src
import { verifyAssetsDirectory } from '../../../scripts/gis-pipeline/verify-assets.mjs';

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
