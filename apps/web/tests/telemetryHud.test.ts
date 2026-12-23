import {
  AGENCY_LINKS,
  LIFELINE_LINKS,
  type MarineSeaStateData,
  type TelemetryEnvelope,
  type VolcanoStatus,
} from '@lantaw/core';
import { describe, expect, it } from 'vitest';
import {
  buildAlertFeedItems,
  buildQuietIslandStatus,
  buildTickerItems,
  deriveFeedConnectivity,
  describeEmptyTabStatus,
  formatVolcanoBadge,
  sanitizeExternalUrl,
  type TwinTelemetryState,
} from '../src/lib/telemetryFormat';
import { isValidEnvelope } from '../src/hooks/useTelemetryFeeds';

const EMPTY_TELEMETRY: TwinTelemetryState = {
  quakes: null,
  weather: null,
  thermal: null,
  volcano: null,
  marine: null,
};

function makeVolcanoEnvelope(
  status: TelemetryEnvelope<VolcanoStatus>['status'],
  alertLevel: number | null,
  sourceUrl: string = AGENCY_LINKS.PHIVOLCS,
): TelemetryEnvelope<VolcanoStatus> {
  return {
    feed: 'volcano',
    status,
    fetchedAt: '2026-12-22T08:00:00.000Z',
    source: 'DOST-PHIVOLCS',
    sourceUrl,
    warning: status === 'unavailable' ? 'PHIVOLCS unreachable' : null,
    data: {
      volcano: 'Mt. Hibok-Hibok',
      alertLevel,
      label: alertLevel === null ? 'Status unavailable' : `Alert Level ${alertLevel}`,
      summary:
        alertLevel === null
          ? 'Could not verify alert level.'
          : `Mt. Hibok-Hibok at Alert Level ${alertLevel}.`,
      updatedAt: alertLevel === null ? null : '2026-12-22',
    },
  };
}

describe('sanitizeExternalUrl', () => {
  it('allows http and https URLs and rejects unsafe schemes', () => {
    expect(sanitizeExternalUrl('https://www.phivolcs.dost.gov.ph/')).toBe(
      'https://www.phivolcs.dost.gov.ph/',
    );
    expect(sanitizeExternalUrl('http://example.com/feed')).toBe(
      'http://example.com/feed',
    );
    expect(sanitizeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeExternalUrl('ftp://example.com/file')).toBeNull();
    expect(sanitizeExternalUrl('/relative/path')).toBeNull();
    expect(sanitizeExternalUrl('')).toBeNull();
    expect(sanitizeExternalUrl(null)).toBeNull();
  });
});

describe('formatVolcanoBadge', () => {
  it('returns STATUS UNAVAILABLE when envelope is null, unavailable, or alertLevel is null', () => {
    for (const env of [
      null,
      makeVolcanoEnvelope('unavailable', null),
      makeVolcanoEnvelope('unavailable', 0),
      makeVolcanoEnvelope('live', null),
    ]) {
      const badge = formatVolcanoBadge(env);
      expect(badge.text).toContain('STATUS UNAVAILABLE');
      expect(badge.text.toUpperCase()).not.toContain('ALERT LEVEL 0');
      expect(badge.text.toUpperCase()).not.toContain('NORMAL');
      expect(badge.tone).toBe('unavailable');
      expect(badge.href).toBe(AGENCY_LINKS.PHIVOLCS);
    }
  });

  it('sanitizes unsafe sourceUrl back to official PHIVOLCS URL and forces it when unavailable', () => {
    const unsafeBadge = formatVolcanoBadge(
      makeVolcanoEnvelope('live', 1, 'javascript:alert(1)'),
    );
    expect(unsafeBadge.href).toBe(AGENCY_LINKS.PHIVOLCS);

    const unavailableBadge = formatVolcanoBadge(
      makeVolcanoEnvelope('unavailable', 0, 'https://example.com/untrusted'),
    );
    expect(unavailableBadge.tone).toBe('unavailable');
    expect(unavailableBadge.href).toBe(AGENCY_LINKS.PHIVOLCS);
  });

  it('rejects malformed out-of-range volcano alertLevel values as STATUS UNAVAILABLE', () => {
    for (const invalidLevel of [-1, 6, 1.5, Number.NaN]) {
      const badge = formatVolcanoBadge(
        makeVolcanoEnvelope('live', invalidLevel, 'https://example.com/other'),
      );
      expect(badge.text).toBe('STATUS UNAVAILABLE');
      expect(badge.tone).toBe('unavailable');
      expect(badge.href).toBe(AGENCY_LINKS.PHIVOLCS);
    }
  });

  it('returns ALERT LEVEL 0 nominal for live level 0 and marks stale envelopes', () => {
    const liveBadge = formatVolcanoBadge(makeVolcanoEnvelope('live', 0));
    expect(liveBadge.text).toBe('ALERT LEVEL 0');
    expect(liveBadge.tone).toBe('nominal');
    expect(liveBadge.isStale).toBe(false);

    const advisoryBadge = formatVolcanoBadge(makeVolcanoEnvelope('live', 1));
    expect(advisoryBadge.text).toBe('ALERT LEVEL 1');
    expect(advisoryBadge.tone).toBe('advisory');

    const alertBadge = formatVolcanoBadge(makeVolcanoEnvelope('live', 3));
    expect(alertBadge.text).toBe('ALERT LEVEL 3');
    expect(alertBadge.tone).toBe('alert');

    const staleBadge = formatVolcanoBadge(makeVolcanoEnvelope('stale', 0));
    expect(staleBadge.text).toContain('ALERT LEVEL 0');
    expect(staleBadge.text).toContain('STALE');
    expect(staleBadge.isStale).toBe(true);

    const fallbackBadge = formatVolcanoBadge(makeVolcanoEnvelope('fallback', 2));
    expect(fallbackBadge.text).toContain('ALERT LEVEL 2');
    expect(fallbackBadge.text).toContain('FALLBACK');
    expect(fallbackBadge.isStale).toBe(false);
  });
});

