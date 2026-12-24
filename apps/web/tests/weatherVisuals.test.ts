import { CAMIGUIN_BBOX, HIBOK_HIBOK_CRATER, type WeatherGridPoint } from '@lantaw/core';
import type { Position } from 'geojson';
import { describe, expect, it } from 'vitest';
import {
  bearingToCompass,
  buildThermalScanBoundsGeoJson,
  classifyPagasaRainVisual,
  classifyPagasaWind,
  DEMO_THERMAL_HOTSPOTS,
  detectPhilippineWindRegime,
  formatRadarTimePht,
  interpolateWindAt,
  parseRainViewerResponse,
  RAINVIEWER_MAX_ZOOM,
  windSpeedColor,
} from '../src/lib/weatherVisuals';

function collectCoords(geom: { type: string; coordinates: unknown }, out: Position[]): void {
  if (geom.type === 'Point') {
    out.push(geom.coordinates as Position);
    return;
  }
  if (geom.type === 'LineString' || geom.type === 'MultiPoint') {
    for (const c of geom.coordinates as Position[]) out.push(c);
    return;
  }
  if (geom.type === 'Polygon' || geom.type === 'MultiLineString') {
    for (const ring of geom.coordinates as Position[][]) {
      for (const c of ring) out.push(c);
    }
    return;
  }
  if (geom.type === 'MultiPolygon') {
    for (const poly of geom.coordinates as Position[][][]) {
      for (const ring of poly) {
        for (const c of ring) out.push(c);
      }
    }
  }
}

describe('parseRainViewerResponse', () => {
  it('caps RainViewer native raster zoom at z=7 so high zooms overzoom without unsupported tiles', () => {
    expect(RAINVIEWER_MAX_ZOOM).toBe(7);
  });

  it('parses valid https host and keeps up to the last 12 past frames sorted ascending', () => {
    const past = Array.from({ length: 15 }, (_, i) => ({
      time: 1_700_000_000 + (14 - i) * 600,
      path: `/v2/radar/${1_700_000_000 + (14 - i) * 600}`,
    }));

    const parsed = parseRainViewerResponse({
      host: 'https://tilecache.rainviewer.com/',
      radar: { past },
    });

    expect(parsed).not.toBeNull();
    expect(parsed!.host).toBe('https://tilecache.rainviewer.com');
    expect(parsed!.frames).toHaveLength(12);
    // Ascending order keeping the newest 12 of the 15 frames (indices 3..14 chronologically)
    expect(parsed!.frames[0].time).toBe(1_700_000_000 + 3 * 600);
    expect(parsed!.frames[11].time).toBe(1_700_000_000 + 14 * 600);
    expect(parsed!.frames[11].tileUrl).toBe(
      `https://tilecache.rainviewer.com/v2/radar/${1_700_000_000 + 14 * 600}/256/{z}/{x}/{y}/2/1_1.png`,
    );
  });

  it('rejects non-https hosts and malformed payloads', () => {
    const samplePast = [{ time: 1_700_000_000, path: '/v2/radar/1' }];
    expect(parseRainViewerResponse(null)).toBeNull();
    expect(parseRainViewerResponse('invalid')).toBeNull();
    expect(parseRainViewerResponse({ host: 'http://tilecache.rainviewer.com', radar: { past: samplePast } })).toBeNull();
    expect(parseRainViewerResponse({ host: 'javascript:alert(1)', radar: { past: samplePast } })).toBeNull();
    expect(parseRainViewerResponse({ host: 'not-a-url', radar: { past: samplePast } })).toBeNull();
    expect(parseRainViewerResponse({ host: '', radar: { past: samplePast } })).toBeNull();
  });

  it('skips frames with non-finite timestamps or unsafe paths', () => {
    const parsed = parseRainViewerResponse({
      host: 'https://tilecache.rainviewer.com',
      radar: {
        past: [
          { time: Number.NaN, path: '/v2/radar/nan' },
          { time: -10, path: '/v2/radar/neg' },
          { time: 1_700_000_000, path: 'v2/radar/no-slash' },
          { time: 1_700_000_600, path: '/v2/../escape' },
          { time: 1_700_001_200, path: '/v2/radar/ok' },
        ],
      },
    });

    expect(parsed).not.toBeNull();
    expect(parsed!.frames).toHaveLength(1);
    expect(parsed!.frames[0].path).toBe('/v2/radar/ok');
  });

  it('returns empty frames list when host is valid https but radar.past is empty', () => {
    const parsed = parseRainViewerResponse({
      host: 'https://tilecache.rainviewer.com',
      radar: { past: [] },
    });
    expect(parsed).toEqual({
      host: 'https://tilecache.rainviewer.com',
      frames: [],
    });
  });
});

