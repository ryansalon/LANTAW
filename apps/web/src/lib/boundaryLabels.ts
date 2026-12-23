import type { BoundaryFeatureCollection } from '@lantaw/core';
import type { Feature, FeatureCollection, Point } from 'geojson';
import type { BasemapMode } from './urlState';

export interface BoundaryLabelProperties {
  id: string;
  name: string;
  displayName: string;
  municipality: string;
  level: 'municipality' | 'barangay';
}

export interface BoundaryLabelCollections {
  lguLabels: FeatureCollection<Point, BoundaryLabelProperties>;
  barangayLabels: FeatureCollection<Point, BoundaryLabelProperties>;
}

export interface BoundaryLabelPaint {
  lguTextColor: string;
  lguHaloColor: string;
  barangayTextColor: string;
  barangayHaloColor: string;
}

export function buildBoundaryLabelPointsGeoJson(
  boundaries: BoundaryFeatureCollection | null,
): BoundaryLabelCollections {
  const lguFeatures: Array<Feature<Point, BoundaryLabelProperties>> = [];
  const barangayFeatures: Array<Feature<Point, BoundaryLabelProperties>> = [];

  if (!boundaries || !Array.isArray(boundaries.features)) {
    return {
      lguLabels: { type: 'FeatureCollection', features: [] },
      barangayLabels: { type: 'FeatureCollection', features: [] },
    };
  }

  for (const feature of boundaries.features) {
    const props = feature?.properties;
    if (!props || !Array.isArray(props.center) || props.center.length < 2) {
      continue;
    }
    const [lng, lat] = props.center;
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;

    const name = typeof props.name === 'string' ? props.name.trim() : '';
    if (!name) continue;

    if (props.level === 'municipality') {
      lguFeatures.push({
        type: 'Feature',
        properties: {
          id: props.id,
          name,
          displayName: name.toUpperCase(),
          municipality: props.municipality || name,
          level: 'municipality',
        },
        geometry: {
          type: 'Point',
          coordinates: [lng, lat],
        },
      });
    } else if (props.level === 'barangay') {
      barangayFeatures.push({
        type: 'Feature',
        properties: {
          id: props.id,
          name,
          displayName: name,
          municipality: props.municipality,
          level: 'barangay',
        },
        geometry: {
          type: 'Point',
          coordinates: [lng, lat],
        },
      });
    }
  }

  return {
    lguLabels: { type: 'FeatureCollection', features: lguFeatures },
    barangayLabels: { type: 'FeatureCollection', features: barangayFeatures },
  };
}

export interface OffshoreIsletLabelProperties {
  id: string;
  name: string;
  displayName: string;
  municipality: string;
  subtitle: string;
}

export const CAMIGUIN_OFFSHORE_ISLETS = [
  {
    id: 'islet-mantigue-island',
    name: 'Mantigue Island',
    displayName: '◆ Mantigue Island',
    municipality: 'Mahinog',
    subtitle: 'Offshore marine sanctuary · Mahinog',
    lat: 9.1717,
    lng: 124.8253,
  },
  {
    id: 'islet-white-island',
    name: 'White Island',
    displayName: '◆ White Island',
    municipality: 'Mambajao',
    subtitle: 'Offshore tidal sandbar · Mambajao',
    lat: 9.2578,
    lng: 124.6558,
  },
] as const;

export function buildOffshoreIsletsGeoJson(): FeatureCollection<
  Point,
  OffshoreIsletLabelProperties
> {
  return {
    type: 'FeatureCollection',
    features: CAMIGUIN_OFFSHORE_ISLETS.map((islet) => ({
      type: 'Feature',
      properties: {
        id: islet.id,
        name: islet.name,
        displayName: islet.displayName,
        municipality: islet.municipality,
        subtitle: islet.subtitle,
      },
      geometry: {
        type: 'Point',
        coordinates: [islet.lng, islet.lat],
      },
    })),
  };
}

export function getOffshoreIsletLabelPaint(basemap: BasemapMode): {
  textColor: string;
  haloColor: string;
} {
  if (basemap === 'civic') {
    return {
      textColor: '#0e7490',
      haloColor: '#ffffff',
    };
  }
  return {
    textColor: '#80f2ff',
    haloColor: '#04040a',
  };
}

export function getBoundaryLabelPaint(basemap: BasemapMode): BoundaryLabelPaint {
  if (basemap === 'civic') {
    return {
      lguTextColor: '#7c4a03',
      lguHaloColor: '#ffffff',
      barangayTextColor: '#1e293b',
      barangayHaloColor: '#ffffff',
    };
  }
  return {
    lguTextColor: '#f0d060',
    lguHaloColor: '#04040a',
    barangayTextColor: '#e8f6ff',
    barangayHaloColor: '#04040a',
  };
}