describe('buildQuietIslandStatus', () => {
  it('returns ALL CLEAR with tone=clear only when quakes, thermal, and volcano are all reporting with zero events', () => {
    const telemetry: TwinTelemetryState = {
      ...EMPTY_TELEMETRY,
      quakes: {
        feed: 'quakes',
        status: 'live',
        fetchedAt: '2026-12-22T08:15:00.000Z',
        source: 'DOST-PHIVOLCS + USGS',
        sourceUrl: AGENCY_LINKS.PHIVOLCS,
        warning: null,
        data: [],
      },
      thermal: {
        feed: 'thermal',
        status: 'live',
        fetchedAt: '2026-12-22T08:20:00.000Z',
        source: 'NASA FIRMS',
        sourceUrl: AGENCY_LINKS.NASA_FIRMS,
        warning: null,
        data: [],
      },
      volcano: makeVolcanoEnvelope('live', 0),
      marine: null,
    };

    const status = buildQuietIslandStatus(telemetry);
    expect(status.isAllClear).toBe(true);
    expect(status.tone).toBe('clear');
    expect(status.headline).toContain('ALL CLEAR');
    expect(status.lastSyncedAt).toBeTruthy();
    expect(status.lastSyncedAt).toContain('16:20');
    expect(status.lastSyncedAt).toContain('PHT');
  });

  it('returns amber partial coverage instead of ALL CLEAR when one or more hazard feeds are unavailable', () => {
    const quakesOnlyStatus = buildQuietIslandStatus({
      ...EMPTY_TELEMETRY,
      quakes: {
        feed: 'quakes',
        status: 'live',
        fetchedAt: '2026-12-22T08:15:00.000Z',
        source: 'DOST-PHIVOLCS + USGS',
        sourceUrl: AGENCY_LINKS.PHIVOLCS,
        warning: null,
        data: [],
      },
      thermal: {
        feed: 'thermal',
        status: 'unavailable',
        fetchedAt: '2026-12-22T08:15:00.000Z',
        source: 'NASA FIRMS',
        sourceUrl: AGENCY_LINKS.NASA_FIRMS,
        warning: 'NASA_FIRMS_KEY unset',
        data: [],
      },
      volcano: makeVolcanoEnvelope('unavailable', null),
    });

    expect(quakesOnlyStatus.isAllClear).toBe(false);
    expect(quakesOnlyStatus.tone).toBe('partial');
    expect(quakesOnlyStatus.headline).toBe('NO ALERTS IN REPORTING FEEDS · PARTIAL COVERAGE');
    expect(quakesOnlyStatus.detail.toLowerCase()).toContain('thermal');
    expect(quakesOnlyStatus.detail.toLowerCase()).toContain('volcano');

    const missingVolcanoStatus = buildQuietIslandStatus({
      ...EMPTY_TELEMETRY,
      quakes: {
        feed: 'quakes',
        status: 'live',
        fetchedAt: '2026-12-22T08:15:00.000Z',
        source: 'DOST-PHIVOLCS + USGS',
        sourceUrl: AGENCY_LINKS.PHIVOLCS,
        warning: null,
        data: [],
      },
      thermal: {
        feed: 'thermal',
        status: 'live',
        fetchedAt: '2026-12-22T08:15:00.000Z',
        source: 'NASA FIRMS',
        sourceUrl: AGENCY_LINKS.NASA_FIRMS,
        warning: null,
        data: [],
      },
      volcano: makeVolcanoEnvelope('unavailable', null),
    });

    expect(missingVolcanoStatus.isAllClear).toBe(false);
    expect(missingVolcanoStatus.tone).toBe('partial');
    expect(missingVolcanoStatus.detail.toLowerCase()).toContain('volcano');
  });

  it('ignores data arrays on unavailable quakes and thermal envelopes', () => {
    const telemetry: TwinTelemetryState = {
      ...EMPTY_TELEMETRY,
      quakes: {
        feed: 'quakes',
        status: 'unavailable',
        fetchedAt: '2026-12-22T08:15:00.000Z',
        source: 'DOST-PHIVOLCS + USGS',
        sourceUrl: AGENCY_LINKS.PHIVOLCS,
        warning: 'Down',
        data: [
          {
            id: 'bogus-q',
            time: '2026-12-22T08:10:00.000Z',
            magnitude: 5.2,
            depthKm: 10,
            lat: 9.2,
            lng: 124.7,
            place: 'Should be ignored',
            distanceKm: 5,
            source: 'USGS',
          },
        ],
      },
      thermal: {
        feed: 'thermal',
        status: 'unavailable',
        fetchedAt: '2026-12-22T08:15:00.000Z',
        source: 'NASA FIRMS',
        sourceUrl: AGENCY_LINKS.NASA_FIRMS,
        warning: 'Down',
        data: [
          {
            id: 'bogus-t',
            lat: 9.2,
            lng: 124.7,
            brightness: 340,
            confidence: 'h',
            acqDateTime: '2026-12-22T08:10:00.000Z',
            satellite: 'N',
            frp: 25,
          },
        ],
      },
    };

    const status = buildQuietIslandStatus(telemetry);
    expect(status.isAllClear).toBe(false);
    expect(status.tone).toBe('unavailable');
    expect(status.headline).toBe('LIVE FEEDS UNAVAILABLE');
    expect(buildAlertFeedItems(telemetry)).toEqual([]);
  });

  it('returns isAllClear false when quakes are present or feeds are unavailable', () => {
    const offlineStatus = buildQuietIslandStatus(EMPTY_TELEMETRY);
    expect(offlineStatus.isAllClear).toBe(false);
    expect(offlineStatus.tone).toBe('unavailable');
    expect(offlineStatus.lastSyncedAt).toBeNull();

    const activeQuakeStatus = buildQuietIslandStatus({
      ...EMPTY_TELEMETRY,
      quakes: {
        feed: 'quakes',
        status: 'fallback',
        fetchedAt: '2026-12-22T08:15:00.000Z',
        source: 'USGS',
        sourceUrl: AGENCY_LINKS.USGS,
        warning: null,
        data: [
          {
            id: 'q1',
            time: '2026-12-22T08:10:00.000Z',
            magnitude: 4.2,
            depthKm: 12,
            lat: 9.6,
            lng: 124.7,
            place: '48 km N of Mambajao',
            distanceKm: 48,
            source: 'USGS',
          },
        ],
      },
    });
    expect(activeQuakeStatus.isAllClear).toBe(false);
    expect(activeQuakeStatus.tone).toBe('alert');
  });
});