describe('interpolateWindAt', () => {
  it('guards against an empty grid or non-finite target coordinates', () => {
    expect(interpolateWindAt(9.17, 124.72, [])).toEqual({
      u: 0,
      v: 0,
      speedKmh: 0,
      dirDeg: 0,
    });

    const sample: WeatherGridPoint[] = [
      { lat: 9.17, lng: 124.72, rainMmH: 0, windSpeedKmh: 15, windDirDeg: 90, temperatureC: 28, pressureHpa: 1011 },
    ];
    expect(interpolateWindAt(Number.NaN, 124.72, sample)).toEqual({
      u: 0,
      v: 0,
      speedKmh: 0,
      dirDeg: 0,
    });
  });

  it('computes exact downwind u/v components at grid points for cardinal bearings', () => {
    const cases = [
      { dirDeg: 0, speedKmh: 20, expectedU: 0, expectedV: -20 }, // from North, blowing South
      { dirDeg: 90, speedKmh: 16, expectedU: -16, expectedV: 0 }, // from East, blowing West
      { dirDeg: 180, speedKmh: 12, expectedU: 0, expectedV: 12 }, // from South, blowing North
      { dirDeg: 270, speedKmh: 24, expectedU: 24, expectedV: 0 }, // from West, blowing East
    ];

    for (const c of cases) {
      const point: WeatherGridPoint = {
        lat: 9.17,
        lng: 124.72,
        rainMmH: 0,
        windSpeedKmh: c.speedKmh,
        windDirDeg: c.dirDeg,
        temperatureC: 29,
        pressureHpa: 1010,
      };
      const result = interpolateWindAt(point.lat, point.lng, [point]);
      expect(result.u).toBeCloseTo(c.expectedU, 5);
      expect(result.v).toBeCloseTo(c.expectedV, 5);
      expect(result.speedKmh).toBeCloseTo(c.speedKmh, 5);
      expect(result.dirDeg).toBeCloseTo(c.dirDeg, 4);
    }
  });

  it('uses inverse-distance weighting favoring the closer station', () => {
    const points: WeatherGridPoint[] = [
      { lat: 9.10, lng: 124.70, rainMmH: 0, windSpeedKmh: 40, windDirDeg: 90, temperatureC: 28, pressureHpa: 1010 }, // u=-40
      { lat: 9.20, lng: 124.70, rainMmH: 0, windSpeedKmh: 10, windDirDeg: 90, temperatureC: 28, pressureHpa: 1010 }, // u=-10
    ];

    const nearFirst = interpolateWindAt(9.12, 124.70, points);
    const midpoint = interpolateWindAt(9.15, 124.70, points);
    const nearSecond = interpolateWindAt(9.18, 124.70, points);

    // Midpoint should be exact mean (25 km/h); closer queries lean toward their nearest station.
    expect(midpoint.speedKmh).toBeCloseTo(25, 2);
    expect(midpoint.dirDeg).toBeCloseTo(90, 2);
    expect(nearFirst.speedKmh).toBeGreaterThan(30);
    expect(nearSecond.speedKmh).toBeLessThan(20);
  });

  it('ignores points with non-finite fields', () => {
    const points: WeatherGridPoint[] = [
      { lat: 9.17, lng: 124.72, rainMmH: 0, windSpeedKmh: Number.NaN, windDirDeg: 90, temperatureC: 28, pressureHpa: 1010 },
      { lat: 9.18, lng: 124.72, rainMmH: 0, windSpeedKmh: 18, windDirDeg: 180, temperatureC: 28, pressureHpa: 1010 },
    ];
    const result = interpolateWindAt(9.17, 124.72, points);
    expect(result.speedKmh).toBeCloseTo(18, 4);
    expect(result.dirDeg).toBeCloseTo(180, 4);
  });
});

describe('buildThermalScanBoundsGeoJson', () => {
  it('covers CAMIGUIN_BBOX and centers a watch reticle on Mt. Hibok-Hibok', () => {
    const fc = buildThermalScanBoundsGeoJson();
    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features.length).toBeGreaterThanOrEqual(4);

    const bboxFeature = fc.features.find((f) => f.properties.role === 'scan_bbox');
    expect(bboxFeature).toBeDefined();

    const bboxCoords: Position[] = [];
    collectCoords(bboxFeature!.geometry, bboxCoords);
    const lngs = bboxCoords.map((c) => c[0]);
    const lats = bboxCoords.map((c) => c[1]);
    expect(Math.min(...lngs)).toBeCloseTo(CAMIGUIN_BBOX[0], 3);
    expect(Math.min(...lats)).toBeCloseTo(CAMIGUIN_BBOX[1], 3);
    expect(Math.max(...lngs)).toBeCloseTo(CAMIGUIN_BBOX[2], 3);
    expect(Math.max(...lats)).toBeCloseTo(CAMIGUIN_BBOX[3], 3);

    const reticleFeature = fc.features.find((f) => f.properties.role === 'hibok_reticle');
    expect(reticleFeature).toBeDefined();
    const reticleCoords: Position[] = [];
    collectCoords(reticleFeature!.geometry, reticleCoords);
    const avgLng = reticleCoords.reduce((s, c) => s + c[0], 0) / reticleCoords.length;
    const avgLat = reticleCoords.reduce((s, c) => s + c[1], 0) / reticleCoords.length;
    expect(avgLng).toBeCloseTo(HIBOK_HIBOK_CRATER.lng, 2);
    expect(avgLat).toBeCloseTo(HIBOK_HIBOK_CRATER.lat, 2);

    const labelFeature = fc.features.find((f) => f.properties.role === 'scan_label');
    expect(labelFeature).toBeDefined();
    expect(labelFeature!.properties.label).toMatch(/VIIRS|THERMAL/i);
  });
});

