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
  getDisclaimer,
  isWithinCamiguinBounds,
  translateHazardCategory,
  translateOverallHeadline,
  translateSlopeSteepness,
} from '../src/index';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, './fixtures');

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

  it('supports MultiPolygon boundaries (e.g., coastal barangay with offshore islet)', () => {
    const multiBoundaries: BoundaryFeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            id: 'brgy-mambajao-yumbing-multi',
            name: 'Yumbing',
            level: 'barangay',
            municipality: 'Mambajao',
            psgc_code: '1001804015',
            center: [124.655, 9.235],
          },
          geometry: {
            type: 'MultiPolygon',
            coordinates: [
              [
                [
                  [124.645, 9.225],
                  [124.665, 9.225],
                  [124.665, 9.242],
                  [124.645, 9.242],
                  [124.645, 9.225],
                ],
              ],
              [
                [
                  [124.652, 9.254],
                  [124.66, 9.254],
                  [124.66, 9.261],
                  [124.652, 9.261],
                  [124.652, 9.254],
                ],
              ],
            ],
          },
        },
      ],
    };

    const isletPoint = { lat: 9.257, lng: 124.656 };
    expect(findBarangayAtPoint(isletPoint, multiBoundaries)).toEqual({
      barangay: 'Yumbing',
      municipality: 'Mambajao',
      id: 'brgy-mambajao-yumbing-multi',
    });

    const pointReport = evaluatePointRisk(
      { ...isletPoint, elevationM: 2, slopeDeg: 1 },
      { hazards, boundaries: multiBoundaries, pois, manifest: baseManifest },
    );
    expect(pointReport.locationStatus).toBe('on_island');
    expect(pointReport.barangay).toBe('Yumbing');
    expect(pointReport.municipality).toBe('Mambajao');

    const areaReport = evaluateAreaRisk('brgy-mambajao-yumbing-multi', {
      hazards,
      boundaries: multiBoundaries,
      manifest: baseManifest,
    });
    expect(areaReport).not.toBeNull();
    expect(areaReport?.name).toBe('Yumbing');
  });

  it('supports Cebuano (ceb) localization while keeping omitted lang identical to en', () => {
    const enDefault = evaluateAreaRisk('brgy-mambajao-agoho', {
      hazards,
      boundaries,
      manifest: baseManifest,
    });
    const enExplicit = evaluateAreaRisk(
      'brgy-mambajao-agoho',
      { hazards, boundaries, manifest: baseManifest },
      'en',
    );
    expect(enDefault).toEqual(enExplicit);

    const cebReport = evaluateAreaRisk(
      'brgy-mambajao-agoho',
      { hazards, boundaries, manifest: baseManifest },
      'ceb',
    );
    expect(cebReport).not.toBeNull();
    expect(cebReport?.disclaimer).toBe(getDisclaimer('ceb'));
    expect(cebReport?.overallHeadline).toMatch(/namapa nga hazard/i);

    const surge = cebReport?.categories.find((c) => c.category === 'storm_surge');
    expect(surge?.status).toBe('present');
    expect(surge?.headline).toMatch(/Dagkong Balod \/ Storm Surge/i);

    const unavailableArea = evaluateAreaRisk(
      'muni-mambajao',
      { hazards, boundaries, manifest: cloneManifestWithUnavailableVolcanic() },
      'ceb',
    );
    const volcanic = unavailableArea?.categories.find((c) => c.category === 'volcanic');
    expect(volcanic?.status).toBe('unavailable');
    expect(volcanic?.guidance).toContain(
      'Walay opisyal nga datos nga makita — palihug susiha sa Camiguin MDRRMO/PHIVOLCS',
    );
  });
});