describe('buildTickerItems', () => {
  it('builds structured entries for quakes, weather, and Hibok-Hibok status', () => {
    const telemetry: TwinTelemetryState = {
      quakes: {
        feed: 'quakes',
        status: 'fallback',
        fetchedAt: '2026-12-22T08:15:00.000Z',
        source: 'USGS',
        sourceUrl: AGENCY_LINKS.USGS,
        warning: 'PHIVOLCS unavailable',
        data: [
          {
            id: 'usgs-1',
            time: '2026-12-22T08:10:00.000Z',
            magnitude: 4.2,
            depthKm: 10,
            lat: 9.6,
            lng: 124.72,
            place: '48 km N of Mambajao',
            distanceKm: 48,
            source: 'USGS',
          },
        ],
      },
      weather: {
        feed: 'weather',
        status: 'live',
        fetchedAt: '2026-12-22T08:15:00.000Z',
        source: 'Open-Meteo',
        sourceUrl: AGENCY_LINKS.OPEN_METEO,
        warning: null,
        data: {
          islandSummary: {
            rainMmH: 2.4,
            windSpeedKmh: 18.2,
            windDirDeg: 45,
            temperatureC: 28.5,
            pressureHpa: 1011,
            condition: 'Light rain',
          },
          points: [
            {
              lat: 9.17,
              lng: 124.72,
              rainMmH: 2.4,
              windSpeedKmh: 18.2,
              windDirDeg: 45,
              temperatureC: 28.5,
              pressureHpa: 1011,
            },
          ],
        },
      },
      thermal: null,
      volcano: makeVolcanoEnvelope('unavailable', null),
      marine: null,
    };

    const items = buildTickerItems(telemetry);
    const labels = items.map((item) => item.label);

    expect(labels.some((l) => l.includes('M4.2') && l.includes('48 km N of Mambajao'))).toBe(
      true,
    );
    expect(labels.some((l) => l.includes('FALLBACK'))).toBe(true);
    expect(labels.some((l) => l.includes('Rain 2.4 mm/h') && l.includes('Wind 18 km/h'))).toBe(
      true,
    );
    expect(labels.some((l) => l.includes('STATUS UNAVAILABLE'))).toBe(true);

    const quakeItem = items.find((i) => i.category === 'quake');
    expect(quakeItem?.action).toBe('fly_quake');
    expect(quakeItem?.quake).toEqual({ id: 'usgs-1', lat: 9.6, lng: 124.72 });
  });
});

