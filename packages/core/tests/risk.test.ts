import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import distance from '@turf/distance';
import type {
  BoundaryFeatureCollection,
  DatasetManifest,
  HazardFeatureCollection,
  PoiFeatureCollection,
} from '../src/types';
import { DEFAULT_DISCLAIMER, HIBOK_HIBOK_CRATER } from '../src/constants';
import {
  evaluateAreaRisk,
  evaluatePointRisk,
  findBarangayAtPoint,
  findNearestFacilities,
  isWithinCamiguinBounds,
  translateHazardCategory,
} from '../src/index';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../../apps/web/public/data');

function loadJson<T>(filename: string): T {
  const fullPath = path.join(DATA_DIR, filename);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
}

const boundaries = loadJson<BoundaryFeatureCollection>('camiguin-boundaries.geojson');
const hazards = loadJson<HazardFeatureCollection>('camiguin-hazards-query.geojson');
const pois = loadJson<PoiFeatureCollection>('camiguin-poi.geojson');
const baseManifest = loadJson<DatasetManifest>('dataset-manifest.json');

function cloneManifestWithUnavailableVolcanic(): DatasetManifest {
  return {
    ...baseManifest,
    categories: {
      ...baseManifest.categories,
      volcanic: {
        status: 'unavailable',
        agencies: [],
        note: 'Official volcanic dataset omitted for test.',
      },
    },
  };
}

describe('isWithinCamiguinBounds', () => {
  it('accepts points inside Camiguin bbox including boundary edges', () => {
    expect(isWithinCamiguinBounds({ lat: 9.17, lng: 124.72 })).toBe(true);
    expect(isWithinCamiguinBounds({ lat: 9.02, lng: 124.55 })).toBe(true);
    expect(isWithinCamiguinBounds({ lat: 9.35, lng: 124.9 })).toBe(true);
  });

  it('rejects points outside Camiguin bbox or non-finite coordinates', () => {
    expect(isWithinCamiguinBounds({ lat: 14.5995, lng: 120.9842 })).toBe(false);
    expect(isWithinCamiguinBounds({ lat: 9.0199, lng: 124.72 })).toBe(false);
    expect(isWithinCamiguinBounds({ lat: 9.17, lng: 124.9001 })).toBe(false);
    expect(isWithinCamiguinBounds({ lat: Number.NaN, lng: 124.72 })).toBe(false);
  });
});

describe('translateHazardCategory', () => {
  it('returns plain-English copy for present, clear, and unavailable states', () => {
    const present = translateHazardCategory('landslide', 3, 'present');
    expect(present.headline).toMatch(/high/i);
    expect(present.headline).toMatch(/landslide/i);
    expect(present.guidance.length).toBeGreaterThan(20);

    const clear = translateHazardCategory('flood', null, 'clear');
    expect(clear.headline).toMatch(/not in mapped hazard zone/i);
    expect(clear.guidance.length).toBeGreaterThan(10);

    const unavailable = translateHazardCategory('volcanic', null, 'unavailable');
    expect(unavailable.headline).toMatch(/unavailable/i);
    expect(unavailable.headline).not.toMatch(/not in mapped hazard zone|clear|safe/i);
    expect(unavailable.guidance).toMatch(/verify with MDRRMO\/PHIVOLCS/i);
  });
});

describe('findBarangayAtPoint', () => {
  it('returns barangay, municipality, and id for a point inside a barangay polygon', () => {
    const match = findBarangayAtPoint({ lat: 9.247, lng: 124.7219 }, boundaries);
    expect(match).toEqual({
      barangay: 'Poblacion (Mambajao)',
      municipality: 'Mambajao',
      id: 'brgy-mambajao-poblacion',
    });
  });

  it('returns null for an offshore point or a point outside dev-fixture barangays', () => {
    expect(findBarangayAtPoint({ lat: 9.03, lng: 124.56 }, boundaries)).toBeNull();
    expect(findBarangayAtPoint({ lat: 9.205, lng: 124.705 }, boundaries)).toBeNull();
  });
});

