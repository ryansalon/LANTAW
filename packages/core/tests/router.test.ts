import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  HazardFeatureCollection,
  PoiFeature,
  PoiFeatureCollection,
  RoadEdgeFeatureCollection,
} from '../src/types';
import { buildRoadGraph, findEvacuationRoute, findTopEvacuationRoutes } from '../src/index';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, './fixtures');

function loadJson<T>(filename: string): T {
  const fullPath = path.join(DATA_DIR, filename);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
}

const roads = loadJson<RoadEdgeFeatureCollection>('camiguin-roads.geojson');
const pois = loadJson<PoiFeatureCollection>('camiguin-poi.geojson');
const hazards = loadJson<HazardFeatureCollection>('camiguin-hazards-query.geojson');
const camiguinGraph = buildRoadGraph(roads);

function getPoi(id: string): PoiFeature {
  const found = pois.features.find((feature) => feature.properties.id === id);
  if (!found) {
    throw new Error(`POI not found in fixture: ${id}`);
  }
  return found;
}

function makeSyntheticPoi(
  id: string,
  lng: number,
  lat: number,
  category: PoiFeature['properties']['category'] = 'evacuation_center',
): PoiFeature {
  return {
    type: 'Feature',
    properties: {
      id,
      name: `Shelter ${id}`,
      category,
      municipality: 'Mambajao',
      barangay: 'Poblacion (Mambajao)',
      verification_status: 'osm_unverified',
    },
    geometry: {
      type: 'Point',
      coordinates: [lng, lat],
    },
  };
}

function makeHazardPolygon(
  lng: number,
  lat: number,
  category: HazardFeatureCollection['features'][number]['properties']['hazard_category'],
  delta = 0.002,
): HazardFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {
          hazard_category: category,
          sub_type: `${category}_test`,
          severity_level: 3,
          severity_label: 'High',
          source_agency: 'UP NOAH',
          reference_year: 2023,
        },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [lng - delta, lat - delta],
              [lng + delta, lat - delta],
              [lng + delta, lat + delta],
              [lng - delta, lat + delta],
              [lng - delta, lat - delta],
            ],
          ],
        },
      },
    ],
  };
}

describe('buildRoadGraph', () => {
  it('builds nodes, edges, and undirected adjacency from Camiguin road fixtures', () => {
    expect(camiguinGraph.edges.size).toBe(16);
    expect(camiguinGraph.nodes.size).toBe(16);
    expect(camiguinGraph.adjacency.size).toBe(16);

    const mamKey = '124.72190,9.25040';
    const mamAdj = camiguinGraph.adjacency.get(mamKey);
    expect(mamAdj).toBeDefined();
    expect(mamAdj!.map((entry) => entry.edgeId).sort()).toEqual([
      'edge-circ-ago-mam',
      'edge-circ-mam-bal',
      'edge-spur-mambajao-inland',
    ]);
  });

  it('snaps shared junctions to 5 decimal places', () => {
    const slightlyOffsetRoads: RoadEdgeFeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            edge_id: 'e1',
            name: 'Road 1',
            highway_class: 'primary',
            is_circumferential: false,
            length_m: 1000,
            hazards: [],
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [124.700001, 9.200001],
              [124.710001, 9.200004],
            ],
          },
        },
        {
          type: 'Feature',
          properties: {
            edge_id: 'e2',
            name: 'Road 2',
            highway_class: 'primary',
            is_circumferential: false,
            length_m: 1200,
            hazards: [],
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [124.710004, 9.199999],
              [124.72, 9.2],
            ],
          },
        },
      ],
    };

    const graph = buildRoadGraph(slightlyOffsetRoads);
    expect(graph.nodes.size).toBe(3);
    expect(graph.adjacency.get('124.71000,9.20000')).toHaveLength(2);
  });

  it('ignores duplicate edge_id entries without creating stale adjacency or orphan nodes', () => {
    const duplicateRoads: RoadEdgeFeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            edge_id: 'dup-edge',
            name: 'First Segment',
            highway_class: 'primary',
            is_circumferential: false,
            length_m: 1000,
            hazards: [],
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [124.7, 9.2],
              [124.71, 9.2],
            ],
          },
        },
        {
          type: 'Feature',
          properties: {
            edge_id: 'dup-edge',
            name: 'Duplicate Segment',
            highway_class: 'secondary',
            is_circumferential: false,
            length_m: 2500,
            hazards: ['flood'],
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [124.72, 9.21],
              [124.73, 9.21],
            ],
          },
        },
      ],
    };

    const graph = buildRoadGraph(duplicateRoads);
    expect(graph.edges.size).toBe(1);
    expect(graph.edges.get('dup-edge')?.lengthM).toBe(1000);
    expect(graph.edges.get('dup-edge')?.feature.properties.name).toBe('First Segment');
    expect(graph.nodes.size).toBe(2);
    expect(graph.nodes.has('124.72000,9.21000')).toBe(false);
    expect(graph.adjacency.get('124.70000,9.20000')).toEqual([
      { to: '124.71000,9.20000', edgeId: 'dup-edge' },
    ]);
  });
});