describe('buildAlertFeedItems', () => {
  it('sorts items newest-first and sanitizes non-http/https URLs to null', () => {
    const telemetry: TwinTelemetryState = {
      quakes: {
        feed: 'quakes',
        status: 'live',
        fetchedAt: '2026-12-22T08:00:00.000Z',
        source: 'DOST-PHIVOLCS',
        sourceUrl: 'javascript:alert(1)',
        warning: null,
        data: [
          {
            id: 'q-old',
            time: '2026-12-22T06:00:00.000Z',
            magnitude: 2.8,
            depthKm: 15,
            lat: 9.3,
            lng: 124.8,
            place: 'Older event',
            distanceKm: 17,
            source: 'DOST-PHIVOLCS',
            url: 'javascript:evil()',
          },
          {
            id: 'q-new',
            time: '2026-12-22T08:30:00.000Z',
            magnitude: 4.5,
            depthKm: 8,
            lat: 9.4,
            lng: 124.6,
            place: 'Newest event',
            distanceKm: 28,
            source: 'USGS',
            url: 'https://earthquake.usgs.gov/earthquakes/eventpage/q-new',
          },
        ],
      },
      weather: {
        feed: 'weather',
        status: 'live',
        fetchedAt: '2026-12-22T07:30:00.000Z',
        source: 'Open-Meteo',
        sourceUrl: AGENCY_LINKS.OPEN_METEO,
        warning: null,
        data: {
          islandSummary: {
            rainMmH: 0,
            windSpeedKmh: 12,
            windDirDeg: 90,
            temperatureC: 29,
            pressureHpa: 1012,
            condition: 'Calm & mostly dry',
          },
          points: [
            {
              lat: 9.17,
              lng: 124.72,
              rainMmH: 0,
              windSpeedKmh: 12,
              windDirDeg: 90,
              temperatureC: 29,
              pressureHpa: 1012,
            },
          ],
        },
      },
      thermal: {
        feed: 'thermal',
        status: 'live',
        fetchedAt: '2026-12-22T08:05:00.000Z',
        source: 'NASA FIRMS',
        sourceUrl: 'data:text/html,bad',
        warning: null,
        data: [
          {
            id: 't-1',
            lat: 9.19,
            lng: 124.69,
            brightness: 332,
            confidence: 'high',
            acqDateTime: '2026-12-22T08:10:00.000Z',
            satellite: 'N',
            frp: 14.2,
          },
        ],
      },
      volcano: makeVolcanoEnvelope('stale', 0, 'https://www.phivolcs.dost.gov.ph/'),
      marine: null,
    };

    const items = buildAlertFeedItems(telemetry);
    expect(items.map((item) => item.id)).toEqual([
      'quake-q-new',
      'thermal-t-1',
      'volcano-hibok-hibok',
      'weather-summary',
      'quake-q-old',
    ]);

    expect(items.find((i) => i.id === 'quake-q-new')?.sourceUrl).toBe(
      'https://earthquake.usgs.gov/earthquakes/eventpage/q-new',
    );
    expect(items.find((i) => i.id === 'quake-q-old')?.sourceUrl).toBeNull();
    expect(items.find((i) => i.id === 'thermal-t-1')?.sourceUrl).toBeNull();
  });
});