describe('findNearestFacilities', () => {
  it('returns nearest hospital and nearest refuge with osm_unverified status and accurate coordinates', () => {
    const origin = { lat: 9.152, lng: 124.782 }; // Mahinog area
    const result = findNearestFacilities(origin, pois);

    expect(result.nearestHospital).not.toBeNull();
    expect(result.nearestHospital?.category).toBe('hospital');
    expect(result.nearestHospital?.verification_status).toBe('osm_unverified');
    expect(result.nearestHospital?.lat).toBeGreaterThan(9.0);
    expect(result.nearestHospital?.lng).toBeGreaterThan(124.5);
    expect(result.nearestHospital?.distanceKm).toBeGreaterThan(0);

    expect(result.nearestRefuge).not.toBeNull();
    expect(['evacuation_center', 'hospital', 'school', 'barangay_hall']).toContain(
      result.nearestRefuge?.category,
    );
    expect(result.nearestRefuge?.name).toBe('Mahinog Central School');
    expect(result.nearestRefuge?.verification_status).toBe('osm_unverified');
    expect(result.nearestRefuge!.distanceKm).toBeLessThan(result.nearestHospital!.distanceKm);
  });

  it('returns nulls when no matching POIs exist', () => {
    const emptyPois: PoiFeatureCollection = { type: 'FeatureCollection', features: [] };
    expect(findNearestFacilities({ lat: 9.17, lng: 124.72 }, emptyPois)).toEqual({
      nearestHospital: null,
      nearestRefuge: null,
    });
  });
});

describe('evaluatePointRisk', () => {
  it('returns out_of_bounds with empty categories and null distances for Manila', () => {
    const report = evaluatePointRisk(
      { lat: 14.5995, lng: 120.9842, elevationM: 12, slopeDeg: 1 },
      { hazards, boundaries, pois, manifest: baseManifest },
    );

    expect(report.locationStatus).toBe('out_of_bounds');
    expect(report.categories).toEqual([]);
    expect(report.nearestHospital).toBeNull();
    expect(report.nearestRefuge).toBeNull();
    expect(report.distanceToHibokHibokKm).toBeNull();
    expect(report.barangay).toBeNull();
    expect(report.municipality).toBeNull();
    expect(report.disclaimer).toBe(DEFAULT_DISCLAIMER);
  });

  it('returns offshore with empty categories and never falsely claims clear', () => {
    const report = evaluatePointRisk(
      { lat: 9.03, lng: 124.56, elevationM: 0, slopeDeg: 0 },
      { hazards, boundaries, pois, manifest: baseManifest },
    );

    expect(report.locationStatus).toBe('offshore');
    expect(report.categories).toEqual([]);
    expect(report.barangay).toBeNull();
    expect(report.municipality).toBeNull();
    expect(report.overallHeadline).not.toMatch(/not in mapped hazard zone/i);
    expect(report.disclaimer).toBe(DEFAULT_DISCLAIMER);
  });

  it('evaluates all 4 categories in canonical order and reports clear when available and unmatched', () => {
    const report = evaluatePointRisk(
      { lat: 9.122, lng: 124.661, elevationM: 45, slopeDeg: 6 }, // Tangaro center
      { hazards, boundaries, pois, manifest: baseManifest },
    );

    expect(report.locationStatus).toBe('on_island');
    expect(report.barangay).toBe('Tangaro');
    expect(report.municipality).toBe('Catarman');
    expect(report.categories.map((c) => c.category)).toEqual([
      'volcanic',
      'landslide',
      'flood',
      'storm_surge',
    ]);
    for (const cat of report.categories) {
      expect(cat.status).toBe('clear');
      expect(cat.highestSeverityLevel).toBeNull();
      expect(cat.highestSeverityLabel).toBeNull();
      expect(cat.headline).toMatch(/not in mapped hazard zone/i);
    }
    expect(report.disclaimer).toBe(DEFAULT_DISCLAIMER);
  });

  it('reports unavailable (never clear) with MDRRMO/PHIVOLCS guidance when volcanic dataset is unavailable', () => {
    const report = evaluatePointRisk(
      { lat: 9.122, lng: 124.661, elevationM: 45, slopeDeg: 6 },
      { hazards, boundaries, pois, manifest: cloneManifestWithUnavailableVolcanic() },
    );

    const volcanic = report.categories.find((c) => c.category === 'volcanic');
    expect(volcanic).toBeDefined();
    expect(volcanic?.status).toBe('unavailable');
    expect(volcanic?.highestSeverityLevel).toBeNull();
    expect(volcanic?.headline).not.toMatch(/not in mapped hazard zone/i);
    expect(volcanic?.guidance).toMatch(/verify with MDRRMO\/PHIVOLCS/i);
    expect(report.overallHeadline).not.toMatch(/all clear|not in mapped hazard zones/i);
  });

  it('preserves multi-agency overlap (UP NOAH + MGB) and surfaces highest severity inside municipality outside barangay fixture', () => {
    const point = { lat: 9.205, lng: 124.705 };
    const report = evaluatePointRisk(
      { ...point, elevationM: 680, slopeDeg: 28 },
      { hazards, boundaries, pois, manifest: baseManifest },
    );

    expect(report.locationStatus).toBe('on_island');
    expect(report.municipality).toBe('Mambajao');
    expect(report.barangay).toBeNull();
    expect(report.elevationM).toBe(680);
    expect(report.slopeDeg).toBe(28);

    const landslide = report.categories.find((c) => c.category === 'landslide');
    expect(landslide).toBeDefined();
    expect(landslide?.status).toBe('present');
    expect(landslide?.highestSeverityLevel).toBe(3);
    expect(landslide?.highestSeverityLabel).toBe('High');
    expect(landslide?.agencies).toEqual(expect.arrayContaining(['UP NOAH', 'MGB']));
    expect(landslide?.referenceYears.length).toBeGreaterThanOrEqual(2);
    expect(landslide?.subTypes).toContain('rain_induced');

    const expectedCraterKm = distance(
      [point.lng, point.lat],
      [HIBOK_HIBOK_CRATER.lng, HIBOK_HIBOK_CRATER.lat],
      { units: 'kilometers' },
    );
    expect(report.distanceToHibokHibokKm).toBeGreaterThan(0);
    expect(report.distanceToHibokHibokKm).toBeCloseTo(expectedCraterKm, 4);

    expect(report.nearestHospital?.verification_status).toBe('osm_unverified');
    expect(report.nearestRefuge?.verification_status).toBe('osm_unverified');
  });
});

