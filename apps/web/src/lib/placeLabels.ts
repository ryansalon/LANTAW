import type { Feature, FeatureCollection, LineString, Point } from 'geojson';
import type { BasemapMode } from './urlState';

export interface CamiguinPlaceProperties {
  id: string;
  kind: 'street' | 'place';
  name: string;
  category: string;
  municipality: string;
  priority: 1 | 2 | 3;
}

export type CamiguinPlacesFeatureCollection = FeatureCollection<
  LineString | Point,
  CamiguinPlaceProperties
>;

export interface SplitPlaceCollections {
  streets: FeatureCollection<LineString, CamiguinPlaceProperties>;
  majorPlaces: FeatureCollection<Point, CamiguinPlaceProperties>;
  localPlaces: FeatureCollection<Point, CamiguinPlaceProperties>;
}

export interface StreetAndPlaceLabelPaint {
  streetTextColor: string;
  streetHaloColor: string;
  majorPlaceTextColor: string;
  majorPlaceHaloColor: string;
  localPlaceTextColor: string;
  localPlaceHaloColor: string;
}

export function splitPlacesAndStreets(
  fc: CamiguinPlacesFeatureCollection | null | undefined,
): SplitPlaceCollections {
  const streets: Array<Feature<LineString, CamiguinPlaceProperties>> = [];
  const majorPlaces: Array<Feature<Point, CamiguinPlaceProperties>> = [];
  const localPlaces: Array<Feature<Point, CamiguinPlaceProperties>> = [];

  if (!fc || !Array.isArray(fc.features)) {
    return {
      streets: { type: 'FeatureCollection', features: [] },
      majorPlaces: { type: 'FeatureCollection', features: [] },
      localPlaces: { type: 'FeatureCollection', features: [] },
    };
  }

  for (const feature of fc.features) {
    const props = feature?.properties;
    if (!props || typeof props.name !== 'string' || !props.name.trim()) continue;

    if (props.kind === 'street' && feature.geometry?.type === 'LineString') {
      streets.push(feature as Feature<LineString, CamiguinPlaceProperties>);
    } else if (props.kind === 'place' && feature.geometry?.type === 'Point') {
      if (props.priority <= 1) {
        majorPlaces.push(feature as Feature<Point, CamiguinPlaceProperties>);
      } else {
        localPlaces.push(feature as Feature<Point, CamiguinPlaceProperties>);
      }
    }
  }

  return {
    streets: { type: 'FeatureCollection', features: streets },
    majorPlaces: { type: 'FeatureCollection', features: majorPlaces },
    localPlaces: { type: 'FeatureCollection', features: localPlaces },
  };
}

export function getStreetAndPlaceLabelPaint(
  basemap: BasemapMode,
): StreetAndPlaceLabelPaint {
  if (basemap === 'civic') {
    return {
      streetTextColor: '#1e293b',
      streetHaloColor: '#ffffff',
      majorPlaceTextColor: '#0f172a',
      majorPlaceHaloColor: '#ffffff',
      localPlaceTextColor: '#334155',
      localPlaceHaloColor: '#ffffff',
    };
  }
  return {
    streetTextColor: '#f5e6b3',
    streetHaloColor: '#04040a',
    majorPlaceTextColor: '#d4f6ff',
    majorPlaceHaloColor: '#04040a',
    localPlaceTextColor: '#cbd5e1',
    localPlaceHaloColor: '#04040a',
  };
}

function haversineMeters(
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number,
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function minDistanceToLineMeters(
  lat: number,
  lng: number,
  coords: readonly number[][],
): number {
  let min = Number.POSITIVE_INFINITY;
  for (const pt of coords) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const d = haversineMeters(lat, lng, pt[1], pt[0]);
    if (d < min) min = d;
  }
  return min;
}

export interface NearestPlaceMatch {
  kind: 'street' | 'place';
  name: string;
  category: string;
  municipality: string;
  distanceMeters: number;
}

/**
 * Finds the nearest named OSM place (within 120m) or street (within 50m) to a map click.
 */
export function findNearestNamedPlaceOrStreet(
  lat: number,
  lng: number,
  fc: CamiguinPlacesFeatureCollection | null | undefined,
): NearestPlaceMatch | null {
  if (!fc || !Array.isArray(fc.features) || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  let bestPlace: NearestPlaceMatch | null = null;
  let bestStreet: NearestPlaceMatch | null = null;

  for (const feature of fc.features) {
    const props = feature.properties;
    if (!props?.name) continue;

    if (props.kind === 'place' && feature.geometry?.type === 'Point') {
      const [pLng, pLat] = feature.geometry.coordinates;
      const dist = haversineMeters(lat, lng, pLat, pLng);
      if (dist <= 120 && (!bestPlace || dist < bestPlace.distanceMeters)) {
        bestPlace = {
          kind: 'place',
          name: props.name,
          category: props.category,
          municipality: props.municipality,
          distanceMeters: Math.round(dist),
        };
      }
    } else if (props.kind === 'street' && feature.geometry?.type === 'LineString') {
      const dist = minDistanceToLineMeters(lat, lng, feature.geometry.coordinates);
      if (dist <= 50 && (!bestStreet || dist < bestStreet.distanceMeters)) {
        bestStreet = {
          kind: 'street',
          name: props.name,
          category: props.category,
          municipality: props.municipality,
          distanceMeters: Math.round(dist),
        };
      }
    }
  }

  return bestPlace ?? bestStreet;
}
