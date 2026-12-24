import { describe, expect, it } from 'vitest';
import type { RoadEdgeFeatureCollection } from '@lantaw/core';
import {
  buildMeasurePathGeoJson,
  buildTerrainProfileSummary,
  CAMIGUIN_MEASURE_PRESETS,
  computePathDistanceMeters,
  samplePathCoordinates,
} from '../src/lib/measureTerrain';
import {
  buildGoogleMapsDirectionsUrl,
  extractRouteRoadSteps,
} from '../src/lib/simulators';
import {
  LANTAW_DATA_CACHE_NAME,
  LANTAW_DATA_FILENAMES,
  LANTAW_STATIC_CACHE_NAME,
} from '../src/lib/pwa';

describe('3D terrain measure & elevation profile helpers', () => {
  it('computes geodesic path distance and evenly spaced elevation samples', () => {
    const preset = CAMIGUIN_MEASURE_PRESETS[0];
    const dist = computePathDistanceMeters(preset.points);
    expect(dist).toBeGreaterThan(3500);
    expect(dist).toBeLessThan(6500);

    const samples = samplePathCoordinates(preset.points, 20);
    expect(samples).toHaveLength(20);
    expect(samples[0].distanceM).toBe(0);
    expect(samples[samples.length - 1].distanceM).toBe(dist);
  });

  it('calculates ascent, descent, max slope, bearing, and labeled GeoJSON', () => {
    const pts = [
      { lat: 9.203, lng: 124.673 },
      { lat: 9.2504, lng: 124.7219 },
    ];
    // Synthetic linear slope descending from 1200m to 10m
    const summary = buildTerrainProfileSummary(
      pts,
      (lat) => {
        const t = Math.max(0, Math.min(1, (lat - 9.203) / (9.2504 - 9.203)));
        return Math.round(1200 * (1 - t) + 10 * t);
      },
      24,
    );

    expect(summary.totalDistanceM).toBeGreaterThan(6000);
    expect(summary.bearingCompass).toBe('NE');
    expect(summary.maxElevM).toBe(1200);
    expect(summary.minElevM).toBe(10);
    expect(summary.totalDescentM).toBeGreaterThan(1100);
    expect(summary.totalAscentM).toBe(0);
    expect(summary.maxSlopeDeg).not.toBeNull();
    expect(summary.maxSlopeDeg!).toBeGreaterThan(5);

    const fc = buildMeasurePathGeoJson(pts);
    expect(fc.features).toHaveLength(3); // 1 line + 2 points (A, B)
    expect(fc.features[0].properties.kind).toBe('line');
    expect(fc.features[1].properties.label).toBe('A');
    expect(fc.features[2].properties.label).toBe('B');
  });
});

describe('Smarter evacuation routing helpers', () => {
  it('merges consecutive edges on the same road corridor into clean steps', () => {
    const roads: RoadEdgeFeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            edge_id: 'e1',
            name: 'Camiguin Circumferential Road',
            highway_class: 'primary',
            is_circumferential: true,
            length_m: 600,
            hazards: [],
          },
          geometry: { type: 'LineString', coordinates: [[124.7, 9.2], [124.71, 9.2]] },
        },
        {
          type: 'Feature',
          properties: {
            edge_id: 'e2',
            name: 'Camiguin Circumferential Road',
            highway_class: 'primary',
            is_circumferential: true,
            length_m: 850,
            hazards: ['flood'],
          },
          geometry: { type: 'LineString', coordinates: [[124.71, 9.2], [124.72, 9.2]] },
        },
        {
          type: 'Feature',
          properties: {
            edge_id: 'e3',
            name: 'Rizal Street',
            highway_class: 'secondary',
            is_circumferential: false,
            length_m: 320,
            hazards: [],
          },
          geometry: { type: 'LineString', coordinates: [[124.72, 9.2], [124.72, 9.21]] },
        },
      ],
    };

    const steps = extractRouteRoadSteps(['e1', 'e2', 'e3'], roads);
    expect(steps).toHaveLength(2);
    expect(steps[0].roadName).toBe('Camiguin Circumferential Road');
    expect(steps[0].distanceMeters).toBe(1450);
    expect(steps[0].hazards).toEqual(['flood']);
    expect(steps[1].roadName).toBe('Rizal Street');
    expect(steps[1].distanceMeters).toBe(320);
    expect(steps[1].hazards).toEqual([]);
  });

  it('builds a valid Google Maps turn-by-turn handoff URL', () => {
    const url = buildGoogleMapsDirectionsUrl(
      { lat: 9.2504, lng: 124.7219 },
      { lat: 9.1394, lng: 124.7916 },
    );
    expect(url).toContain('https://www.google.com/maps/dir/?api=1');
    expect(url).toContain('origin=9.250400%2C124.721900');
    expect(url).toContain('destination=9.139400%2C124.791600');
  });
});

describe('PWA v2 offline dataset cache sync', () => {
  it('includes camiguin-places.geojson in v2 precache manifest', () => {
    expect(LANTAW_STATIC_CACHE_NAME).toBe('lantaw-static-v2');
    expect(LANTAW_DATA_CACHE_NAME).toBe('lantaw-data-v2');
    expect(LANTAW_DATA_FILENAMES).toContain('camiguin-places.geojson');
  });
});
