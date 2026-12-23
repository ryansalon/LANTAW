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
