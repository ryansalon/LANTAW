import booleanIntersects from '@turf/boolean-intersects';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import turfDistance from '@turf/distance';
import {
  CAMIGUIN_BBOX,
  DEFAULT_DISCLAIMER,
  HIBOK_HIBOK_CRATER,
} from './constants';
import { SEVERITY_LABELS, translateHazardCategory } from './translator';
import type {
  AreaRiskReport,
  BoundaryFeature,
  BoundaryFeatureCollection,
  DatasetManifest,
  FacilityDistance,
  HazardCategory,
  HazardCategoryAssessment,
  HazardFeature,
  HazardFeatureCollection,
  HazardSeverityLevel,
  PoiCategory,
  PoiFeatureCollection,
  PointRiskReport,
} from './types';

const RISK_CATEGORY_ORDER: readonly HazardCategory[] = [
  'volcanic',
  'landslide',
  'flood',
  'storm_surge',
] as const;

const REFUGE_CATEGORIES: readonly PoiCategory[] = [
  'evacuation_center',
  'hospital',
  'school',
  'barangay_hall',
] as const;

export function isWithinCamiguinBounds(point: { lat: number; lng: number }): boolean {
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) {
    return false;
  }
  const [minLng, minLat, maxLng, maxLat] = CAMIGUIN_BBOX;
  return (
    point.lng >= minLng &&
    point.lng <= maxLng &&
    point.lat >= minLat &&
    point.lat <= maxLat
  );
}

export function findBarangayAtPoint(
  point: { lat: number; lng: number },
  boundaries: BoundaryFeatureCollection,
): { barangay: string; municipality: string; id: string } | null {
  const coords: [number, number] = [point.lng, point.lat];
  for (const feature of boundaries.features) {
    if (feature.properties.level !== 'barangay') continue;
    if (booleanPointInPolygon(coords, feature)) {
      return {
        barangay: feature.properties.name,
        municipality: feature.properties.municipality,
        id: feature.properties.id,
      };
    }
  }
  return null;
}

function findMunicipalityAtPoint(
  point: { lat: number; lng: number },
  boundaries: BoundaryFeatureCollection,
): BoundaryFeature | null {
  const coords: [number, number] = [point.lng, point.lat];
  for (const feature of boundaries.features) {
    if (feature.properties.level !== 'municipality') continue;
    if (booleanPointInPolygon(coords, feature)) {
      return feature;
    }
  }
  return null;
}

export function findNearestFacilities(
  point: { lat: number; lng: number },
  pois: PoiFeatureCollection,
): { nearestHospital: FacilityDistance | null; nearestRefuge: FacilityDistance | null } {
  const origin: [number, number] = [point.lng, point.lat];
  let nearestHospital: FacilityDistance | null = null;
  let nearestRefuge: FacilityDistance | null = null;

  for (const poi of pois.features) {
    const [lng, lat] = poi.geometry.coordinates;
    const distanceKm = turfDistance(origin, [lng, lat], { units: 'kilometers' });
    const candidate: FacilityDistance = {
      id: poi.properties.id,
      name: poi.properties.name,
      category: poi.properties.category,
      municipality: poi.properties.municipality,
      barangay: poi.properties.barangay,
      verification_status: poi.properties.verification_status,
      distanceKm,
      lat,
      lng,
    };

    if (
      poi.properties.category === 'hospital' &&
      (nearestHospital === null || distanceKm < nearestHospital.distanceKm)
    ) {
      nearestHospital = candidate;
    }

    if (
      REFUGE_CATEGORIES.includes(poi.properties.category) &&
      (nearestRefuge === null || distanceKm < nearestRefuge.distanceKm)
    ) {
      nearestRefuge = candidate;
    }
  }

  return { nearestHospital, nearestRefuge };
}

function assessCategory(
  category: HazardCategory,
  manifest: DatasetManifest,
  matchingFeatures: HazardFeature[],
): HazardCategoryAssessment {
  const datasetStatus = manifest.categories[category]?.status;
  if (datasetStatus !== 'available') {
    const copy = translateHazardCategory(category, null, 'unavailable');
    return {
      category,
      status: 'unavailable',
      highestSeverityLevel: null,
      highestSeverityLabel: null,
      agencies: [],
      referenceYears: [],
      subTypes: [],
      headline: copy.headline,
      guidance: copy.guidance,
    };
  }

  if (matchingFeatures.length === 0) {
    const copy = translateHazardCategory(category, null, 'clear');
    return {
      category,
      status: 'clear',
      highestSeverityLevel: null,
      highestSeverityLabel: null,
      agencies: [],
      referenceYears: [],
      subTypes: [],
      headline: copy.headline,
      guidance: copy.guidance,
    };
  }

  let highestSeverityLevel: HazardSeverityLevel = matchingFeatures[0].properties.severity_level;
  const agenciesSet = new Set<string>();
  const yearsSet = new Set<number>();
  const subTypesSet = new Set<string>();

  for (const feature of matchingFeatures) {
    if (feature.properties.severity_level > highestSeverityLevel) {
      highestSeverityLevel = feature.properties.severity_level;
    }
    agenciesSet.add(feature.properties.source_agency);
    yearsSet.add(feature.properties.reference_year);
    subTypesSet.add(feature.properties.sub_type);
  }

  const copy = translateHazardCategory(category, highestSeverityLevel, 'present');
  return {
    category,
    status: 'present',
    highestSeverityLevel,
    highestSeverityLabel: SEVERITY_LABELS[highestSeverityLevel],
    agencies: [...agenciesSet].sort(),
    referenceYears: [...yearsSet].sort((a, b) => b - a),
    subTypes: [...subTypesSet].sort(),
    headline: copy.headline,
    guidance: copy.guidance,
  };
}