describe('deriveFeedConnectivity', () => {
  it('reflects syncing, live, degraded, fallback, stale, and offline states honestly', () => {
    expect(deriveFeedConnectivity(EMPTY_TELEMETRY, null, true).label).toBe('SYNCING');
    expect(deriveFeedConnectivity(EMPTY_TELEMETRY, 'load failed', false).label).toBe(
      'OFFLINE',
    );
    expect(
      deriveFeedConnectivity(
        {
          ...EMPTY_TELEMETRY,
          quakes: {
            feed: 'quakes',
            status: 'fallback',
            fetchedAt: '2026-12-22T08:00:00.000Z',
            source: 'USGS',
            sourceUrl: AGENCY_LINKS.USGS,
            warning: null,
            data: [],
          },
        },
        null,
        false,
      ).label,
    ).toBe('FALLBACK');
    expect(
      deriveFeedConnectivity(
        {
          ...EMPTY_TELEMETRY,
          quakes: {
            feed: 'quakes',
            status: 'fallback',
            fetchedAt: '2026-12-22T08:00:00.000Z',
            source: 'USGS',
            sourceUrl: AGENCY_LINKS.USGS,
            warning: null,
            data: [],
          },
          volcano: makeVolcanoEnvelope('stale', 0),
        },
        null,
        false,
      ).label,
    ).toBe('STALE');
    expect(
      deriveFeedConnectivity(
        {
          ...EMPTY_TELEMETRY,
          quakes: {
            feed: 'quakes',
            status: 'live',
            fetchedAt: '2026-12-22T08:00:00.000Z',
            source: 'DOST-PHIVOLCS',
            sourceUrl: AGENCY_LINKS.PHIVOLCS,
            warning: null,
            data: [],
          },
          volcano: makeVolcanoEnvelope('unavailable', null),
        },
        null,
        false,
      ).label,
    ).toBe('DEGRADED');
    expect(
      deriveFeedConnectivity(
        {
          ...EMPTY_TELEMETRY,
          quakes: {
            feed: 'quakes',
            status: 'unavailable',
            fetchedAt: '2026-12-22T08:00:00.000Z',
            source: 'DOST-PHIVOLCS',
            sourceUrl: AGENCY_LINKS.PHIVOLCS,
            warning: null,
            data: [],
          },
          volcano: makeVolcanoEnvelope('unavailable', null),
        },
        null,
        false,
      ).label,
    ).toBe('OFFLINE');
    expect(
      deriveFeedConnectivity(
        {
          ...EMPTY_TELEMETRY,
          quakes: {
            feed: 'quakes',
            status: 'live',
            fetchedAt: '2026-12-22T08:00:00.000Z',
            source: 'DOST-PHIVOLCS',
            sourceUrl: AGENCY_LINKS.PHIVOLCS,
            warning: null,
            data: [],
          },
          volcano: makeVolcanoEnvelope('live', 0),
        },
        null,
        false,
      ).label,
    ).toBe('LIVE');
  });
});