describe('DEMO_THERMAL_HOTSPOTS', () => {
  it('provides exactly two clearly marked demo simulation anomalies', () => {
    expect(DEMO_THERMAL_HOTSPOTS).toHaveLength(2);
    const ids = DEMO_THERMAL_HOTSPOTS.map((h) => h.id);
    expect(ids).toEqual(['demo-hibok-crater', 'demo-upland-brush']);

    for (const hotspot of DEMO_THERMAL_HOTSPOTS) {
      expect(hotspot.satellite).toMatch(/DEMO SIMULATION/i);
      expect(hotspot.confidence).toBe('demo');
      expect(hotspot.lng).toBeGreaterThanOrEqual(CAMIGUIN_BBOX[0]);
      expect(hotspot.lng).toBeLessThanOrEqual(CAMIGUIN_BBOX[2]);
      expect(hotspot.lat).toBeGreaterThanOrEqual(CAMIGUIN_BBOX[1]);
      expect(hotspot.lat).toBeLessThanOrEqual(CAMIGUIN_BBOX[3]);
      expect(hotspot.frp).toBeGreaterThan(0);
    }
  });
});

describe('wind and radar formatting helpers', () => {
  it('converts compass bearings to 8-point labels including wraparound', () => {
    expect(bearingToCompass(0)).toBe('N');
    expect(bearingToCompass(45)).toBe('NE');
    expect(bearingToCompass(90)).toBe('E');
    expect(bearingToCompass(135)).toBe('SE');
    expect(bearingToCompass(180)).toBe('S');
    expect(bearingToCompass(225)).toBe('SW');
    expect(bearingToCompass(270)).toBe('W');
    expect(bearingToCompass(315)).toBe('NW');
    expect(bearingToCompass(359)).toBe('N');
  });

  it('maps wind speeds to consistent calm/breeze/strong/gale colors', () => {
    expect(windSpeedColor(5)).toBe('#66f5d6');
    expect(windSpeedColor(15)).toBe('#00e5ff');
    expect(windSpeedColor(35)).toBe('#f0d060');
    expect(windSpeedColor(55)).toBe('#ff9500');
  });

  it('classifies wind velocity, Philippine synoptic regimes, and rainfall against DOST-PAGASA scales', () => {
    expect(classifyPagasaWind(14).tier).toBe('light');
    expect(classifyPagasaWind(28).tier).toBe('moderate');
    expect(classifyPagasaWind(45)).toMatchObject({ tier: 'strong', tcwsHint: 'TCWS #1' });
    expect(classifyPagasaWind(72)).toMatchObject({ tier: 'gale', tcwsHint: 'TCWS #2' });
    expect(classifyPagasaWind(100)).toMatchObject({ tier: 'storm', tcwsHint: 'TCWS #3' });
    expect(classifyPagasaWind(130)).toMatchObject({ tier: 'typhoon', tcwsHint: 'TCWS #4–5' });

    expect(detectPhilippineWindRegime(45, 22).code).toBe('AMIHAN');
    expect(detectPhilippineWindRegime(95, 18).code).toBe('EASTERLIES');
    expect(detectPhilippineWindRegime(230, 26).code).toBe('HABAGAT');
    expect(detectPhilippineWindRegime(90, 2).code).toBe('CALM');

    expect(classifyPagasaRainVisual(0).label).toBe('DRY');
    expect(classifyPagasaRainVisual(1.2).label).toBe('LIGHT');
    expect(classifyPagasaRainVisual(5.0).label).toBe('MODERATE');
    expect(classifyPagasaRainVisual(10.0).label).toBe('YELLOW · HEAVY');
    expect(classifyPagasaRainVisual(20.0).label).toBe('ORANGE · INTENSE');
    expect(classifyPagasaRainVisual(35.0).label).toBe('RED · TORRENTIAL');
  });

  it('formats unix radar timestamps in PHT', () => {
    // 2026-01-01T00:00:00Z is 08:00 PHT
    expect(formatRadarTimePht(1_767_225_600)).toBe('08:00 PHT');
  });
});