describe('findEvacuationRoute', () => {
  it('routes along reversed undirected edge geometry to the nearest refuge with ETA and osm_unverified status', () => {
    // Mambajao inland spur tip -> reverses edge-spur-mambajao-inland to Mambajao town refuges
    const result = findEvacuationRoute({
      origin: { lat: 9.208, lng: 124.7035 },
      graph: camiguinGraph,
      destinations: pois.features,
      blockedEdgeIds: [],
      hazards,
    });

    expect(result.status).toBe('ok');
    expect(result.destination).not.toBeNull();
    expect(['evacuation_center', 'hospital', 'school', 'barangay_hall']).toContain(
      result.destination?.category,
    );
    expect(result.destination?.verification_status).toBe('osm_unverified');
    expect(result.distanceMeters).toBe(5158);
    expect(result.estimatedDriveMinutes).toBe(10);
    expect(result.estimatedWalkMinutes).toBe(69);
    expect(result.edgeIds).toEqual(['edge-spur-mambajao-inland']);
    expect(result.blockingEdgeIds).toEqual([]);
    expect(result.hazardsCrossed).toEqual([
      'flood',
      'landslide',
      'storm_surge',
      'volcanic',
    ]);
    expect(result.hazardFreeUnavailable).toBe(false);
    expect(result.warning).toBeNull();
    expect(result.routeGeoJson?.geometry.type).toBe('LineString');
    const coords = result.routeGeoJson!.geometry.coordinates;
    expect(coords).toEqual([
      [124.7035, 9.208],
      [124.714, 9.226],
      [124.7219, 9.2504],
    ]);
  });

  it('stitches multi-edge LineString geometry without duplicating shared junction vertices', () => {
    // Tupsan -> Mahinog Central School traverses edge-circ-tup-hub + edge-circ-hub-mah
    const result = findEvacuationRoute({
      origin: { lat: 9.2155, lng: 124.7705 },
      graph: camiguinGraph,
      destinations: [getPoi('poi-mahinog-cs')],
      blockedEdgeIds: [],
    });

    expect(result.status).toBe('ok');
    expect(result.edgeIds).toEqual(['edge-circ-tup-hub', 'edge-circ-hub-mah']);
    expect(result.distanceMeters).toBe(4247 + 3003);
    const coords = result.routeGeoJson!.geometry.coordinates;
    expect(coords).toHaveLength(5);
    expect(coords[0]).toEqual([124.7705, 9.2155]);
    expect(coords[2]).toEqual([124.7815, 9.179]);
    expect(coords[4]).toEqual([124.781, 9.152]);
  });

  it('handles origin and destination snapping to the same node with 0m/0min and valid 2-point LineString', () => {
    const result = findEvacuationRoute({
      origin: { lat: 9.2504, lng: 124.7219 },
      graph: camiguinGraph,
      destinations: [getPoi('poi-mambajao-cs')],
      blockedEdgeIds: [],
      hazards,
    });

    expect(result.status).toBe('ok');
    expect(result.distanceMeters).toBe(0);
    expect(result.estimatedDriveMinutes).toBe(0);
    expect(result.estimatedWalkMinutes).toBe(0);
    expect(result.edgeIds).toEqual([]);
    expect(result.hazardsCrossed).toEqual([]);
    expect(result.destinationHazards).toEqual(['flood', 'storm_surge']);
    expect(result.routeGeoJson?.geometry.coordinates).toHaveLength(2);
  });

  it('detours around the opposite side of the circumferential ring road when the direct edge is blocked', () => {
    const origin = { lat: 9.2448, lng: 124.7485 }; // Balbagon
    const destination = [getPoi('poi-guinsiliban-bh')];

    const direct = findEvacuationRoute({
      origin,
      graph: camiguinGraph,
      destinations: destination,
      blockedEdgeIds: [],
    });

    const detour = findEvacuationRoute({
      origin,
      graph: camiguinGraph,
      destinations: destination,
      blockedEdgeIds: ['edge-circ-bal-tup'],
    });

    expect(direct.status).toBe('ok');
    expect(direct.edgeIds).toContain('edge-circ-bal-tup');
    expect(direct.distanceMeters).toBe(17577);

    expect(detour.status).toBe('ok');
    expect(detour.edgeIds).not.toContain('edge-circ-bal-tup');
    expect(detour.edgeIds).toContain('edge-circ-mam-bal');
    expect(detour.edgeIds).toContain('edge-circ-gui-sag');
    expect(detour.distanceMeters!).toBeGreaterThan(direct.distanceMeters!);
    expect(detour.routeGeoJson!.geometry.coordinates[0]).toEqual([124.7485, 9.2448]);
    expect(detour.routeGeoJson!.geometry.coordinates.at(-1)).toEqual([124.773, 9.0995]);
  });

  it('filters hazardsCrossed and destinationHazards by activeHazardCategories when provided', () => {
    const filtered = findEvacuationRoute({
      origin: { lat: 9.208, lng: 124.7035 },
      graph: camiguinGraph,
      destinations: [getPoi('poi-mambajao-cs')],
      blockedEdgeIds: [],
      activeHazardCategories: ['flood'],
      hazards,
    });

    expect(filtered.status).toBe('ok');
    expect(filtered.hazardsCrossed).toEqual(['flood']);
    expect(filtered.destinationHazards).toEqual(['flood']);

    const noneActive = findEvacuationRoute({
      origin: { lat: 9.208, lng: 124.7035 },
      graph: camiguinGraph,
      destinations: [getPoi('poi-mambajao-cs')],
      blockedEdgeIds: [],
      activeHazardCategories: [],
      hazards,
    });

    expect(noneActive.hazardsCrossed).toEqual([]);
    expect(noneActive.destinationHazards).toEqual([]);
  });

  it('prefers a dry further shelter over a closer flooded/surge-affected shelter on Camiguin fixtures', () => {
    const origin = { lat: 9.2448, lng: 124.7485 }; // Balbagon
    const normal = findEvacuationRoute({
      origin,
      graph: camiguinGraph,
      destinations: pois.features,
      blockedEdgeIds: [],
      activeHazardCategories: ['flood', 'storm_surge'],
      preferHazardFree: false,
      hazards,
    });

    const hazardFree = findEvacuationRoute({
      origin,
      graph: camiguinGraph,
      destinations: pois.features,
      blockedEdgeIds: [],
      activeHazardCategories: ['flood', 'storm_surge'],
      preferHazardFree: true,
      hazards,
    });

    expect(normal.status).toBe('ok');
    expect(['poi-cgh', 'poi-mambajao-cs']).toContain(normal.destination?.id);
    expect(normal.destinationHazards).toEqual(['flood', 'storm_surge']);

    expect(hazardFree.status).toBe('ok');
    expect(hazardFree.destination?.id).toBe('poi-guinsiliban-bh');
    expect(hazardFree.destinationHazards).toEqual([]);
    // All roads out of Balbagon touch storm_surge/flood in the Camiguin fixture
    expect(hazardFree.hazardFreeUnavailable).toBe(true);
    expect(hazardFree.warning).toMatch(/hazard/i);
  });

  it('applies a 4x hazard weight multiplier and picks a clean detour when under 4x distance', () => {
    const syntheticRoads: RoadEdgeFeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            edge_id: 'short-flooded',
            name: 'Flooded Shortcut',
            highway_class: 'primary',
            is_circumferential: false,
            length_m: 1000,
            hazards: ['flood'],
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [124.7, 9.2],
              [124.71, 9.2],
            ],
          },
        },
        {
          type: 'Feature',
          properties: {
            edge_id: 'clean-detour',
            name: 'Clean Ridge Detour',
            highway_class: 'secondary',
            is_circumferential: false,
            length_m: 2500,
            hazards: [],
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [124.7, 9.2],
              [124.705, 9.21],
              [124.71, 9.2],
            ],
          },
        },
      ],
    };

    const graph = buildRoadGraph(syntheticRoads);
    const dest = [makeSyntheticPoi('dry-refuge', 124.71, 9.2)];

    const result = findEvacuationRoute({
      origin: { lat: 9.2, lng: 124.7 },
      graph,
      destinations: dest,
      blockedEdgeIds: [],
      activeHazardCategories: ['flood'],
      preferHazardFree: true,
    });

    expect(result.status).toBe('ok');
    expect(result.edgeIds).toEqual(['clean-detour']);
    expect(result.distanceMeters).toBe(2500);
    expect(result.hazardsCrossed).toEqual([]);
    expect(result.hazardFreeUnavailable).toBe(false);
    expect(result.warning).toBeNull();
  });

  it('keeps the shorter hazarded road when clean detour exceeds the 4x weight penalty and flags hazardFreeUnavailable', () => {
    const syntheticRoads: RoadEdgeFeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            edge_id: 'short-flooded',
            name: 'Flooded Shortcut',
            highway_class: 'primary',
            is_circumferential: false,
            length_m: 1000,
            hazards: ['flood'],
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [124.7, 9.2],
              [124.71, 9.2],
            ],
          },
        },
        {
          type: 'Feature',
          properties: {
            edge_id: 'very-long-clean',
            name: 'Very Long Detour',
            highway_class: 'secondary',
            is_circumferential: false,
            length_m: 5000,
            hazards: [],
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [124.7, 9.2],
              [124.705, 9.22],
              [124.71, 9.2],
            ],
          },
        },
      ],
    };

    const graph = buildRoadGraph(syntheticRoads);
    const dest = [makeSyntheticPoi('dry-refuge', 124.71, 9.2)];

    const result = findEvacuationRoute({
      origin: { lat: 9.2, lng: 124.7 },
      graph,
      destinations: dest,
      blockedEdgeIds: [],
      activeHazardCategories: ['flood'],
      preferHazardFree: true,
    });

    expect(result.status).toBe('ok');
    expect(result.edgeIds).toEqual(['short-flooded']);
    expect(result.distanceMeters).toBe(1000);
    expect(result.hazardsCrossed).toEqual(['flood']);
    expect(result.hazardFreeUnavailable).toBe(true);
    expect(result.warning).toMatch(/mapped hazard zones/i);
  });

  it('falls back to shortest passable route with hazardFreeUnavailable when every reachable refuge is in a hazard zone', () => {
    const syntheticRoads: RoadEdgeFeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            edge_id: 'to-near',
            name: 'To Near',
            highway_class: 'primary',
            is_circumferential: false,
            length_m: 800,
            hazards: ['flood'],
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [124.7, 9.2],
              [124.708, 9.2],
            ],
          },
        },
        {
          type: 'Feature',
          properties: {
            edge_id: 'to-far',
            name: 'To Far',
            highway_class: 'primary',
            is_circumferential: false,
            length_m: 2000,
            hazards: ['flood'],
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [124.7, 9.2],
              [124.72, 9.2],
            ],
          },
        },
      ],
    };

    const syntheticHazards: HazardFeatureCollection = {
      type: 'FeatureCollection',
      features: [
        ...makeHazardPolygon(124.708, 9.2, 'flood').features,
        ...makeHazardPolygon(124.72, 9.2, 'flood').features,
      ],
    };

    const result = findEvacuationRoute({
      origin: { lat: 9.2, lng: 124.7 },
      graph: buildRoadGraph(syntheticRoads),
      destinations: [
        makeSyntheticPoi('near-wet', 124.708, 9.2),
        makeSyntheticPoi('far-wet', 124.72, 9.2),
      ],
      blockedEdgeIds: [],
      activeHazardCategories: ['flood'],
      preferHazardFree: true,
      hazards: syntheticHazards,
    });

    expect(result.status).toBe('ok');
    expect(result.destination?.id).toBe('near-wet');
    expect(result.distanceMeters).toBe(800);
    expect(result.hazardFreeUnavailable).toBe(true);
    expect(result.warning).not.toBeNull();
    expect(result.warning!).toMatch(/hazard/i);
  });

  it('returns unreachable with blockingEdgeIds when both east and west ring-road segments are blocked', () => {
    const result = findEvacuationRoute({
      origin: { lat: 9.2504, lng: 124.7219 }, // Mambajao (north)
      graph: camiguinGraph,
      destinations: [
        getPoi('poi-sagay-cs'),
        getPoi('poi-guinsiliban-bh'),
        getPoi('poi-catarman-bh'),
      ],
      blockedEdgeIds: [
        'edge-circ-bal-tup',
        'edge-circ-bon-yum',
        'edge-does-not-exist',
      ],
    });

    expect(result.status).toBe('unreachable');
    expect(result.destination).toBeNull();
    expect(result.distanceMeters).toBeNull();
    expect(result.estimatedDriveMinutes).toBeNull();
    expect(result.estimatedWalkMinutes).toBeNull();
    expect(result.routeGeoJson).toBeNull();
    expect(result.edgeIds).toEqual([]);
    expect(result.blockingEdgeIds).toEqual([
      'edge-circ-bal-tup',
      'edge-circ-bon-yum',
    ]);
    expect(result.warning).toMatch(/cut off|blocked/i);
  });

  it('returns out_of_bounds for coordinates outside Camiguin bbox or non-finite values', () => {
    const manila = findEvacuationRoute({
      origin: { lat: 14.6, lng: 121.0 },
      graph: camiguinGraph,
      destinations: pois.features,
      blockedEdgeIds: [],
    });
    expect(manila.status).toBe('out_of_bounds');
    expect(manila.routeGeoJson).toBeNull();
    expect(manila.destination).toBeNull();
    expect(manila.warning).not.toBeNull();

    const nanOrigin = findEvacuationRoute({
      origin: { lat: Number.NaN, lng: 124.72 },
      graph: camiguinGraph,
      destinations: pois.features,
      blockedEdgeIds: [],
    });
    expect(nanOrigin.status).toBe('out_of_bounds');
    expect(nanOrigin.routeGeoJson).toBeNull();
  });

  it('returns out_of_bounds for offshore coordinates inside bbox more than 5 km from nearest road node', () => {
    const offshore = findEvacuationRoute({
      origin: { lat: 9.03, lng: 124.56 },
      graph: camiguinGraph,
      destinations: pois.features,
      blockedEdgeIds: [],
    });

    expect(offshore.status).toBe('out_of_bounds');
    expect(offshore.routeGeoJson).toBeNull();
    expect(offshore.destination).toBeNull();
    expect(offshore.warning).toMatch(/5 km|offshore|road/i);
  });

  it('returns no_destinations when destinations list is empty or contains only non-refuge POIs', () => {
    const emptyResult = findEvacuationRoute({
      origin: { lat: 9.2504, lng: 124.7219 },
      graph: camiguinGraph,
      destinations: [],
      blockedEdgeIds: [],
    });
    expect(emptyResult.status).toBe('no_destinations');
    expect(emptyResult.destination).toBeNull();
    expect(emptyResult.routeGeoJson).toBeNull();
    expect(emptyResult.warning).not.toBeNull();

    const nonRefugeResult = findEvacuationRoute({
      origin: { lat: 9.2504, lng: 124.7219 },
      graph: camiguinGraph,
      destinations: [
        getPoi('poi-benoni-port'),
        getPoi('poi-camiguin-airport'),
        getPoi('poi-sunken-cemetery'),
      ],
      blockedEdgeIds: [],
    });
    expect(nonRefugeResult.status).toBe('no_destinations');
    expect(nonRefugeResult.routeGeoJson).toBeNull();
  });

  it('prefers fewer active hazard crossings on an exact 4x cost tie (same destination and across destinations)', () => {
    const tieSameDestRoads: RoadEdgeFeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            edge_id: 'short-flooded',
            name: 'Flooded Shortcut',
            highway_class: 'primary',
            is_circumferential: false,
            length_m: 1000,
            hazards: ['flood'],
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [124.7, 9.2],
              [124.71, 9.2],
            ],
          },
        },
        {
          type: 'Feature',
          properties: {
            edge_id: 'clean-leg-1',
            name: 'Clean Leg 1',
            highway_class: 'secondary',
            is_circumferential: false,
            length_m: 2000,
            hazards: [],
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [124.7, 9.2],
              [124.705, 9.21],
            ],
          },
        },
        {
          type: 'Feature',
          properties: {
            edge_id: 'clean-leg-2',
            name: 'Clean Leg 2',
            highway_class: 'secondary',
            is_circumferential: false,
            length_m: 2000,
            hazards: [],
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [124.705, 9.21],
              [124.71, 9.2],
            ],
          },
        },
      ],
    };

    const sameDestResult = findEvacuationRoute({
      origin: { lat: 9.2, lng: 124.7 },
      graph: buildRoadGraph(tieSameDestRoads),
      destinations: [makeSyntheticPoi('dry-refuge', 124.71, 9.2)],
      blockedEdgeIds: [],
      activeHazardCategories: ['flood'],
      preferHazardFree: true,
    });

    expect(sameDestResult.status).toBe('ok');
    expect(sameDestResult.edgeIds).toEqual(['clean-leg-1', 'clean-leg-2']);
    expect(sameDestResult.distanceMeters).toBe(4000);
    expect(sameDestResult.hazardsCrossed).toEqual([]);
    expect(sameDestResult.hazardFreeUnavailable).toBe(false);

    const tieTwoDestRoads: RoadEdgeFeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            edge_id: 'to-flooded-dest',
            name: 'Flooded Route',
            highway_class: 'primary',
            is_circumferential: false,
            length_m: 1000,
            hazards: ['flood'],
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [124.7, 9.2],
              [124.71, 9.2],
            ],
          },
        },
        {
          type: 'Feature',
          properties: {
            edge_id: 'to-clean-dest',
            name: 'Clean Route',
            highway_class: 'secondary',
            is_circumferential: false,
            length_m: 4000,
            hazards: [],
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [124.7, 9.2],
              [124.73, 9.2],
            ],
          },
        },
      ],
    };

    const twoDestResult = findEvacuationRoute({
      origin: { lat: 9.2, lng: 124.7 },
      graph: buildRoadGraph(tieTwoDestRoads),
      destinations: [
        makeSyntheticPoi('dest-via-flood', 124.71, 9.2),
        makeSyntheticPoi('dest-via-clean', 124.73, 9.2),
      ],
      blockedEdgeIds: [],
      activeHazardCategories: ['flood'],
      preferHazardFree: true,
    });

    expect(twoDestResult.status).toBe('ok');
    expect(twoDestResult.destination?.id).toBe('dest-via-clean');
    expect(twoDestResult.edgeIds).toEqual(['to-clean-dest']);
    expect(twoDestResult.distanceMeters).toBe(4000);
    expect(twoDestResult.hazardsCrossed).toEqual([]);
  });

  it('excludes candidate refuge POIs outside Camiguin bounds', () => {
    const offIslandOnly = findEvacuationRoute({
      origin: { lat: 9.2504, lng: 124.7219 },
      graph: camiguinGraph,
      destinations: [makeSyntheticPoi('off-island-near', 124.91, 9.25)],
      blockedEdgeIds: [],
    });

    expect(offIslandOnly.status).toBe('no_destinations');
    expect(offIslandOnly.destination).toBeNull();

    const withOnIslandFallback = findEvacuationRoute({
      origin: { lat: 9.2504, lng: 124.7219 },
      graph: camiguinGraph,
      destinations: [
        makeSyntheticPoi('off-island-near', 124.905, 9.2504),
        getPoi('poi-mahinog-cs'),
      ],
      blockedEdgeIds: [],
    });

    expect(withOnIslandFallback.status).toBe('ok');
    expect(withOnIslandFallback.destination?.id).toBe('poi-mahinog-cs');
  });

  it('computes exact shortest path on a 2,000-node / 4,000-edge grid in under 100 ms', () => {
    const rows = 40;
    const cols = 50;
    const features: RoadEdgeFeatureCollection['features'] = [];
    const coord = (r: number, c: number): [number, number] => [
      124.65 + c * 0.002,
      9.12 + r * 0.002,
    ];

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (c + 1 < cols) {
          features.push({
            type: 'Feature',
            properties: {
              edge_id: `h-${r}-${c}`,
              name: `H ${r}-${c}`,
              highway_class: 'residential',
              is_circumferential: false,
              length_m: 100,
              hazards: [],
            },
            geometry: {
              type: 'LineString',
              coordinates: [coord(r, c), coord(r, c + 1)],
            },
          });
        }
        if (r + 1 < rows) {
          features.push({
            type: 'Feature',
            properties: {
              edge_id: `v-${r}-${c}`,
              name: `V ${r}-${c}`,
              highway_class: 'residential',
              is_circumferential: false,
              length_m: 100,
              hazards: [],
            },
            geometry: {
              type: 'LineString',
              coordinates: [coord(r, c), coord(r + 1, c)],
            },
          });
        }
      }
    }

    // Add 90 diagonal edges (length 250m > 200m Manhattan) to hit exactly 4,000 edges.
    for (let i = 0; i < 90; i += 1) {
      const r = Math.floor(i / 30);
      const c = i % 30;
      features.push({
        type: 'Feature',
        properties: {
          edge_id: `d-${r}-${c}`,
          name: `D ${r}-${c}`,
          highway_class: 'tertiary',
          is_circumferential: false,
          length_m: 250,
          hazards: [],
        },
        geometry: {
          type: 'LineString',
          coordinates: [coord(r, c), coord(r + 1, c + 1)],
        },
      });
    }

    const graph = buildRoadGraph({ type: 'FeatureCollection', features });
    expect(graph.nodes.size).toBe(2000);
    expect(graph.edges.size).toBe(4000);

    const [originLng, originLat] = coord(0, 0);
    const [destLng, destLat] = coord(rows - 1, cols - 1);
    const start = performance.now();
    const result = findEvacuationRoute({
      origin: { lat: originLat, lng: originLng },
      graph,
      destinations: [makeSyntheticPoi('grid-target', destLng, destLat)],
      blockedEdgeIds: [],
    });
    const elapsedMs = performance.now() - start;

    expect(result.status).toBe('ok');
    expect(result.distanceMeters).toBe((rows - 1 + (cols - 1)) * 100);
    expect(result.edgeIds).toHaveLength(rows - 1 + (cols - 1));
    expect(elapsedMs).toBeLessThan(100);
  });

  it('routes explicitly to a chosen targetDestinationId (e.g., hospital or port) and computes top-3 alternatives', () => {
    const targetPort = getPoi('poi-benoni-port');
    const customResult = findEvacuationRoute({
      origin: { lat: 9.2504, lng: 124.7219 },
      graph: camiguinGraph,
      destinations: pois.features,
      blockedEdgeIds: [],
      hazards,
      targetDestinationId: targetPort.properties.id,
    });

    expect(customResult.status).toBe('ok');
    expect(customResult.destination?.id).toBe(targetPort.properties.id);
    expect(customResult.distanceMeters).toBeGreaterThan(0);

    const top3 = findTopEvacuationRoutes(
      {
        origin: { lat: 9.2504, lng: 124.7219 },
        graph: camiguinGraph,
        destinations: pois.features,
        blockedEdgeIds: [],
        hazards,
      },
      3,
    );

    expect(top3.length).toBeGreaterThanOrEqual(2);
    expect(top3.length).toBeLessThanOrEqual(3);
    const ids = top3.map((r) => r.destination?.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