describe('Cebuano / Bisaya localization helpers', () => {
  it('translates all 4 hazard categories, severities, clear, and unavailable in ceb', () => {
    expect(translateHazardCategory('volcanic', 4, 'present', 'ceb').headline).toMatch(
      /Taas Kaayo.*Bulkan \/ Mt\. Hibok-Hibok/i,
    );
    expect(translateHazardCategory('landslide', 3, 'present', 'ceb').headline).toMatch(
      /Taas.*Pagdahili sa Yuta/i,
    );
    expect(translateHazardCategory('flood', 2, 'present', 'ceb').headline).toMatch(
      /Kasarangan.*Baha/i,
    );
    expect(translateHazardCategory('storm_surge', 1, 'present', 'ceb').headline).toMatch(
      /Ubos.*Dagkong Balod \/ Storm Surge/i,
    );

    const clearCeb = translateHazardCategory('flood', null, 'clear', 'ceb');
    expect(clearCeb.headline).toBe('Wala sa namapa nga hazard zone');
    expect(clearCeb.guidance).toMatch(/kanal|bakilid/i);

    const unavailCeb = translateHazardCategory('volcanic', null, 'unavailable', 'ceb');
    expect(unavailCeb.headline).not.toMatch(/Wala sa namapa/i);
    expect(unavailCeb.guidance).toContain(
      'Walay opisyal nga datos nga makita — palihug susiha sa Camiguin MDRRMO/PHIVOLCS',
    );

    expect(translateHazardCategory('landslide', 3, 'present')).toEqual(
      translateHazardCategory('landslide', 3, 'present', 'en'),
    );
  });

  it('provides English and Cebuano disclaimers via getDisclaimer', () => {
    expect(getDisclaimer()).toBe(DEFAULT_DISCLAIMER);
    expect(getDisclaimer('en')).toBe(DEFAULT_DISCLAIMER);
    const ceb = getDisclaimer('ceb');
    expect(ceb).not.toBe(DEFAULT_DISCLAIMER);
    expect(ceb).toMatch(/Camiguin PDRRMO/i);
    expect(ceb).toMatch(/MDRRMO/i);
    expect(ceb).toMatch(/PHIVOLCS/i);
  });

  it('localizes overall headline in en and ceb without claiming clear when unavailable', () => {
    expect(
      translateOverallHeadline(
        [
          { status: 'clear', highestSeverityLevel: null },
          { status: 'clear', highestSeverityLevel: null },
        ],
        'ceb',
      ),
    ).toBe('Wala sa namapa nga hazard zone');

    expect(
      translateOverallHeadline(
        [
          { status: 'clear', highestSeverityLevel: null },
          { status: 'unavailable', highestSeverityLevel: null },
        ],
        'ceb',
      ),
    ).not.toMatch(/^Wala sa namapa nga hazard zone$/i);

    expect(
      translateOverallHeadline(
        [
          { status: 'present', highestSeverityLevel: 3 },
          { status: 'unavailable', highestSeverityLevel: null },
        ],
        'ceb',
      ),
    ).toMatch(/Taas/i);

    expect(
      translateOverallHeadline(
        [{ status: 'present', highestSeverityLevel: 2 }],
        'en',
      ),
    ).toBe('Moderate hazard exposure in 1 mapped category');
  });

  it('evaluates point risk in ceb for on_island, offshore, out_of_bounds, clear, and unavailable', () => {
    const outOfBounds = evaluatePointRisk(
      { lat: 14.5995, lng: 120.9842, elevationM: 12, slopeDeg: 1 },
      { hazards, boundaries, pois, manifest: baseManifest },
      'ceb',
    );
    expect(outOfBounds.overallHeadline).toMatch(/Camiguin/i);
    expect(outOfBounds.overallHeadline).not.toBe('Outside Camiguin Island coverage');
    expect(outOfBounds.disclaimer).toBe(getDisclaimer('ceb'));

    const offshore = evaluatePointRisk(
      { lat: 9.03, lng: 124.56, elevationM: 0, slopeDeg: 0 },
      { hazards, boundaries, pois, manifest: baseManifest },
      'ceb',
    );
    expect(offshore.overallHeadline).not.toMatch(/Wala sa namapa/i);
    expect(offshore.disclaimer).toBe(getDisclaimer('ceb'));

    const clearOnIsland = evaluatePointRisk(
      { lat: 9.122, lng: 124.661, elevationM: 45, slopeDeg: 6 },
      { hazards, boundaries, pois, manifest: baseManifest },
      'ceb',
    );
    expect(clearOnIsland.overallHeadline).toBe('Wala sa namapa nga hazard zone');
    for (const cat of clearOnIsland.categories) {
      expect(cat.headline).toBe('Wala sa namapa nga hazard zone');
    }

    const unavailableOnIsland = evaluatePointRisk(
      { lat: 9.122, lng: 124.661, elevationM: 45, slopeDeg: 6 },
      { hazards, boundaries, pois, manifest: cloneManifestWithUnavailableVolcanic() },
      'ceb',
    );
    const volcanic = unavailableOnIsland.categories.find((c) => c.category === 'volcanic');
    expect(volcanic?.guidance).toContain(
      'Walay opisyal nga datos nga makita — palihug susiha sa Camiguin MDRRMO/PHIVOLCS',
    );
    expect(unavailableOnIsland.overallHeadline).not.toBe('Wala sa namapa nga hazard zone');
  });

  it('translates slope steepness bands in en and ceb', () => {
    expect(translateSlopeSteepness(null, 'en')).toEqual({ band: 'unknown', label: 'N/A' });
    expect(translateSlopeSteepness(null, 'ceb')).toEqual({ band: 'unknown', label: 'Walay datos' });
    expect(translateSlopeSteepness(Number.NaN, 'ceb')).toEqual({
      band: 'unknown',
      label: 'Walay datos',
    });
    expect(translateSlopeSteepness(5, 'en')).toEqual({ band: 'gentle', label: 'Gentle' });
    expect(translateSlopeSteepness(5, 'ceb')).toEqual({
      band: 'gentle',
      label: 'Patag o Hinay nga Bakilid',
    });
    expect(translateSlopeSteepness(12, 'en')).toEqual({ band: 'moderate', label: 'Moderate' });
    expect(translateSlopeSteepness(12, 'ceb')).toEqual({
      band: 'moderate',
      label: 'Kasarangan nga Bakilid',
    });
    expect(translateSlopeSteepness(24, 'en')).toEqual({ band: 'steep', label: 'Steep' });
    expect(translateSlopeSteepness(24, 'ceb')).toEqual({ band: 'steep', label: 'Bakilid' });
    expect(translateSlopeSteepness(35, 'en')).toEqual({ band: 'very_steep', label: 'Very Steep' });
    expect(translateSlopeSteepness(35, 'ceb')).toEqual({
      band: 'very_steep',
      label: 'Grabe ka Bakilid',
    });
  });
});