describe('describeEmptyTabStatus', () => {
  it('never renders ALL CLEAR on a filtered tab whose underlying feed is unavailable', () => {
    const partialTelemetry: TwinTelemetryState = {
      quakes: {
        feed: 'quakes',
        status: 'live',
        fetchedAt: '2026-12-22T08:00:00.000Z',
        source: 'DOST-PHIVOLCS',
        sourceUrl: AGENCY_LINKS.PHIVOLCS,
        warning: null,
        data: [],
      },
      weather: null,
      thermal: {
        feed: 'thermal',
        status: 'unavailable',
        fetchedAt: '2026-12-22T08:00:00.000Z',
        source: 'NASA FIRMS',
        sourceUrl: AGENCY_LINKS.NASA_FIRMS,
        warning: 'NASA_FIRMS_KEY missing',
        data: [],
      },
      volcano: makeVolcanoEnvelope('live', 0),
      marine: null,
    };

    expect(describeEmptyTabStatus('quake', partialTelemetry)).toMatchObject({
      tone: 'clear',
      heading: 'ALL CLEAR',
    });
    expect(describeEmptyTabStatus('fire', partialTelemetry)).toMatchObject({
      tone: 'unavailable',
      heading: 'FEED UNAVAILABLE',
    });
    expect(describeEmptyTabStatus('weather', partialTelemetry)).toMatchObject({
      tone: 'unavailable',
      heading: 'FEED UNAVAILABLE',
    });

    const liveThermalEmpty: TwinTelemetryState = {
      ...partialTelemetry,
      thermal: {
        ...partialTelemetry.thermal!,
        status: 'live',
        warning: null,
      },
    };
    expect(describeEmptyTabStatus('fire', liveThermalEmpty)).toMatchObject({
      tone: 'clear',
      heading: 'ALL CLEAR',
    });
  });
});

describe('isValidEnvelope', () => {
  it('validates per-feed data shapes strictly', () => {
    expect(
      isValidEnvelope(
        { feed: 'quakes', status: 'live', fetchedAt: '2026-12-22T00:00:00Z', data: [] },
        'quakes',
      ),
    ).toBe(true);
    expect(
      isValidEnvelope(
        { feed: 'quakes', status: 'live', fetchedAt: '2026-12-22T00:00:00Z', data: {} },
        'quakes',
      ),
    ).toBe(false);
    expect(
      isValidEnvelope(
        {
          feed: 'weather',
          status: 'live',
          fetchedAt: '2026-12-22T00:00:00Z',
          data: { points: [], islandSummary: { rainMmH: 0 } },
        },
        'weather',
      ),
    ).toBe(true);
    expect(
      isValidEnvelope(
        {
          feed: 'weather',
          status: 'live',
          fetchedAt: '2026-12-22T00:00:00Z',
          data: { points: 'bad', islandSummary: null },
        },
        'weather',
      ),
    ).toBe(false);
    expect(
      isValidEnvelope(
        {
          feed: 'volcano',
          status: 'unavailable',
          fetchedAt: '2026-12-22T00:00:00Z',
          data: { volcano: 'Mt. Hibok-Hibok', alertLevel: null },
        },
        'volcano',
      ),
    ).toBe(true);
    expect(
      isValidEnvelope(
        {
          feed: 'volcano',
          status: 'live',
          fetchedAt: '2026-12-22T00:00:00Z',
          data: { volcano: 'Mt. Hibok-Hibok', alertLevel: '0' },
        },
        'volcano',
      ),
    ).toBe(false);
    expect(
      isValidEnvelope(
        {
          feed: 'volcano',
          status: 'live',
          fetchedAt: '2026-12-22T00:00:00Z',
          data: { volcano: 'Mt. Hibok-Hibok' },
        },
        'volcano',
      ),
    ).toBe(false);
    for (const invalidLevel of [-1, 6, 1.5, Number.NaN]) {
      expect(
        isValidEnvelope(
          {
            feed: 'volcano',
            status: 'live',
            fetchedAt: '2026-12-22T00:00:00Z',
            data: { volcano: 'Mt. Hibok-Hibok', alertLevel: invalidLevel },
          },
          'volcano',
        ),
      ).toBe(false);
    }
    for (const validLevel of [0, 1, 2, 3, 4, 5]) {
      expect(
        isValidEnvelope(
          {
            feed: 'volcano',
            status: 'live',
            fetchedAt: '2026-12-22T00:00:00Z',
            data: { volcano: 'Mt. Hibok-Hibok', alertLevel: validLevel },
          },
          'volcano',
        ),
      ).toBe(true);
    }

    expect(
      isValidEnvelope(
        {
          feed: 'marine',
          status: 'live',
          fetchedAt: '2026-12-22T08:00:00.000Z',
          data: {
            ports: [
              {
                id: 'benoni',
                name: 'Benoni Port',
                municipality: 'Mahinog',
                lat: 9.138,
                lng: 124.795,
                waveHeightM: 1.2,
                swellWaveHeightM: 0.7,
                waveDirectionDeg: 110,
                wavePeriodS: 6.1,
                seaState: 'moderate',
              },
            ],
            maxWaveHeightM: 1.2,
            worstSeaState: 'moderate',
            guidanceNote: 'Model wave guidance only.',
          },
        },
        'marine',
      ),
    ).toBe(true);

    expect(
      isValidEnvelope(
        {
          feed: 'marine',
          status: 'live',
          fetchedAt: '2026-12-22T08:00:00.000Z',
          data: {
            ports: [{ id: 'benoni', name: 'Benoni Port', waveHeightM: -1, seaState: 'calm' }],
            maxWaveHeightM: 0,
            worstSeaState: 'calm',
          },
        },
        'marine',
      ),
    ).toBe(false);

    expect(
      isValidEnvelope(
        {
          feed: 'marine',
          status: 'live',
          fetchedAt: '2026-12-22T08:00:00.000Z',
          data: {
            ports: [],
            maxWaveHeightM: 0,
            worstSeaState: 'extreme',
          },
        },
        'marine',
      ),
    ).toBe(false);
  });
});

