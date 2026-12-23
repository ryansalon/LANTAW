import { describe, expect, it } from 'vitest';
import {
  buildRainMonitorFromCurrentPoints,
  buildRainMonitorFromOpenMeteo,
  buildSimulatedRainMonitor,
  CAMIGUIN_RAIN_STATIONS,
  classifyPagasaRainRate,
  classifyRainAccumulation,
  resolveRainAdvisoryLevel,
  type OpenMeteoHourlyGridItem,
} from '../src/rain';

describe('PAGASA rainfall advisory classification', () => {
  it('classifies hourly rain rates using DOST-PAGASA HRWS thresholds', () => {
    expect(classifyPagasaRainRate(0)).toBe('dry');
    expect(classifyPagasaRainRate(0.4)).toBe('dry');
    expect(classifyPagasaRainRate(0.5)).toBe('light');
    expect(classifyPagasaRainRate(7.4)).toBe('light');
    expect(classifyPagasaRainRate(7.5)).toBe('yellow');
    expect(classifyPagasaRainRate(14.9)).toBe('yellow');
    expect(classifyPagasaRainRate(15.0)).toBe('orange');
    expect(classifyPagasaRainRate(29.9)).toBe('orange');
    expect(classifyPagasaRainRate(30.0)).toBe('red');
    expect(classifyPagasaRainRate(55.0)).toBe('red');
    expect(classifyPagasaRainRate(Number.NaN)).toBe('dry');
  });

  it('classifies multi-hour accumulation watch levels for flash-flood / landslide slopes', () => {
    expect(
      classifyRainAccumulation({ past3hMm: 10, past6hMm: 18, past24hMm: 30 }),
    ).toBe('normal');
    expect(
      classifyRainAccumulation({ past3hMm: 26, past6hMm: 30, past24hMm: 35 }),
    ).toBe('watch');
    expect(
      classifyRainAccumulation({ past3hMm: 12, past6hMm: 42, past24hMm: 50 }),
    ).toBe('watch');
    expect(
      classifyRainAccumulation({ past3hMm: 52, past6hMm: 60, past24hMm: 75 }),
    ).toBe('high');
    expect(
      classifyRainAccumulation({ past3hMm: 12, past6hMm: 25, past24hMm: 125 }),
    ).toBe('high');
  });

  it('escalates dry/light instantaneous rate to at least yellow during high accumulation watch', () => {
    expect(resolveRainAdvisoryLevel('dry', 'high')).toBe('yellow');
    expect(resolveRainAdvisoryLevel('light', 'high')).toBe('yellow');
    expect(resolveRainAdvisoryLevel('orange', 'high')).toBe('orange');
    expect(resolveRainAdvisoryLevel('red', 'normal')).toBe('red');
    expect(resolveRainAdvisoryLevel('dry', 'watch')).toBe('dry');
  });
});

describe('buildRainMonitorFromOpenMeteo', () => {
  it('aggregates 48h past+forecast rainfall and per-municipality readings', () => {
    const nowMs = Date.parse('2026-12-23T13:30:00+08:00');
    const times: string[] = [];
    const mahinogPrecip: number[] = [];
    const mambajaoPrecip: number[] = [];
    const probs: number[] = [];

    // 24 past hours ending at 13:00 PHT, followed by 24 forecast hours
    for (let i = -23; i <= 24; i += 1) {
      const d = new Date(Date.parse('2026-12-23T13:00:00+08:00') + i * 3_600_000);
      const pht = new Date(d.getTime() + 8 * 3_600_000);
      times.push(pht.toISOString().slice(0, 16));
      if (i <= 0) {
        // Heavy last 3 hours in Mahinog/Hubangon
        mahinogPrecip.push(i >= -2 ? 12.0 : 1.0);
        mambajaoPrecip.push(i >= -2 ? 2.0 : 0.5);
        probs.push(80);
      } else {
        mahinogPrecip.push(i === 2 ? 18.5 : 1.0);
        mambajaoPrecip.push(0.5);
        probs.push(i === 2 ? 95 : 40);
      }
    }

    const items: OpenMeteoHourlyGridItem[] = [
      {
        lat: 9.1676,
        lng: 124.767,
        currentRainMmH: 12.0,
        hourlyTimes: times,
        hourlyPrecipitation: mahinogPrecip,
        hourlyProbability: probs,
      },
      {
        lat: 9.2504,
        lng: 124.7219,
        currentRainMmH: 2.0,
        hourlyTimes: times,
        hourlyPrecipitation: mambajaoPrecip,
        hourlyProbability: probs,
      },
    ];

    const summary = buildRainMonitorFromOpenMeteo(items, nowMs);

    expect(summary.advisoryLevel).toBe('yellow');
    expect(summary.rateLevel).toBe('yellow');
    expect(summary.accumulationWatch).toBe('watch');
    expect(summary.currentMaxMmH).toBe(12.0);
    expect(summary.totals.past3hMm).toBe(36.0);
    expect(summary.totals.past24hMm).toBe(57.0);
    expect(summary.peakForecastMmH).toBe(18.5);
    expect(summary.peakForecastTime).toBe('2026-12-23T15:00');
    expect(summary.hourly).toHaveLength(48);
    expect(summary.hourly.filter((h) => !h.isForecast)).toHaveLength(24);
    expect(summary.hourly.filter((h) => h.isForecast)).toHaveLength(24);

    expect(summary.municipalities).toHaveLength(CAMIGUIN_RAIN_STATIONS.length);
    expect(CAMIGUIN_RAIN_STATIONS).toHaveLength(7);
    const mahinog = summary.municipalities.find((m) => m.id === 'mahinog');
    const mambajao = summary.municipalities.find((m) => m.id === 'mambajao');
    const mantigue = summary.municipalities.find((m) => m.id === 'mantigue');
    const whiteIsland = summary.municipalities.find(
      (m) => m.id === 'white_island',
    );
    expect(mahinog?.advisoryLevel).toBe('yellow');
    expect(mahinog?.past3hMm).toBe(36.0);
    expect(mambajao?.advisoryLevel).toBe('light');
    expect(mantigue?.name).toBe('Mantigue Island');
    expect(whiteIsland?.name).toBe('White Island');
  });

  it('gracefully builds a summary from instantaneous points when hourly data is omitted', () => {
    const summary = buildRainMonitorFromCurrentPoints([
      {
        lat: 9.1676,
        lng: 124.767,
        rainMmH: 16.2,
        windSpeedKmh: 22,
        windDirDeg: 70,
        temperatureC: 27,
        pressureHpa: 1008,
      },
    ]);
    expect(summary.advisoryLevel).toBe('orange');
    expect(summary.currentMaxMmH).toBe(16.2);
    expect(summary.hourly).toEqual([]);
    expect(summary.municipalities).toHaveLength(7);
  });

  it('produces clearly tagged simulated summaries for yellow, orange, and red previews', () => {
    const yellow = buildSimulatedRainMonitor('yellow');
    const orange = buildSimulatedRainMonitor('orange');
    const red = buildSimulatedRainMonitor('red');

    expect(yellow.isSimulated).toBe(true);
    expect(yellow.advisoryLevel).toBe('yellow');
    expect(orange.isSimulated).toBe(true);
    expect(orange.advisoryLevel).toBe('orange');
    expect(red.isSimulated).toBe(true);
    expect(red.advisoryLevel).toBe('red');
    expect(red.hourly).toHaveLength(48);
    expect(red.municipalities).toHaveLength(7);
  });
});