describe('evaluateAreaRisk', () => {
  it('intersects the full coastal barangay polygon so storm_surge is present', () => {
    const report = evaluateAreaRisk('brgy-mambajao-agoho', {
      hazards,
      boundaries,
      manifest: baseManifest,
    });

    expect(report).not.toBeNull();
    expect(report?.boundaryId).toBe('brgy-mambajao-agoho');
    expect(report?.name).toBe('Agoho');
    expect(report?.municipality).toBe('Mambajao');
    expect(report?.locationType).toBe('barangay');
    expect(report?.categories.map((c) => c.category)).toEqual([
      'volcanic',
      'landslide',
      'flood',
      'storm_surge',
    ]);

    const surge = report?.categories.find((c) => c.category === 'storm_surge');
    expect(surge?.status).toBe('present');
    expect(surge?.agencies).toContain('UP NOAH');
    expect(report?.disclaimer).toBe(DEFAULT_DISCLAIMER);
  });

  it('works for municipality boundaries and respects unavailable manifest status', () => {
    const report = evaluateAreaRisk('muni-mambajao', {
      hazards,
      boundaries,
      manifest: cloneManifestWithUnavailableVolcanic(),
    });

    expect(report).not.toBeNull();
    expect(report?.locationType).toBe('municipality');
    expect(report?.name).toBe('Mambajao');

    const volcanic = report?.categories.find((c) => c.category === 'volcanic');
    expect(volcanic?.status).toBe('unavailable');
    expect(volcanic?.guidance).toMatch(/verify with MDRRMO\/PHIVOLCS/i);

    const landslide = report?.categories.find((c) => c.category === 'landslide');
    expect(landslide?.status).toBe('present');
    expect(landslide?.agencies).toEqual(expect.arrayContaining(['UP NOAH', 'MGB']));
  });

  it('returns null for an unknown boundaryId', () => {
    const report = evaluateAreaRisk('brgy-does-not-exist', {
      hazards,
      boundaries,
      manifest: baseManifest,
    });
    expect(report).toBeNull();
  });
});
