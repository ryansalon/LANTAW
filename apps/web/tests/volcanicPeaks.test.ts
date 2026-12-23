import { CAMIGUIN_BBOX } from '@lantaw/core';
import { describe, expect, it } from 'vitest';
import {
  buildVolcanicPeaksGeoJson,
  CAMIGUIN_VOLCANIC_PEAKS,
  getVolcanicPeakLabelPaint,
} from '../src/lib/volcanicPeaks';

describe('volcanicPeaks', () => {
  it('builds a Point FeatureCollection with all 4 Camiguin summits inside CAMIGUIN_BBOX', () => {
    const fc = buildVolcanicPeaksGeoJson();
    const [minLng, minLat, maxLng, maxLat] = CAMIGUIN_BBOX;

    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features).toHaveLength(4);
    expect(CAMIGUIN_VOLCANIC_PEAKS).toHaveLength(4);

    const names = fc.features.map((f) => f.properties.name);
    expect(names).toContain('Mt. Hibok-Hibok');
    expect(names).toContain('Mt. Timpoong');
    expect(names).toContain('Mt. Mambajao');
    expect(names).toContain('Old Vulcan (Mt. Vulcan)');

    for (const feature of fc.features) {
      expect(feature.geometry.type).toBe('Point');
      const [lng, lat] = feature.geometry.coordinates;
      expect(lng).toBeGreaterThanOrEqual(minLng);
      expect(lng).toBeLessThanOrEqual(maxLng);
      expect(lat).toBeGreaterThanOrEqual(minLat);
      expect(lat).toBeLessThanOrEqual(maxLat);

      expect(Number.isFinite(feature.properties.elevationM)).toBe(true);
      expect(feature.properties.elevationM).toBeGreaterThan(0);
      expect(feature.properties.label).toBe(
        `▲ ${feature.properties.name} · ${feature.properties.elevationM.toLocaleString('en-US')}m`,
      );
    }
  });

  it('matches exact reference elevations and highest summit', () => {
    const fc = buildVolcanicPeaksGeoJson();
    const byName = new Map(fc.features.map((f) => [f.properties.name, f.properties]));

    expect(byName.get('Mt. Hibok-Hibok')?.label).toBe('▲ Mt. Hibok-Hibok · 1,332m');
    expect(byName.get('Mt. Timpoong')?.label).toBe('▲ Mt. Timpoong · 1,630m');
    expect(byName.get('Mt. Mambajao')?.label).toBe('▲ Mt. Mambajao · 1,525m');
    expect(byName.get('Old Vulcan (Mt. Vulcan)')?.label).toBe(
      '▲ Old Vulcan (Mt. Vulcan) · 580m',
    );
  });

  it('returns basemap-adaptive gold/amber colors', () => {
    expect(getVolcanicPeakLabelPaint('night')).toEqual({
      textColor: '#f0d060',
      haloColor: '#04040a',
    });
    expect(getVolcanicPeakLabelPaint('sat')).toEqual({
      textColor: '#f0d060',
      haloColor: '#04040a',
    });
    expect(getVolcanicPeakLabelPaint('civic')).toEqual({
      textColor: '#7c4a03',
      haloColor: '#ffffff',
    });
  });
});
