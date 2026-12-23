import type { Feature, FeatureCollection, Point } from 'geojson';
import type { BasemapMode } from './urlState';

export interface VolcanicPeak {
  id: string;
  name: string;
  elevationM: number;
  lat: number;
  lng: number;
  status: string;
}

export interface VolcanicPeakProperties {
  id: string;
  name: string;
  elevationM: number;
  status: string;
  label: string;
}

export interface VolcanicPeakLabelPaint {
  textColor: string;
  haloColor: string;
}

export const CAMIGUIN_VOLCANIC_PEAKS: readonly VolcanicPeak[] = [
  {
    id: 'mt-hibok-hibok',
    name: 'Mt. Hibok-Hibok',
    elevationM: 1332,
    lat: 9.203,
    lng: 124.673,
    status: 'Active stratovolcano',
  },
  {
    id: 'mt-timpoong',
    name: 'Mt. Timpoong',
    elevationM: 1630,
    lat: 9.177,
    lng: 124.715,
    status: 'Highest peak on Camiguin',
  },
  {
    id: 'mt-mambajao',
    name: 'Mt. Mambajao',
    elevationM: 1525,
    lat: 9.188,
    lng: 124.703,
    status: 'Volcanic peak',
  },
  {
    id: 'old-vulcan',
    name: 'Old Vulcan (Mt. Vulcan)',
    elevationM: 580,
    lat: 9.214,
    lng: 124.645,
    status: '1871 volcanic dome',
  },
] as const;

export function formatVolcanicPeakLabel(name: string, elevationM: number): string {
  return `▲ ${name} · ${elevationM.toLocaleString('en-US')}m`;
}

export function buildVolcanicPeaksGeoJson(): FeatureCollection<Point, VolcanicPeakProperties> {
  const features: Array<Feature<Point, VolcanicPeakProperties>> = CAMIGUIN_VOLCANIC_PEAKS.map(
    (peak) => ({
      type: 'Feature',
      properties: {
        id: peak.id,
        name: peak.name,
        elevationM: peak.elevationM,
        status: peak.status,
        label: formatVolcanicPeakLabel(peak.name, peak.elevationM),
      },
      geometry: {
        type: 'Point',
        coordinates: [peak.lng, peak.lat],
      },
    }),
  );

  return {
    type: 'FeatureCollection',
    features,
  };
}

export function getVolcanicPeakLabelPaint(basemap: BasemapMode): VolcanicPeakLabelPaint {
  if (basemap === 'civic') {
    return {
      textColor: '#7c4a03',
      haloColor: '#ffffff',
    };
  }
  return {
    textColor: '#f0d060',
    haloColor: '#04040a',
  };
}
