import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import booleanIntersects from '@turf/boolean-intersects';
import type {
  BoundaryFeatureCollection,
  DatasetManifest,
  HazardCategory,
  HazardFeatureCollection,
  HistoricalZoneFeatureCollection,
  PoiFeatureCollection,
  RoadEdgeFeatureCollection,
} from '../src/types';
import {
  CAMIGUIN_BBOX,
  CAMIGUIN_CENTER,
  CAMIGUIN_MUNICIPALITIES,
  FLY_TO_PRESETS,
  HAZARD_CATEGORIES,
  HIBOK_HIBOK_CRATER,
  SEISMIC_RADIUS_KM,
} from '../src/constants';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../../apps/web/public/data');
const MAX_ASSET_BYTES = 25 * 1024 * 1024;

function loadJson<T>(filename: string): T {
  const fullPath = path.join(DATA_DIR, filename);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
}

function collectPositions(coords: unknown, out: [number, number][] = []): [number, number][] {
  if (!Array.isArray(coords)) return out;
  if (coords.length >= 2 && typeof coords[0] === 'number' && typeof coords[1] === 'number') {
    out.push([coords[0], coords[1]]);
    return out;
  }
  for (const item of coords) {
    collectPositions(item, out);
  }
  return out;
}

function assertInBbox(pos: [number, number], bbox: [number, number, number, number], label: string) {
  const [lng, lat] = pos;
  const [minLng, minLat, maxLng, maxLat] = bbox;
  expect(lng, `${label} lng ${lng}`).toBeGreaterThanOrEqual(minLng);
  expect(lng, `${label} lng ${lng}`).toBeLessThanOrEqual(maxLng);
  expect(lat, `${label} lat ${lat}`).toBeGreaterThanOrEqual(minLat);
  expect(lat, `${label} lat ${lat}`).toBeLessThanOrEqual(maxLat);
}

function coordKey(pos: [number, number]): string {
  return `${pos[0].toFixed(5)},${pos[1].toFixed(5)}`;
}

describe('Camiguin constants and presets', () => {
  it('defines Camiguin spatial constants accurately', () => {
    expect(CAMIGUIN_BBOX).toEqual([124.55, 9.02, 124.9, 9.35]);
    expect(CAMIGUIN_CENTER).toEqual({ lat: 9.17, lng: 124.72 });
    expect(SEISMIC_RADIUS_KM).toBe(300);
    expect(HIBOK_HIBOK_CRATER).toEqual({ lat: 9.203, lng: 124.673 });
  });

  it('defines at least 11 fly-to presets covering all required locations', () => {
    expect(FLY_TO_PRESETS.length).toBeGreaterThanOrEqual(11);
    const labels = FLY_TO_PRESETS.map((p) => p.label.toLowerCase());
    const requiredSubstrings = [
      'mambajao',
      'mahinog',
      'guinsiliban',
      'sagay',
      'catarman',
      'hibok-hibok',
      'old vulcan',
      'sunken cemetery',
      'benoni port',
      'balbagon port',
      'guinsiliban port',
      'camiguin airport',
      'rpmh',
    ];
    for (const token of requiredSubstrings) {
      expect(
        labels.some((l) => l.includes(token)),
        `Expected a preset matching "${token}"`,
      ).toBe(true);
    }
    for (const preset of FLY_TO_PRESETS) {
      assertInBbox([preset.lng, preset.lat], CAMIGUIN_BBOX, `preset:${preset.id}`);
    }
  });
});