describe('marine sea-state formatting', () => {
  it('includes Benoni-Balingoan summary and rough-sea alerts in ticker and alerts feed without claiming official PCG status', () => {
    const marineEnv: TelemetryEnvelope<MarineSeaStateData> = {
      feed: 'marine',
      status: 'live',
      fetchedAt: '2026-12-22T08:30:00.000Z',
      source: 'Open-Meteo Marine',
      sourceUrl: LIFELINE_LINKS.OPEN_METEO_MARINE,
      warning: null,
      data: {
        ports: [
          {
            id: 'benoni',
            name: 'Benoni Port',
            municipality: 'Mahinog',
            lat: 9.138,
            lng: 124.795,
            waveHeightM: 1.8,
            swellWaveHeightM: 1.1,
            waveDirectionDeg: 105,
            wavePeriodS: 7.4,
            seaState: 'rough',
          },
          {
            id: 'balbagon',
            name: 'Balbagon Port',
            municipality: 'Mambajao',
            lat: 9.254,
            lng: 124.745,
            waveHeightM: 2.6,
            swellWaveHeightM: 1.9,
            waveDirectionDeg: 40,
            wavePeriodS: 8.8,
            seaState: 'very_rough',
          },
          {
            id: 'guinsiliban',
            name: 'Guinsiliban Port',
            municipality: 'Guinsiliban',
            lat: 9.104,
            lng: 124.788,
            waveHeightM: 0.5,
            swellWaveHeightM: 0.3,
            waveDirectionDeg: 120,
            wavePeriodS: 4.9,
            seaState: 'calm',
          },
        ],
        maxWaveHeightM: 2.6,
        worstSeaState: 'very_rough',
        guidanceNote:
          'Model wave guidance only — verify trip status with PCG Northern Mindanao.',
      },
    };

    const telemetry: TwinTelemetryState = {
      ...EMPTY_TELEMETRY,
      marine: marineEnv,
    };

    const ticker = buildTickerItems(telemetry);
    const marineTicker = ticker.find((item) => item.category === 'marine');
    expect(marineTicker).toBeDefined();
    expect(marineTicker?.label).toContain('BENONI');
    expect(marineTicker?.label).toContain('1.8m');
    expect(marineTicker?.label.toUpperCase()).not.toContain('CANCELLED');
    expect(marineTicker?.tone).toBe('alert');

    const alerts = buildAlertFeedItems(telemetry);
    const lifelineAlerts = alerts.filter((a) => a.category === 'lifelines');
    expect(lifelineAlerts.length).toBeGreaterThanOrEqual(2);
    expect(lifelineAlerts.some((a) => a.title.includes('Benoni'))).toBe(true);
    expect(lifelineAlerts.some((a) => a.title.includes('Balbagon'))).toBe(true);
    expect(lifelineAlerts.some((a) => a.detail.toLowerCase().includes('pcg'))).toBe(true);
    expect(describeEmptyTabStatus('lifelines', EMPTY_TELEMETRY)).toMatchObject({
      tone: 'unavailable',
      heading: 'FEED UNAVAILABLE',
    });
  });
});
