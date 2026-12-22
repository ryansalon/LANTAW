import {
  CAMIGUIN_BBOX,
  findEvacuationRoute,
  HAZARD_CATEGORIES,
  type BoundaryFeatureCollection,
  type EvacuationRouteResult,
  type HazardCategory,
  type HazardFeatureCollection,
  type HistoricalZoneFeature,
  type HistoricalZoneFeatureCollection,
  type PoiFeatureCollection,
  type RoadGraph,
} from '@lantaw/core';
import type { Feature, FeatureCollection, Polygon, Position } from 'geojson';
import type { LayerId } from './urlState';

export const SURGE_MIN_METERS = 0;
export const SURGE_MAX_METERS = 6;
export const SURGE_STEP_METERS = 0.5;
export const SURGE_PRESET_METERS = [0, 1, 2, 4, 6] as const;

export const SURGE_ACCURACY_DISCLAIMER =
  'Approximate 30m-DEM bathtub illustration only — not a real-time hydrodynamic surge forecast. Always cross-check official UP NOAH Storm Surge Advisories (1–4) and Camiguin PDRRMO/MDRRMO instructions.';

export type HistoricalEraSelection = 'present' | '1951' | '1871';

export interface SurgeAdvisoryBand {
  code: 'SSA 1' | 'SSA 2' | 'SSA 3' | 'SSA 4';
  maxMeters: number;
  range: string;
  label: string;
  summaryLabel: string;
  detail: string;
  color: string;
  tone: 'advisory' | 'alert';
}

export const SURGE_ADVISORY_BANDS: readonly SurgeAdvisoryBand[] = [
  {
    code: 'SSA 1',
    maxMeters: 2,
    range: 'Up to 2 m',
    label: 'Low',
    summaryLabel: 'LOW RANGE · REF. ADV 1',
    detail: 'Low-lying shorelines and coastal roads may experience wave run-up and minor inundation.',
    color: '#f0d060',
    tone: 'advisory',
  },
  {
    code: 'SSA 2',
    maxMeters: 3,
    range: '2 – 3 m',
    label: 'Moderate',
    summaryLabel: 'MODERATE RANGE · REF. ADV 2',
    detail: 'Significant flooding possible along north, east, and west coastal barangays and port aprons.',
    color: '#ff9500',
    tone: 'advisory',
  },
  {
    code: 'SSA 3',
    maxMeters: 4,
    range: '3 – 4 m',
    label: 'High',
    summaryLabel: 'HIGH RANGE · REF. ADV 3',
    detail: 'Severe coastal water intrusion expected along exposed stretches of the circumferential road.',
    color: '#ff6d00',
    tone: 'alert',
  },
  {
    code: 'SSA 4',
    maxMeters: SURGE_MAX_METERS,
    range: 'Over 4 m',
    label: 'Very High',
    summaryLabel: 'EXTREME RANGE · REF. ADV 4',
    detail: 'Catastrophic surge illustration across low-lying coastal settlements. Evacuate inland to high ground.',
    color: '#e040fb',
    tone: 'alert',
  },
] as const;

export interface SurgeAdvisorySummary {
  label: string;
  detail: string;
  tone: 'nominal' | 'advisory' | 'alert';
}

export function clampSurgeMeters(value: number): number {
  if (!Number.isFinite(value)) return SURGE_MIN_METERS;
  const clamped = Math.min(SURGE_MAX_METERS, Math.max(SURGE_MIN_METERS, value));
  const snapped = Math.round(clamped / SURGE_STEP_METERS) * SURGE_STEP_METERS;
  const bounded = Math.min(SURGE_MAX_METERS, Math.max(SURGE_MIN_METERS, snapped));
  return bounded === 0 ? 0 : bounded;
}

export function describeSurgeAdvisoryLevel(meters: number): SurgeAdvisorySummary {
  const level = clampSurgeMeters(meters);
  if (level <= 0) {
    return {
      label: 'BASELINE · NO SURGE',
      detail: 'Normal coastal datum. Raise the slider or pick a preset to preview coastal exposure.',
      tone: 'nominal',
    };
  }
  const band =
    SURGE_ADVISORY_BANDS.find((entry) => level <= entry.maxMeters) ??
    SURGE_ADVISORY_BANDS[SURGE_ADVISORY_BANDS.length - 1];
  return {
    label: band.summaryLabel,
    detail: band.detail,
    tone: band.tone,
  };
}

export function toggleEdgeIdInList(list: readonly string[], edgeId: string): string[] {
  if (list.includes(edgeId)) {
    return list.filter((id) => id !== edgeId);
  }
  return [...list, edgeId];
}

export function formatRouteDistance(distanceMeters: number): string {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) return '0 m';
  if (distanceMeters < 1000) return `${Math.round(distanceMeters)} m`;
  return `${(distanceMeters / 1000).toFixed(2)} km`;
}

export function getActiveHazardCategories(
  activeLayers: ReadonlySet<LayerId>,
): HazardCategory[] {
  return HAZARD_CATEGORIES.filter((category) => activeLayers.has(category));
}

export function computeActiveEvacuationRoute(params: {
  origin: { lat: number; lng: number } | null;
  graph: RoadGraph | null;
  pois: PoiFeatureCollection | null;
  hazards: HazardFeatureCollection | null;
  blockedEdgeIds: string[];
  preferHazardFree: boolean;
  activeLayers: ReadonlySet<LayerId>;
}): EvacuationRouteResult | null {
  const { origin, graph, pois, hazards, blockedEdgeIds, preferHazardFree, activeLayers } = params;
  if (!origin || !graph || !pois) return null;
  return findEvacuationRoute({
    origin,
    graph,
    destinations: pois.features,
    blockedEdgeIds,
    activeHazardCategories: getActiveHazardCategories(activeLayers),
    preferHazardFree,
    hazards: hazards ?? undefined,
  });
}