describe('Camiguin bundled dev fixtures', () => {
  const geojsonFiles = [
    'camiguin-boundaries.geojson',
    'camiguin-hazards-query.geojson',
    'camiguin-poi.geojson',
    'camiguin-roads.geojson',
    'camiguin-history.geojson',
  ];

  it('keeps every static asset strictly under 25 MiB and inside Camiguin bbox', () => {
    for (const file of [...geojsonFiles, 'dataset-manifest.json']) {
      const fullPath = path.join(DATA_DIR, file);
      expect(fs.existsSync(fullPath), `${file} exists`).toBe(true);
      expect(fs.statSync(fullPath).size, `${file} size`).toBeLessThan(MAX_ASSET_BYTES);
    }

    for (const file of geojsonFiles) {
      const fc = loadJson<{ type: string; features: Array<{ geometry: { coordinates: unknown } }> }>(file);
      expect(fc.type).toBe('FeatureCollection');
      expect(fc.features.length).toBeGreaterThan(0);
      for (const [idx, feature] of fc.features.entries()) {
        const positions = collectPositions(feature.geometry.coordinates);
        expect(positions.length).toBeGreaterThan(0);
        for (const pos of positions) {
          assertInBbox(pos, CAMIGUIN_BBOX, `${file}[${idx}]`);
        }
      }
    }
  });

  it('ships valid dataset-manifest.json covering all 4 hazard categories', () => {
    const manifest = loadJson<DatasetManifest>('dataset-manifest.json');
    expect(['dev_fixture', 'official_extract']).toContain(manifest.datasetMode);
    expect(typeof manifest.generatedAt).toBe('string');
    for (const cat of HAZARD_CATEGORIES) {
      expect(manifest.categories[cat]?.status).toBe('available');
      expect(manifest.categories[cat]?.agencies.length).toBeGreaterThan(0);
      expect(manifest.categories[cat]?.referenceYear).toBeGreaterThan(2000);
    }
    for (const file of geojsonFiles) {
      expect(
        Object.values(manifest.files).some((entry) => entry.path.endsWith(file)),
        `manifest lists ${file}`,
      ).toBe(true);
    }
  });

  it('includes all 5 municipalities and barangays with valid closed Polygon/MultiPolygon rings inside CAMIGUIN_BBOX', () => {
    const boundaries = loadJson<BoundaryFeatureCollection>('camiguin-boundaries.geojson');

    const municipalities = boundaries.features.filter((f) => f.properties.level === 'municipality');
    const barangays = boundaries.features.filter((f) => f.properties.level === 'barangay');

    expect(municipalities.length).toBe(5);
    const muniNames = new Set(municipalities.map((m) => m.properties.name));
    for (const name of CAMIGUIN_MUNICIPALITIES) {
      expect(muniNames.has(name), `municipality ${name}`).toBe(true);
    }
    expect(barangays.length).toBeGreaterThanOrEqual(13);

    const barangayMunis = new Set(barangays.map((b) => b.properties.municipality));
    for (const name of CAMIGUIN_MUNICIPALITIES) {
      expect(barangayMunis.has(name), `barangays cover ${name}`).toBe(true);
    }

    for (const feature of boundaries.features) {
      expect(['Polygon', 'MultiPolygon']).toContain(feature.geometry.type);
      const polygons =
        feature.geometry.type === 'Polygon'
          ? [feature.geometry.coordinates]
          : feature.geometry.coordinates;
      expect(polygons.length).toBeGreaterThan(0);
      for (const poly of polygons) {
        const ring = poly[0];
        expect(ring.length).toBeGreaterThanOrEqual(4);
        expect(ring[0]).toEqual(ring[ring.length - 1]);
      }
      for (const pos of collectPositions(feature.geometry.coordinates)) {
        assertInBbox(pos, CAMIGUIN_BBOX, `boundary:${feature.properties.id}`);
      }
      expect(
        booleanPointInPolygon(feature.properties.center, feature),
        `center inside ${feature.properties.id}`,
      ).toBe(true);
    }
  });

  it('covers all 4 hazard categories including overlapping UP NOAH and MGB landslide zones', () => {
    const hazards = loadJson<HazardFeatureCollection>('camiguin-hazards-query.geojson');
    const boundaries = loadJson<BoundaryFeatureCollection>('camiguin-boundaries.geojson');

    const seen = new Set<HazardCategory>();
    for (const feature of hazards.features) {
      seen.add(feature.properties.hazard_category);
      expect([1, 2, 3, 4]).toContain(feature.properties.severity_level);
      expect(['Low', 'Moderate', 'High', 'Very High']).toContain(feature.properties.severity_label);
      expect(feature.properties.source_agency.length).toBeGreaterThan(0);
      expect(feature.properties.reference_year).toBeGreaterThan(2000);
    }
    for (const cat of HAZARD_CATEGORIES) {
      expect(seen.has(cat), `hazard category ${cat}`).toBe(true);
    }

    const noahLandslides = hazards.features.filter(
      (f) =>
        f.properties.hazard_category === 'landslide' &&
        f.properties.source_agency === 'UP NOAH' &&
        f.properties.severity_label === 'Moderate',
    );
    const mgbLandslides = hazards.features.filter(
      (f) =>
        f.properties.hazard_category === 'landslide' &&
        f.properties.source_agency === 'MGB' &&
        f.properties.severity_label === 'High',
    );
    expect(noahLandslides.length).toBeGreaterThan(0);
    expect(mgbLandslides.length).toBeGreaterThan(0);

    const hasOverlap = noahLandslides.some((n) =>
      mgbLandslides.some((m) => booleanIntersects(n, m)),
    );
    expect(hasOverlap, 'UP NOAH Moderate and MGB High landslide polygons overlap').toBe(true);

    const stormSurges = hazards.features.filter((f) => f.properties.hazard_category === 'storm_surge');
    const coastalBarangays = boundaries.features.filter(
      (b) =>
        b.properties.level === 'barangay' &&
        ((b.properties.municipality === 'Mambajao' &&
          (b.properties.name.startsWith('Poblacion') || b.properties.name === 'Agoho')) ||
          (b.properties.municipality === 'Mahinog' && b.properties.name === 'Benoni')),
    );
    expect(coastalBarangays.length).toBe(3);
    for (const brgy of coastalBarangays) {
      expect(
        stormSurges.some((s) => booleanIntersects(brgy, s)),
        `storm surge overlaps ${brgy.properties.name}`,
      ).toBe(true);
    }
  });

  it('marks all OSM POIs as osm_unverified and places them inside Camiguin bbox', () => {
    const pois = loadJson<PoiFeatureCollection>('camiguin-poi.geojson');
    const muniNames = new Set<string>(CAMIGUIN_MUNICIPALITIES);

    expect(pois.features.length).toBeGreaterThanOrEqual(12);
    const categories = new Set(pois.features.map((f) => f.properties.category));
    expect(categories.has('hospital')).toBe(true);
    expect(categories.has('school') || categories.has('barangay_hall') || categories.has('evacuation_center')).toBe(true);

    for (const poi of pois.features) {
      expect(poi.properties.verification_status).toBe('osm_unverified');
      expect(poi.properties.name.trim().length).toBeGreaterThan(0);
      assertInBbox(
        poi.geometry.coordinates as [number, number],
        CAMIGUIN_BBOX,
        `poi:${poi.properties.id}`,
      );
      if (poi.properties.municipality !== 'Unknown') {
        expect(
          muniNames.has(poi.properties.municipality),
          `valid municipality for ${poi.properties.name}: ${poi.properties.municipality}`,
        ).toBe(true);
      }
    }
  });

  it('provides a connected routable road network with hazard tags synced to intersections', () => {
    const roads = loadJson<RoadEdgeFeatureCollection>('camiguin-roads.geojson');
    const ringEdges = roads.features.filter((e) => e.properties.is_circumferential);
    const spurEdges = roads.features.filter((e) => !e.properties.is_circumferential);

    expect(roads.features.length).toBeGreaterThanOrEqual(10);
    expect(ringEdges.length).toBeGreaterThanOrEqual(1);

    const ringDegree = new Map<string, number>();
    for (const edge of roads.features) {
      expect(edge.properties.edge_id.trim().length).toBeGreaterThan(0);
      expect(edge.properties.length_m).toBeGreaterThan(0);
      expect(edge.geometry.coordinates.length).toBeGreaterThanOrEqual(2);
    }
    for (const edge of ringEdges) {
      const coords = edge.geometry.coordinates;
      const start = coordKey(coords[0] as [number, number]);
      const end = coordKey(coords[coords.length - 1] as [number, number]);
      if (edge.properties.is_circumferential) {
        ringDegree.set(start, (ringDegree.get(start) ?? 0) + 1);
        ringDegree.set(end, (ringDegree.get(end) ?? 0) + 1);
      }
    }

    const buildAdj = (excludeIds: Set<string>) => {
      const adj = new Map<string, string[]>();
      for (const edge of roads.features) {
        if (excludeIds.has(edge.properties.edge_id)) continue;
        const coords = edge.geometry.coordinates;
        const a = coordKey(coords[0] as [number, number]);
        const b = coordKey(coords[coords.length - 1] as [number, number]);
        adj.set(a, [...(adj.get(a) ?? []), b]);
        adj.set(b, [...(adj.get(b) ?? []), a]);
      }
      return adj;
    };

    const reachableCount = (adj: Map<string, string[]>, start: string) => {
      const visited = new Set<string>([start]);
      const queue = [start];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const next of adj.get(cur) ?? []) {
          if (!visited.has(next)) {
            visited.add(next);
            queue.push(next);
          }
        }
      }
      return visited.size;
    };

    const allNodes = new Set<string>();
    for (const edge of roads.features) {
      allNodes.add(coordKey(edge.geometry.coordinates[0] as [number, number]));
      allNodes.add(
        coordKey(edge.geometry.coordinates[edge.geometry.coordinates.length - 1] as [number, number]),
      );
    }

    const fullAdj = buildAdj(new Set());
    const isSimpleRingFixture =
      ringEdges.length >= 8 &&
      spurEdges.length >= 2 &&
      [...ringDegree.values()].every((deg) => deg === 2);

    if (isSimpleRingFixture) {
      const startNode = [...ringDegree.keys()][0];
      expect(reachableCount(fullAdj, startNode)).toBe(allNodes.size);

      for (const spur of spurEdges) {
        const coords = spur.geometry.coordinates;
        const a = coordKey(coords[0] as [number, number]);
        const b = coordKey(coords[coords.length - 1] as [number, number]);
        expect(
          ringDegree.has(a) || ringDegree.has(b),
          `spur ${spur.properties.edge_id} attaches to ring`,
        ).toBe(true);
      }

      // Blocking 1 circumferential edge keeps the full graph connected (detour possible).
      expect(reachableCount(buildAdj(new Set([ringEdges[0].properties.edge_id])), startNode)).toBe(
        allNodes.size,
      );

      // Blocking 2 opposite circumferential edges disconnects the ring.
      const oppositeIdx = Math.floor(ringEdges.length / 2);
      const twoBlocked = new Set([
        ringEdges[0].properties.edge_id,
        ringEdges[oppositeIdx].properties.edge_id,
      ]);
      expect(reachableCount(buildAdj(twoBlocked), startNode)).toBeLessThan(allNodes.size);
    } else {
      // Real OSM graphs contain cross-streets/T-junctions and occasional isolated cul-de-sacs.
      const visitedAll = new Set<string>();
      let largestComponent = 0;
      for (const node of allNodes) {
        if (visitedAll.has(node)) continue;
        const queue = [node];
        visitedAll.add(node);
        let size = 0;
        while (queue.length > 0) {
          const cur = queue.shift()!;
          size += 1;
          for (const next of fullAdj.get(cur) ?? []) {
            if (!visitedAll.has(next)) {
              visitedAll.add(next);
              queue.push(next);
            }
          }
        }
        if (size > largestComponent) largestComponent = size;
      }
      expect(largestComponent).toBeGreaterThanOrEqual(Math.ceil(allNodes.size * 0.5));
    }

    // Every road edge's hazards[] matches exact polygon intersections in camiguin-hazards-query.geojson.
    const hazards = loadJson<HazardFeatureCollection>('camiguin-hazards-query.geojson');
    for (const edge of roads.features) {
      const actual = [
        ...new Set(
          hazards.features
            .filter((h) => booleanIntersects(edge, h))
            .map((h) => h.properties.hazard_category),
        ),
      ].sort();
      const tagged = [...edge.properties.hazards].sort();
      expect(tagged, `${edge.properties.edge_id} hazards[] matches intersections`).toEqual(actual);
    }
    expect(roads.features.some((e) => e.properties.hazards.length === 0)).toBe(true);
  });

  it('marks 2001, 1951, and 1871 historical overlays as illustrative', () => {
    const history = loadJson<HistoricalZoneFeatureCollection>('camiguin-history.geojson');
    const eras = new Set(history.features.map((f) => f.properties.era));
    expect(eras.has('2001')).toBe(true);
    expect(eras.has('1951')).toBe(true);
    expect(eras.has('1871')).toBe(true);
    for (const feature of history.features) {
      expect(feature.properties.verification_status).toBe('illustrative');
      expect(feature.properties.summary.length).toBeGreaterThan(0);
      expect(feature.properties.impact_notes.length).toBeGreaterThan(0);
    }
  });
});
