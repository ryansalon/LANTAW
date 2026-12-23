import type {
  HazardCategory,
  HazardFeature,
  HazardFeatureCollection,
  HazardSeverityLabel,
  HazardSeverityLevel,
} from '@lantaw/core';
import type { MultiPolygon, Polygon, Position } from 'geojson';
import type { ExpressionSpecification } from 'maplibre-gl';

export const NOAH_SOURCE_ID = 'noah-pmtiles';
export const NOAH_PMTILES_URL =
  'pmtiles://https://huggingface.co/datasets/bettergovph/project-noah-hazard-maps/resolve/main/PMTiles/noah_hazard_maps.pmtiles';
export const NOAH_SOURCE_ATTRIBUTION = 'UP Project NOAH / BetterGovPH';
export const NOAH_SOURCE_AGENCY_LIVE = 'UP NOAH (Live PMTiles)';

export type NoahHazardCategory = Exclude<HazardCategory, 'volcanic'>;

export interface NoahVectorLayerSpec {
  sourceLayer: string;
  category: NoahHazardCategory;
  defaultSeverity: HazardSeverityLevel;
  fillColor: ExpressionSpecification;
  lineColor: ExpressionSpecification;
}

const FLOOD_FILL_COLORS = ['#38bdf8', '#0284c7', '#0369a1'] as const;
const FLOOD_LINE_COLORS = ['#0ea5e9', '#0369a1', '#075985'] as const;
const LANDSLIDE_FILL_COLORS = ['#fbbf24', '#f97316', '#ea580c'] as const;
const LANDSLIDE_LINE_COLORS = ['#f59e0b', '#ea580c', '#c2410c'] as const;
const SURGE_FILL_COLORS = ['#e879f9', '#c026d3', '#9333ea'] as const;
const SURGE_LINE_COLORS = ['#d946ef', '#a21caf', '#7e22ce'] as const;

function floodColorExpr(colors: readonly [string, string, string], fallback: string): ExpressionSpecification {
  return [
    'match',
    ['to-number', ['coalesce', ['get', 'Var'], ['get', 'VAR'], 0]],
    1,
    colors[0],
    2,
    colors[1],
    3,
    colors[2],
    fallback,
  ];
}

function hazColorExpr(colors: readonly [string, string, string], fallback: string): ExpressionSpecification {
  return [
    'match',
    ['to-number', ['coalesce', ['get', 'HAZ'], ['get', 'haz'], ['get', 'Var'], ['get', 'VAR'], 0]],
    1,
    colors[0],
    2,
    colors[1],
    3,
    colors[2],
    fallback,
  ];
}

export const NOAH_VECTOR_LAYER_SPECS: readonly NoahVectorLayerSpec[] = [
  {
    sourceLayer: 'flood_100yr',
    category: 'flood',
    defaultSeverity: 3,
    fillColor: floodColorExpr(FLOOD_FILL_COLORS, FLOOD_FILL_COLORS[2]),
    lineColor: floodColorExpr(FLOOD_LINE_COLORS, FLOOD_LINE_COLORS[2]),
  },
  {
    sourceLayer: 'flood_25yr',
    category: 'flood',
    defaultSeverity: 2,
    fillColor: floodColorExpr(FLOOD_FILL_COLORS, FLOOD_FILL_COLORS[1]),
    lineColor: floodColorExpr(FLOOD_LINE_COLORS, FLOOD_LINE_COLORS[1]),
  },
  {
    sourceLayer: 'flood_5yr',
    category: 'flood',
    defaultSeverity: 1,
    fillColor: floodColorExpr(FLOOD_FILL_COLORS, FLOOD_FILL_COLORS[0]),
    lineColor: floodColorExpr(FLOOD_LINE_COLORS, FLOOD_LINE_COLORS[0]),
  },
  {
    sourceLayer: 'landslide',
    category: 'landslide',
    defaultSeverity: 2,
    fillColor: hazColorExpr(LANDSLIDE_FILL_COLORS, LANDSLIDE_FILL_COLORS[1]),
    lineColor: hazColorExpr(LANDSLIDE_LINE_COLORS, LANDSLIDE_LINE_COLORS[1]),
  },
  {
    sourceLayer: 'debris_flow',
    category: 'landslide',
    defaultSeverity: 3,
    fillColor: hazColorExpr(LANDSLIDE_FILL_COLORS, LANDSLIDE_FILL_COLORS[2]),
    lineColor: hazColorExpr(LANDSLIDE_LINE_COLORS, LANDSLIDE_LINE_COLORS[2]),
  },
  {
    sourceLayer: 'storm_surge_ssa1',
    category: 'storm_surge',
    defaultSeverity: 1,
    fillColor: hazColorExpr(SURGE_FILL_COLORS, SURGE_FILL_COLORS[0]),
    lineColor: hazColorExpr(SURGE_LINE_COLORS, SURGE_LINE_COLORS[0]),
  },
  {
    sourceLayer: 'storm_surge_ssa2',
    category: 'storm_surge',
    defaultSeverity: 2,
    fillColor: hazColorExpr(SURGE_FILL_COLORS, SURGE_FILL_COLORS[1]),
    lineColor: hazColorExpr(SURGE_LINE_COLORS, SURGE_LINE_COLORS[1]),
  },
  {
    sourceLayer: 'storm_surge_ssa3',
    category: 'storm_surge',
    defaultSeverity: 3,
    fillColor: hazColorExpr(SURGE_FILL_COLORS, SURGE_FILL_COLORS[2]),
    lineColor: hazColorExpr(SURGE_LINE_COLORS, SURGE_LINE_COLORS[2]),
  },
  {
    sourceLayer: 'storm_surge_ssa4',
    category: 'storm_surge',
    defaultSeverity: 4,
    fillColor: hazColorExpr(SURGE_FILL_COLORS, SURGE_FILL_COLORS[2]),
    lineColor: hazColorExpr(SURGE_LINE_COLORS, SURGE_LINE_COLORS[2]),
  },
] as const;