export function getHistoricalEraZones(
  era: HistoricalEraSelection,
  history: HistoricalZoneFeatureCollection | null,
): HistoricalZoneFeature[] {
  if (era === 'present' || !history) return [];
  return history.features.filter((feature) => feature.properties.era === era);
}

function clampToCamiguinBbox(lng: number, lat: number): [number, number] {
  const [minLng, minLat, maxLng, maxLat] = CAMIGUIN_BBOX;
  return [
    Math.min(maxLng, Math.max(minLng, lng)),
    Math.min(maxLat, Math.max(minLat, lat)),
  ];
}

function signedRingArea(ring: readonly Position[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return sum / 2;
}

function ensureClosedRing(points: readonly [number, number][], ccw: boolean): Position[] {
  const ring = points.map(([lng, lat]) => clampToCamiguinBbox(lng, lat));
  if (ring.length > 0) {
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      ring.push([first[0], first[1]]);
    }
  }
  const area = signedRingArea(ring);
  if ((ccw && area < 0) || (!ccw && area > 0)) {
    ring.reverse();
  }
  return ring;
}

function cross(o: [number, number], a: [number, number], b: [number, number]): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

function computeConvexHull(rawPoints: readonly [number, number][]): [number, number][] {
  const uniqueMap = new Map<string, [number, number]>();
  for (const [lng, lat] of rawPoints) {
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
    uniqueMap.set(`${lng.toFixed(6)},${lat.toFixed(6)}`, [lng, lat]);
  }
  const pts = [...uniqueMap.values()].sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));
  if (pts.length < 3) return [];

  const lower: [number, number][] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: [number, number][] = [];
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return [...lower, ...upper];
}

function buildCoastalBufferPolygon(
  boundaries: BoundaryFeatureCollection,
  surgeMeters: number,
): Feature<Polygon> | null {
  const muniFeatures = boundaries.features.filter((f) => f.properties.level === 'municipality');
  const sourceFeatures = muniFeatures.length > 0 ? muniFeatures : boundaries.features;

  const coords: [number, number][] = [];
  for (const feature of sourceFeatures) {
    const geom = feature.geometry;
    if (geom.type === 'Polygon') {
      for (const pos of geom.coordinates[0] ?? []) {
        coords.push([pos[0], pos[1]]);
      }
    } else if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates) {
        for (const pos of poly[0] ?? []) {
          coords.push([pos[0], pos[1]]);
        }
      }
    }
  }

  const hull = computeConvexHull(coords);
  if (hull.length < 3) return null;

  let sumLng = 0;
  let sumLat = 0;
  for (const [lng, lat] of hull) {
    sumLng += lng;
    sumLat += lat;
  }
  const cx = sumLng / hull.length;
  const cy = sumLat / hull.length;
  const expansionDeg = 0.005 + surgeMeters * 0.0014;

  const expandedPoints: [number, number][] = hull.map(([lng, lat]) => {
    const dx = lng - cx;
    const dy = lat - cy;
    const dist = Math.hypot(dx, dy) || 1;
    return [lng + (dx / dist) * expansionDeg, lat + (dy / dist) * expansionDeg];
  });

  // Ring apron (outer expanded hull CCW, inner island hull CW) keeps water off the volcanic summit.
  const outerRing = ensureClosedRing(expandedPoints, true);
  const innerHole = ensureClosedRing(hull, false);

  return {
    type: 'Feature',
    properties: {
      zone_type: 'coastal_buffer',
      sub_type: 'coastal_apron',
      severity_level: 1,
      height_m: surgeMeters,
      surge_m: surgeMeters,
    },
    geometry: {
      type: 'Polygon',
      coordinates: [outerRing, innerHole],
    },
  };
}

function normalizeSurgeRings(rings: readonly Position[][]): Position[][] {
  return rings.map((ring, idx) => {
    const pts = ring.map((pos) => [pos[0], pos[1]] as [number, number]);
    return ensureClosedRing(pts, idx === 0);
  });
}

export function buildSurgeWaterGeoJson(
  surgeMeters: number,
  boundaries: BoundaryFeatureCollection | null,
  hazards: HazardFeatureCollection | null,
): FeatureCollection {
  const clamped = clampSurgeMeters(surgeMeters);
  if (clamped <= 0) {
    return { type: 'FeatureCollection', features: [] };
  }

  const features: Feature[] = [];

  if (boundaries) {
    const apron = buildCoastalBufferPolygon(boundaries, clamped);
    if (apron) {
      features.push(apron);
    }
  }

  if (hazards) {
    for (const feature of hazards.features) {
      if (feature.properties.hazard_category !== 'storm_surge') continue;
      const geom = feature.geometry;
      const normalizedGeometry =
        geom.type === 'Polygon'
          ? { type: 'Polygon' as const, coordinates: normalizeSurgeRings(geom.coordinates) }
          : {
              type: 'MultiPolygon' as const,
              coordinates: geom.coordinates.map((poly) => normalizeSurgeRings(poly)),
            };
      features.push({
        type: 'Feature',
        properties: {
          zone_type: 'surge_zone',
          sub_type: feature.properties.sub_type,
          severity_level: feature.properties.severity_level,
          severity_label: feature.properties.severity_label,
          source_agency: feature.properties.source_agency,
          height_m: clamped,
          surge_m: clamped,
        },
        geometry: normalizedGeometry,
      });
    }
  }

  return {
    type: 'FeatureCollection',
    features,
  };
}