function buildOverallHeadline(categories: HazardCategoryAssessment[]): string {
  const present = categories.filter((c) => c.status === 'present');
  const unavailableCount = categories.filter((c) => c.status === 'unavailable').length;

  if (present.length > 0) {
    let highest: HazardSeverityLevel = 1;
    for (const item of present) {
      if (item.highestSeverityLevel !== null && item.highestSeverityLevel > highest) {
        highest = item.highestSeverityLevel;
      }
    }
    const categoryWord = present.length === 1 ? 'category' : 'categories';
    const unavailableSuffix =
      unavailableCount > 0 ? ` (${unavailableCount} unavailable)` : '';
    return `${SEVERITY_LABELS[highest]} hazard exposure in ${present.length} mapped ${categoryWord}${unavailableSuffix}`;
  }

  if (unavailableCount > 0) {
    const categoryWord = unavailableCount === 1 ? 'category' : 'categories';
    return `No hazards in available layers — ${unavailableCount} ${categoryWord} unavailable`;
  }

  return 'Not in mapped hazard zones';
}

export function evaluatePointRisk(
  input: {
    lat: number;
    lng: number;
    elevationM: number | null;
    slopeDeg: number | null;
  },
  datasets: {
    hazards: HazardFeatureCollection;
    boundaries: BoundaryFeatureCollection;
    pois: PoiFeatureCollection;
    manifest: DatasetManifest;
  },
): PointRiskReport {
  if (!isWithinCamiguinBounds({ lat: input.lat, lng: input.lng })) {
    return {
      locationStatus: 'out_of_bounds',
      lat: input.lat,
      lng: input.lng,
      elevationM: input.elevationM,
      slopeDeg: input.slopeDeg,
      barangay: null,
      municipality: null,
      distanceToHibokHibokKm: null,
      overallHeadline: 'Outside Camiguin Island coverage',
      categories: [],
      nearestHospital: null,
      nearestRefuge: null,
      disclaimer: DEFAULT_DISCLAIMER,
    };
  }

  const coords: [number, number] = [input.lng, input.lat];
  const barangayMatch = findBarangayAtPoint(input, datasets.boundaries);
  const municipalityMatch = findMunicipalityAtPoint(input, datasets.boundaries);
  const distanceToHibokHibokKm = turfDistance(
    coords,
    [HIBOK_HIBOK_CRATER.lng, HIBOK_HIBOK_CRATER.lat],
    { units: 'kilometers' },
  );
  const { nearestHospital, nearestRefuge } = findNearestFacilities(input, datasets.pois);

  if (barangayMatch === null && municipalityMatch === null) {
    return {
      locationStatus: 'offshore',
      lat: input.lat,
      lng: input.lng,
      elevationM: input.elevationM,
      slopeDeg: input.slopeDeg,
      barangay: null,
      municipality: null,
      distanceToHibokHibokKm,
      overallHeadline: 'Offshore water — outside mapped land boundaries',
      categories: [],
      nearestHospital,
      nearestRefuge,
      disclaimer: DEFAULT_DISCLAIMER,
    };
  }

  const categories = RISK_CATEGORY_ORDER.map((category) => {
    const matching = datasets.hazards.features.filter(
      (feature) =>
        feature.properties.hazard_category === category &&
        booleanPointInPolygon(coords, feature),
    );
    return assessCategory(category, datasets.manifest, matching);
  });

  return {
    locationStatus: 'on_island',
    lat: input.lat,
    lng: input.lng,
    elevationM: input.elevationM,
    slopeDeg: input.slopeDeg,
    barangay: barangayMatch?.barangay ?? null,
    municipality: barangayMatch?.municipality ?? municipalityMatch?.properties.name ?? null,
    distanceToHibokHibokKm,
    overallHeadline: buildOverallHeadline(categories),
    categories,
    nearestHospital,
    nearestRefuge,
    disclaimer: DEFAULT_DISCLAIMER,
  };
}

export function evaluateAreaRisk(
  boundaryId: string,
  datasets: {
    hazards: HazardFeatureCollection;
    boundaries: BoundaryFeatureCollection;
    manifest: DatasetManifest;
  },
): AreaRiskReport | null {
  const boundary = datasets.boundaries.features.find(
    (feature) => feature.properties.id === boundaryId,
  );
  if (!boundary) {
    return null;
  }

  const categories = RISK_CATEGORY_ORDER.map((category) => {
    const matching = datasets.hazards.features.filter(
      (feature) =>
        feature.properties.hazard_category === category &&
        booleanIntersects(boundary, feature),
    );
    return assessCategory(category, datasets.manifest, matching);
  });

  return {
    boundaryId: boundary.properties.id,
    name: boundary.properties.name,
    municipality: boundary.properties.municipality,
    locationType: boundary.properties.level,
    center: boundary.properties.center,
    overallHeadline: buildOverallHeadline(categories),
    categories,
    disclaimer: DEFAULT_DISCLAIMER,
  };
}