const NOAH_SPEC_BY_SOURCE_LAYER: ReadonlyMap<string, NoahVectorLayerSpec> = new Map(
  NOAH_VECTOR_LAYER_SPECS.map((spec) => [spec.sourceLayer, spec]),
);

export const NOAH_ALL_SOURCE_LAYERS: readonly string[] = NOAH_VECTOR_LAYER_SPECS.map(
  (spec) => spec.sourceLayer,
);

export function noahFillLayerId(sourceLayer: string): string {
  return `noah-live-fill-${sourceLayer}`;
}

export function noahLineLayerId(sourceLayer: string): string {
  return `noah-live-line-${sourceLayer}`;
}

function severityLabelFromLevel(level: HazardSeverityLevel): HazardSeverityLabel {
  if (level === 4) return 'Very High';
  if (level === 3) return 'High';
  if (level === 2) return 'Moderate';
  return 'Low';
}

function parseSeverityCandidate(raw: unknown): HazardSeverityLevel | null {
  if (typeof raw !== 'number' && (typeof raw !== 'string' || raw.trim() === '')) {
    return null;
  }
  const n = Number(raw);
  if (Number.isInteger(n) && n >= 1 && n <= 4) {
    return n as HazardSeverityLevel;
  }
  return null;
}

function parseReferenceYear(props: Record<string, unknown>): number {
  for (const key of ['reference_year', 'year', 'YEAR']) {
    const raw = props[key];
    const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim()) : NaN;
    if (Number.isInteger(n) && n >= 1900 && n <= 2100) {
      return n;
    }
  }
  return 2024;
}

function isPolygonGeometry(
  geometry: unknown,
): geometry is Polygon | MultiPolygon {
  if (!geometry || typeof geometry !== 'object') return false;
  const g = geometry as { type?: unknown; coordinates?: unknown };
  return (g.type === 'Polygon' || g.type === 'MultiPolygon') && Array.isArray(g.coordinates);
}

/**
 * Normalize a vector feature loaded from the official UP NOAH PMTiles archive
 * (`noah_hazard_maps.pmtiles`) into LANTAW's `HazardFeature` schema.
 * Never emits `volcanic` features (volcanic hazards always come from DOST-PHIVOLCS).
 */
export function normalizeNoahVectorFeature(
  sourceLayer: string,
  feature: {
    geometry?: unknown;
    properties?: Record<string, unknown> | null;
  },
): HazardFeature | null {
  const spec = NOAH_SPEC_BY_SOURCE_LAYER.get(sourceLayer);
  if (!spec || !isPolygonGeometry(feature?.geometry)) {
    return null;
  }

  const props = feature.properties ?? {};
  const candidateOrder =
    spec.category === 'flood'
      ? [props.Var, props.VAR, props.HAZ, props.haz]
      : [props.HAZ, props.haz, props.Var, props.VAR];

  let severityLevel: HazardSeverityLevel | null = null;
  for (const raw of candidateOrder) {
    const parsed = parseSeverityCandidate(raw);
    if (parsed !== null) {
      severityLevel = parsed;
      break;
    }
  }
  const finalLevel = severityLevel ?? spec.defaultSeverity;

  return {
    type: 'Feature',
    properties: {
      hazard_category: spec.category,
      sub_type: sourceLayer,
      severity_level: finalLevel,
      severity_label: severityLabelFromLevel(finalLevel),
      source_agency: NOAH_SOURCE_AGENCY_LIVE,
      reference_year: parseReferenceYear(props),
    },
    geometry: feature.geometry,
  };
}

function pointInRing(lng: number, lat: number, ring: readonly Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersects =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function pointInPolygonRings(
  lng: number,
  lat: number,
  rings: readonly (readonly Position[])[],
): boolean {
  if (rings.length === 0 || !pointInRing(lng, lat, rings[0])) {
    return false;
  }
  for (let i = 1; i < rings.length; i += 1) {
    if (pointInRing(lng, lat, rings[i])) {
      return false;
    }
  }
  return true;
}

/** Exact ray-casting containment check for Polygon and MultiPolygon hazard features (handles holes). */
export function pointInHazardGeometry(
  lng: number,
  lat: number,
  geometry: Polygon | MultiPolygon,
): boolean {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return false;
  if (geometry.type === 'Polygon') {
    return pointInPolygonRings(lng, lat, geometry.coordinates);
  }
  return geometry.coordinates.some((poly) => pointInPolygonRings(lng, lat, poly));
}

/**
 * Merge live UP NOAH vector features into the local hazard collection.
 * Local `volcanic` features (DOST-PHIVOLCS) are always preserved untouched.
 * Only non-volcanic categories in `replacedCategories` drop their local fallback polygons.
 */
export function mergeLiveNoahHazards(
  localHazards: HazardFeatureCollection,
  liveFeatures: readonly HazardFeature[],
  replacedCategories: ReadonlySet<HazardCategory>,
): HazardFeatureCollection {
  const retained = localHazards.features.filter((f) => {
    const category = f.properties.hazard_category;
    return category === 'volcanic' || !replacedCategories.has(category);
  });

  return {
    type: 'FeatureCollection',
    features: [...retained, ...liveFeatures],
  };
}
