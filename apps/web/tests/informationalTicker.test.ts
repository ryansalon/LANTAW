import { describe, expect, it } from 'vitest';
import { AGENCY_LINKS } from '@lantaw/core';
import { buildInformationalTickerItems } from '../src/lib/informationalTicker';
import type { TwinTelemetryState } from '../src/lib/telemetryFormat';

const BASE_TELEMETRY: TwinTelemetryState = {
  quakes: {
    feed: 'quakes',
    status: 'live',
    fetchedAt: '2026-12-24T01:00:00.000Z',
    source: 'DOST-PHIVOLCS',
    sourceUrl: AGENCY_LINKS.PHIVOLCS,
    warning: null,
    data: [
      {
        id: 'q-minor-far',
        time: '2026-12-24T00:50:00.000Z',
        magnitude: 2.5,
        depthKm: 12,
        lat: 10.2,
        lng: 123.3,
        place: 'City of Canlaon (Negros Oriental)',
        distanceKm: 190,
        source: 'DOST-PHIVOLCS',
      },
    ],
  },
  weather: null,
  thermal: null,
  volcano: {
    feed: 'volcano',
    status: 'live',
    fetchedAt: '2026-12-24T01:00:00.000Z',
    source: 'DOST-PHIVOLCS',
    sourceUrl: AGENCY_LINKS.PHIVOLCS,
    warning: null,
    data: {
      volcano: 'Mt. Hibok-Hibok',
      alertLevel: 0,
      label: 'Alert Level 0',
      summary: 'Normal',
      updatedAt: '2026-12-24',
    },
  },
  marine: null,
  cyclones: {
    feed: 'cyclones',
    status: 'live',
    fetchedAt: '2026-12-24T01:00:00.000Z',
    source: 'GDACS',
    sourceUrl: AGENCY_LINKS.PAGASA_TCB,
    warning: null,
    data: [],
  },
};

describe('buildInformationalTickerItems', () => {
  it('builds bilingual EN and CEB Camiguin preparedness & live briefing items while filtering minor distant quakes', () => {
    const enItems = buildInformationalTickerItems(BASE_TELEMETRY, 'en');
    expect(enItems.length).toBeGreaterThanOrEqual(8);
    expect(enItems.some((item) => item.badge === 'HOW TO USE')).toBe(true);
    expect(enItems.some((item) => item.badge === 'VOLCANO PDZ')).toBe(true);
    expect(enItems.some((item) => item.badge === 'PAR WATCH')).toBe(true);
    // Minor distant quake (M2.5 @ 190km) should not clutter the Camiguin informational strip
    expect(enItems.some((item) => item.badge === 'SEISMIC')).toBe(false);

    const cebItems = buildInformationalTickerItems(BASE_TELEMETRY, 'ceb');
    expect(cebItems.some((item) => item.badge === 'GIYA')).toBe(true);
    expect(cebItems.some((item) => item.badge === 'PAGPANGANDAM')).toBe(true);
  });

  it('surfaces significant nearby seismic events and active PAR cyclones immediately', () => {
    const activeTelemetry: TwinTelemetryState = {
      ...BASE_TELEMETRY,
      quakes: {
        ...BASE_TELEMETRY.quakes!,
        data: [
          {
            id: 'q-near-42',
            time: '2026-12-24T01:00:00.000Z',
            magnitude: 4.3,
            depthKm: 10,
            lat: 9.21,
            lng: 124.78,
            place: '8 km E of Mambajao (Camiguin)',
            distanceKm: 8,
            source: 'DOST-PHIVOLCS',
          },
        ],
      },
      cyclones: {
        ...BASE_TELEMETRY.cyclones!,
        data: [
          {
            id: 'tc-1',
            name: 'TYPHOON KRISTINE',
            category: 'Typhoon',
            alertLevel: 'orange',
            maxWindKmh: 140,
            lat: 11.2,
            lng: 129.5,
            distanceKm: 560,
            bearingDeg: 68,
            bearingCompass: 'ENE',
            inPar: true,
            proximity: 'par_watch',
            updatedAt: '2026-12-24T01:00:00.000Z',
            source: 'GDACS · Verify DOST-PAGASA',
            url: AGENCY_LINKS.PAGASA_TCB,
          },
        ],
      },
    };

    const items = buildInformationalTickerItems(activeTelemetry, 'en');
    expect(items.some((item) => item.badge === 'SEISMIC' && item.quake?.id === 'q-near-42')).toBe(true);
    expect(items.some((item) => item.badge === 'INSIDE PAR' && item.text.includes('TYPHOON KRISTINE'))).toBe(true);
  });
});
