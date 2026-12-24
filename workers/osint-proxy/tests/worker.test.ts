import { describe, expect, it, vi } from 'vitest';
import type {
  CycloneItem,
  MarineSeaStateData,
  QuakeItem,
  TelemetryEnvelope,
  ThermalHotspot,
  VolcanoStatus,
  WeatherGridData,
} from '@lantaw/core';
import { handleRequest } from '../src/index';
import type { KVLike, WorkerEnv } from '../src/env';

class MemoryKV implements KVLike {
  readonly store = new Map<string, string>();
  putCount = 0;

  async get(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async put(
    key: string,
    value: string,
    _options?: { expirationTtl?: number },
  ): Promise<void> {
    this.putCount += 1;
    this.store.set(key, value);
  }
}

function makeEnv(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    TELEMETRY_CACHE: new MemoryKV(),
    ...overrides,
  };
}

function makeSeededQuakesKv(storedAtMs: number, ttlSeconds = 180): MemoryKV {
  const kv = new MemoryKV();
  const envelope: TelemetryEnvelope<QuakeItem[]> = {
    feed: 'quakes',
    status: 'live',
    fetchedAt: new Date(storedAtMs).toISOString(),
    source: 'DOST-PHIVOLCS + USGS',
    sourceUrl: 'https://earthquake.phivolcs.dost.gov.ph/',
    warning: null,
    data: [
      {
        id: 'cached-q1',
        time: new Date(storedAtMs - 60_000).toISOString(),
        magnitude: 3.1,
        depthKm: 12,
        lat: 9.19,
        lng: 124.71,
        place: '004 km NW of Mambajao (Camiguin)',
        distanceKm: 2.5,
        source: 'DOST-PHIVOLCS',
      },
    ],
  };
  kv.store.set(
    'feed:quakes',
    JSON.stringify({ envelope, storedAtMs, ttlSeconds }),
  );
  return kv;
}

const PHIVOLCS_QUAKES_HTML = `
<html>
  <body>
    <table class="MsoNormalTable">
      <tr>
        <th>Date - Time (Philippine Time)</th>
        <th>Latitude</th>
        <th>Longitude</th>
        <th>Depth (km)</th>
        <th>Mag</th>
        <th>Location</th>
      </tr>
      <tr>
        <td><a href="/2026_Earthquake_Information/December/2026_1222_0700_B1.html">22 December 2026 - 03:00 PM</a></td>
        <td>9.21</td>
        <td>124.73</td>
        <td>010</td>
        <td>3.4</td>
        <td>005 km N 15° E of Mambajao (Camiguin)</td>
      </tr>
      <tr>
        <td><a href="/2026_Earthquake_Information/December/2026_1222_0600_B1.html">22 December 2026 - 02:00 PM</a></td>
        <td>8.95</td>
        <td>125.10</td>
        <td>025</td>
        <td>2.8</td>
        <td>012 km W of Gingoog City (Misamis Oriental)</td>
      </tr>
      <tr>
        <td><a href="/2026_Earthquake_Information/December/2026_1222_0500_B1.html">22 December 2026 - 01:00 PM</a></td>
        <td>14.60</td>
        <td>121.00</td>
        <td>015</td>
        <td>4.9</td>
        <td>Manila (too far from Camiguin)</td>
      </tr>
    </table>
  </body>
</html>
`;

const USGS_QUAKES_JSON = {
  type: 'FeatureCollection',
  features: [
    {
      id: 'us_dup_with_phivolcs',
      type: 'Feature',
      properties: {
        mag: 3.3,
        // 22 December 2026 - 03:01 PM PHT = 07:01 UTC (1 min and ~3 km from PHIVOLCS row)
        time: Date.parse('2026-12-22T07:01:00.000Z'),
        place: '6 km N of Mambajao, Philippines',
        url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us_dup_with_phivolcs',
      },
      geometry: {
        type: 'Point',
        coordinates: [124.75, 9.22, 11],
      },
    },
    {
      id: 'us_unique_near',
      type: 'Feature',
      properties: {
        mag: 4.1,
        time: Date.parse('2026-12-22T08:15:00.000Z'),
        place: '18 km SW of Catarman, Philippines',
        url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us_unique_near',
      },
      geometry: {
        type: 'Point',
        coordinates: [124.52, 9.02, 18],
      },
    },
    {
      id: 'us_too_far',
      type: 'Feature',
      properties: {
        mag: 5.4,
        time: Date.parse('2026-12-22T08:30:00.000Z'),
        place: 'Near Luzon, Philippines',
        url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us_too_far',
      },
      geometry: {
        type: 'Point',
        coordinates: [121.0, 14.6, 30],
      },
    },
  ],
};

const PHIVOLCS_VOLCANO_ALERT_0_HTML = `
<html>
  <body>
    <table>
      <tr><th>Volcano</th><th>Alert Level</th><th>Advisory</th></tr>
      <tr><td>Mayon</td><td>Alert Level 2</td><td>Moderate unrest — 2026-12-22</td></tr>
      <tr><td>Hibok-Hibok</td><td>Alert Level 0</td><td>Normal activity observed — 2026-12-22</td></tr>
    </table>
  </body>
</html>
`;

const PHIVOLCS_VOLCANO_ALERT_1_HTML = `
<html>
  <body>
    <table>
      <tr><th>Volcano</th><th>Alert Level</th><th>Advisory</th></tr>
      <tr><td>Taal</td><td>Alert Level 1</td><td>Low-level unrest — 2026-12-22</td></tr>
      <tr><td>Mt. Hibok-Hibok</td><td>Alert Level 1</td><td>Low-level seismic unrest — 2026-12-22</td></tr>
    </table>
  </body>
</html>
`;

const PHIVOLCS_VOLCANO_CHANGED_HTML = `
<html>
  <body>
    <h1>Attention Required | Cloudflare</h1>
    <p>Mayon Volcano Alert Level 2 remains in effect.</p>
    <p>Please complete the security check to continue.</p>
  </body>
</html>
`;

function buildOpenMeteoResponse(): unknown[] {
  const lats = [9.09, 9.1325, 9.175, 9.2175, 9.26];
  const lngs = [124.62, 124.665, 124.71, 124.755, 124.8];
  const results: unknown[] = [];
  for (let i = 0; i < lats.length; i += 1) {
    for (let j = 0; j < lngs.length; j += 1) {
      const idx = i * lngs.length + j;
      results.push({
        latitude: lats[i],
        longitude: lngs[j],
        current: {
          temperature_2m: 26 + (idx % 5), // mean 28
          precipitation: idx === 12 ? 6.0 : 0.0, // max 6.0, moderate rain at summit
          wind_speed_10m: idx === 0 ? 32 : 12,
          wind_direction_10m: 90,
          pressure_msl: 1010,
        },
      });
    }
  }
  return results;
}

const FIRMS_CSV = [
  'latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,instrument,confidence,version,bright_ti5,frp,daynight',
  '9.205,124.675,332.4,0.4,0.4,2026-12-22,0530,N,VIIRS,h,2.0NRT,295.1,14.8,D',
  '9.150,124.760,318.2,0.4,0.4,2026-12-22,0530,N,VIIRS,n,2.0NRT,290.5,6.2,D',
  '8.500,124.700,340.0,0.4,0.4,2026-12-22,0530,N,VIIRS,h,2.0NRT,298.0,22.0,D', // outside Camiguin bbox
].join('\n');

describe('osint-proxy worker', () => {
  it('merges PHIVOLCS and USGS quakes within 300km, deduplicates, sorts newest-first, and caches as live', async () => {
    const kv = new MemoryKV();
    const env = makeEnv({ TELEMETRY_CACHE: kv });
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes('phivolcs.dost.gov.ph')) {
        return new Response(PHIVOLCS_QUAKES_HTML, { status: 200 });
      }
      if (url.includes('earthquake.usgs.gov')) {
        return new Response(JSON.stringify(USGS_QUAKES_JSON), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('Unexpected URL', { status: 500 });
    });

    const res = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/quakes'),
      env,
      fetcher,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Cache-Control')).toContain('max-age=');

    const body = (await res.json()) as TelemetryEnvelope<QuakeItem[]>;
    expect(body.feed).toBe('quakes');
    expect(body.status).toBe('live');
    expect(body.warning).toBeNull();
    expect(body.data.every((q) => q.distanceKm <= 300)).toBe(true);
    // 2 in-radius PHIVOLCS rows + 1 unique USGS row (duplicate dropped, Luzon dropped)
    expect(body.data).toHaveLength(3);
    // Sorted newest-first: USGS 08:15 UTC, PHIVOLCS 07:00 UTC, PHIVOLCS 06:00 UTC
    expect(body.data[0].id).toContain('us_unique_near');
    expect(body.data[1].source).toBe('DOST-PHIVOLCS');
    expect(body.data[1].magnitude).toBe(3.4);
    expect(body.data[2].source).toBe('DOST-PHIVOLCS');
    expect(kv.store.has('feed:quakes')).toBe(true);

    // Second request within TTL is served from cache without hitting upstream again
    const callsAfterFirst = fetcher.mock.calls.length;
    const cachedRes = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/quakes'),
      env,
      fetcher,
    );
    expect(cachedRes.status).toBe(200);
    expect(fetcher.mock.calls.length).toBe(callsAfterFirst);
  });

  it('falls back to USGS with status=fallback when PHIVOLCS returns HTTP 503', async () => {
    const env = makeEnv();
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes('phivolcs.dost.gov.ph')) {
        return new Response('Service Unavailable', { status: 503 });
      }
      if (url.includes('earthquake.usgs.gov')) {
        return new Response(JSON.stringify(USGS_QUAKES_JSON), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('Unexpected URL', { status: 500 });
    });

    const res = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/quakes'),
      env,
      fetcher,
    );
    const body = (await res.json()) as TelemetryEnvelope<QuakeItem[]>;
    expect(body.status).toBe('fallback');
    expect(body.source).toContain('USGS');
    expect(body.warning).toBeTruthy();
    expect(body.data).toHaveLength(2);
    expect(body.data.every((q) => q.distanceKm <= 300)).toBe(true);
  });

  it('falls back to USGS with status=fallback when PHIVOLCS returns unparseable HTML', async () => {
    const env = makeEnv();
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes('phivolcs.dost.gov.ph')) {
        return new Response('<html><body>WAF challenge</body></html>', { status: 200 });
      }
      if (url.includes('earthquake.usgs.gov')) {
        return new Response(JSON.stringify(USGS_QUAKES_JSON), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('Unexpected URL', { status: 500 });
    });

    const res = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/quakes'),
      env,
      fetcher,
    );
    const body = (await res.json()) as TelemetryEnvelope<QuakeItem[]>;
    expect(body.status).toBe('fallback');
    expect(body.source).toContain('USGS');
    expect(body.warning).toBeTruthy();
  });

  it('serves stale KV cache when both PHIVOLCS and USGS fail past soft TTL', async () => {
    const tenMinutesAgo = Date.now() - 600_000;
    const kv = makeSeededQuakesKv(tenMinutesAgo, 180);
    const env = makeEnv({ TELEMETRY_CACHE: kv });
    const fetcher = vi.fn<typeof fetch>(async () => {
      return new Response('Upstream down', { status: 503 });
    });

    const res = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/quakes'),
      env,
      fetcher,
    );
    const body = (await res.json()) as TelemetryEnvelope<QuakeItem[]>;
    expect(body.status).toBe('stale');
    expect(body.warning).toBeTruthy();
    expect(body.data).toHaveLength(1);
    expect(body.data[0].id).toBe('cached-q1');
    expect(body.fetchedAt).toBe(new Date(tenMinutesAgo).toISOString());
  });

  it('returns status=unavailable and never alertLevel=0 when volcano scrape fails with empty cache', async () => {
    const cases = [
      () => new Response('Service Unavailable', { status: 503 }),
      () => new Response(PHIVOLCS_VOLCANO_CHANGED_HTML, { status: 200 }),
    ];

    for (const respond of cases) {
      const env = makeEnv();
      const fetcher = vi.fn<typeof fetch>(async () => respond());
      const res = await handleRequest(
        new Request('https://proxy.lantaw.local/api/v1/volcano'),
        env,
        fetcher,
      );
      const body = (await res.json()) as TelemetryEnvelope<VolcanoStatus>;
      expect(body.feed).toBe('volcano');
      expect(body.status).toBe('unavailable');
      expect(body.data.volcano).toBe('Mt. Hibok-Hibok');
      expect(body.data.alertLevel).toBeNull();
      expect(body.data.label).toContain('Status unavailable');
      expect(body.sourceUrl).toContain('phivolcs.dost.gov.ph');
    }
  });

  it('parses explicit Mt. Hibok-Hibok Alert Level 0 and Alert Level 1 as live', async () => {
    const env0 = makeEnv();
    const res0 = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/volcano'),
      env0,
      vi.fn<typeof fetch>(async () => new Response(PHIVOLCS_VOLCANO_ALERT_0_HTML, { status: 200 })),
    );
    const body0 = (await res0.json()) as TelemetryEnvelope<VolcanoStatus>;
    expect(body0.status).toBe('live');
    expect(body0.data.alertLevel).toBe(0);
    expect(body0.sourceUrl).toBe('https://www.phivolcs.dost.gov.ph/');

    const env1 = makeEnv();
    const res1 = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/volcano'),
      env1,
      vi.fn<typeof fetch>(async () => new Response(PHIVOLCS_VOLCANO_ALERT_1_HTML, { status: 200 })),
    );
    const body1 = (await res1.json()) as TelemetryEnvelope<VolcanoStatus>;
    expect(body1.status).toBe('live');
    expect(body1.data.alertLevel).toBe(1);
    expect(body1.data.label).toContain('Alert Level 1');
  });

  it('queries Open-Meteo 5x5 grid over Camiguin, computes islandSummary, and caches in KV', async () => {
    const kv = new MemoryKV();
    const env = makeEnv({ TELEMETRY_CACHE: kv });
    let capturedUrl = '';
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      capturedUrl = String(input);
      return new Response(JSON.stringify(buildOpenMeteoResponse()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const res = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/weather'),
      env,
      fetcher,
    );
    expect(res.status).toBe(200);
    expect(capturedUrl).toContain('open-meteo.com');
    const urlObj = new URL(capturedUrl);
    const lats = urlObj.searchParams.get('latitude')?.split(',').map(Number) ?? [];
    const lngs = urlObj.searchParams.get('longitude')?.split(',').map(Number) ?? [];
    expect(lats).toHaveLength(25);
    expect(lngs).toHaveLength(25);
    expect(Math.min(...lats)).toBeCloseTo(9.09, 2);
    expect(Math.max(...lats)).toBeCloseTo(9.26, 2);
    expect(Math.min(...lngs)).toBeCloseTo(124.62, 2);
    expect(Math.max(...lngs)).toBeCloseTo(124.8, 2);

    const body = (await res.json()) as TelemetryEnvelope<WeatherGridData>;
    expect(urlObj.searchParams.get('hourly')).toBe(
      'precipitation,precipitation_probability',
    );
    expect(urlObj.searchParams.get('past_hours')).toBe('24');
    expect(urlObj.searchParams.get('forecast_hours')).toBe('24');
    expect(body.feed).toBe('weather');
    expect(body.status).toBe('live');
    expect(body.data.points).toHaveLength(25);
    expect(body.data.islandSummary.temperatureC).toBeCloseTo(28, 1);
    expect(body.data.islandSummary.pressureHpa).toBeCloseTo(1010, 1);
    expect(body.data.islandSummary.rainMmH).toBeCloseTo(6, 1);
    expect(body.data.islandSummary.windSpeedKmh).toBeGreaterThanOrEqual(12);
    expect(body.data.islandSummary.condition.length).toBeGreaterThan(0);
    expect(body.data.rainMonitor).toBeDefined();
    expect(body.data.rainMonitor?.advisoryLevel).toBe('light');
    expect(body.data.rainMonitor?.municipalities).toHaveLength(7);
    expect(kv.store.has('feed:weather')).toBe(true);
  });

  it('returns status=unavailable mentioning NASA_FIRMS_KEY when unset, and parses bbox CSV when set', async () => {
    const envNoKey = makeEnv({ NASA_FIRMS_KEY: undefined });
    const unusedFetcher = vi.fn<typeof fetch>();
    const resNoKey = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/thermal'),
      envNoKey,
      unusedFetcher,
    );
    const bodyNoKey = (await resNoKey.json()) as TelemetryEnvelope<ThermalHotspot[]>;
    expect(bodyNoKey.feed).toBe('thermal');
    expect(bodyNoKey.status).toBe('unavailable');
    expect(bodyNoKey.warning).toContain('NASA_FIRMS_KEY');
    expect(bodyNoKey.data).toEqual([]);
    expect(unusedFetcher).not.toHaveBeenCalled();

    const envWithKey = makeEnv({ NASA_FIRMS_KEY: 'test-firms-key' });
    const firmsFetcher = vi.fn<typeof fetch>(async (input) => {
      expect(String(input)).toContain('firms.modaps.eosdis.nasa.gov');
      expect(String(input)).toContain('test-firms-key');
      return new Response(FIRMS_CSV, {
        status: 200,
        headers: { 'Content-Type': 'text/csv' },
      });
    });
    const resWithKey = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/thermal'),
      envWithKey,
      firmsFetcher,
    );
    const bodyWithKey = (await resWithKey.json()) as TelemetryEnvelope<ThermalHotspot[]>;
    expect(bodyWithKey.status).toBe('live');
    expect(bodyWithKey.data).toHaveLength(2);
    expect(bodyWithKey.data[0].lat).toBeCloseTo(9.205, 3);
    expect(bodyWithKey.data[0].frp).toBeCloseTo(14.8, 1);
    expect(bodyWithKey.data[0].satellite).toBe('N');
  });

  it('serves health summary, 404 on unknown paths, and 204 CORS preflight on OPTIONS', async () => {
    const nowMs = Date.now();
    const kv = makeSeededQuakesKv(nowMs, 180);
    const env = makeEnv({ TELEMETRY_CACHE: kv });

    const healthRes = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/health'),
      env,
    );
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as {
      ok: boolean;
      service: string;
      checkedAt: string;
      feeds: Record<string, { status: string; fetchedAt: string | null }>;
    };
    expect(health.ok).toBe(true);
    expect(health.service).toBe('lantaw-osint-proxy');
    expect(typeof health.checkedAt).toBe('string');
    expect(health.feeds.quakes.status).toBe('live');
    expect(health.feeds.quakes.fetchedAt).toBe(new Date(nowMs).toISOString());
    expect(health.feeds.weather.fetchedAt).toBeNull();
    expect(health.feeds.thermal.fetchedAt).toBeNull();
    expect(health.feeds.volcano.fetchedAt).toBeNull();

    const notFoundRes = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/does-not-exist'),
      env,
    );
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.headers.get('Access-Control-Allow-Origin')).toBe('*');

    const optionsRes = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/quakes', { method: 'OPTIONS' }),
      env,
    );
    expect(optionsRes.status).toBe(204);
    expect(optionsRes.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('works cleanly when TELEMETRY_CACHE is omitted (in-memory fallback)', async () => {
    const env: WorkerEnv = { CORS_ORIGIN: 'http://localhost:5173' };
    const fetcher = vi.fn<typeof fetch>(async () => {
      return new Response(PHIVOLCS_VOLCANO_ALERT_0_HTML, { status: 200 });
    });

    const res = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/volcano'),
      env,
      fetcher,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
    const body = (await res.json()) as TelemetryEnvelope<VolcanoStatus>;
    expect(body.status).toBe('live');
    expect(body.data.alertLevel).toBe(0);
  });

  it('rejects multi-volcano table rows and uses target level on alert transition wording', async () => {
    const multiVolcanoRowHtml = `
      <html>
        <body>
          <table>
            <tr><td>Mayon — Alert Level 2 | Hibok-Hibok — Under monitoring</td></tr>
          </table>
        </body>
      </html>
    `;
    const resBleed = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/volcano'),
      makeEnv(),
      vi.fn<typeof fetch>(async () => new Response(multiVolcanoRowHtml, { status: 200 })),
    );
    const bodyBleed = (await resBleed.json()) as TelemetryEnvelope<VolcanoStatus>;
    expect(bodyBleed.status).toBe('unavailable');
    expect(bodyBleed.data.alertLevel).toBeNull();
    expect(bodyBleed.data.label).toContain('Status unavailable');

    const transitionHtml = `
      <html>
        <body>
          <table>
            <tr>
              <td>Mt. Hibok-Hibok</td>
              <td>Alert status raised from Alert Level 0 to Alert Level 1 — 2026-12-22</td>
            </tr>
          </table>
        </body>
      </html>
    `;
    const resTransition = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/volcano'),
      makeEnv(),
      vi.fn<typeof fetch>(async () => new Response(transitionHtml, { status: 200 })),
    );
    const bodyTransition = (await resTransition.json()) as TelemetryEnvelope<VolcanoStatus>;
    expect(bodyTransition.status).toBe('live');
    expect(bodyTransition.data.alertLevel).toBe(1);
    expect(bodyTransition.data.label).toContain('Alert Level 1');
  });

  it('skips redundant KV writes for keyless thermal and repeated volcano outages', async () => {
    const thermalKv = new MemoryKV();
    const thermalEnv = makeEnv({ TELEMETRY_CACHE: thermalKv, NASA_FIRMS_KEY: undefined });
    const unusedFetcher = vi.fn<typeof fetch>();

    for (let i = 0; i < 3; i += 1) {
      const res = await handleRequest(
        new Request('https://proxy.lantaw.local/api/v1/thermal'),
        thermalEnv,
        unusedFetcher,
      );
      const body = (await res.json()) as TelemetryEnvelope<ThermalHotspot[]>;
      expect(body.status).toBe('unavailable');
      expect(body.warning).toContain('NASA_FIRMS_KEY');
    }
    expect(thermalKv.putCount).toBe(0);
    expect(unusedFetcher).not.toHaveBeenCalled();

    // If a prior usable thermal entry existed, keyless mode clears it once then stops writing
    const staleThermalKv = new MemoryKV();
    staleThermalKv.store.set(
      'feed:thermal',
      JSON.stringify({
        envelope: {
          feed: 'thermal',
          status: 'live',
          fetchedAt: new Date().toISOString(),
          source: 'NASA FIRMS (VIIRS)',
          sourceUrl: 'https://firms.modaps.eosdis.nasa.gov/',
          warning: null,
          data: [],
        },
        storedAtMs: Date.now(),
        ttlSeconds: 1800,
      }),
    );
    const staleThermalEnv = makeEnv({
      TELEMETRY_CACHE: staleThermalKv,
      NASA_FIRMS_KEY: undefined,
    });
    for (let i = 0; i < 3; i += 1) {
      const res = await handleRequest(
        new Request('https://proxy.lantaw.local/api/v1/thermal'),
        staleThermalEnv,
        unusedFetcher,
      );
      const body = (await res.json()) as TelemetryEnvelope<ThermalHotspot[]>;
      expect(body.status).toBe('unavailable');
    }
    expect(staleThermalKv.putCount).toBe(1);

    // Repeated volcano outages with empty cache write unavailable at most once
    const volcanoKv = new MemoryKV();
    const volcanoEnv = makeEnv({ TELEMETRY_CACHE: volcanoKv });
    const downFetcher = vi.fn<typeof fetch>(async () => new Response('Down', { status: 503 }));
    for (let i = 0; i < 3; i += 1) {
      const res = await handleRequest(
        new Request('https://proxy.lantaw.local/api/v1/volcano'),
        volcanoEnv,
        downFetcher,
      );
      const body = (await res.json()) as TelemetryEnvelope<VolcanoStatus>;
      expect(body.status).toBe('unavailable');
      expect(body.data.alertLevel).toBeNull();
    }
    expect(volcanoKv.putCount).toBe(1);
    // 3 requests * (WOVODAT primary + PHIVOLCS alert-level fallback)
    expect(downFetcher).toHaveBeenCalledTimes(6);
  });

  it('never leaks NASA_FIRMS_KEY when upstream fetch throws an error containing the secret URL', async () => {
    const rawKey = 'super-secret/firms+key=999';
    const encodedKey = encodeURIComponent(rawKey);
    const env = makeEnv({ NASA_FIRMS_KEY: rawKey });
    const failingFetcher = vi.fn<typeof fetch>(async () => {
      throw new Error(
        `Network failure fetching https://firms.modaps.eosdis.nasa.gov/api/area/csv/${encodedKey}/VIIRS_SNPP_NRT/124.55,9.02,124.9,9.35/1 (raw=${rawKey})`,
      );
    });

    const res = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/thermal'),
      env,
      failingFetcher,
    );
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain(rawKey);
    expect(text).not.toContain(encodedKey);

    const body = JSON.parse(text) as TelemetryEnvelope<ThermalHotspot[]>;
    expect(body.status).toBe('unavailable');
    expect(body.warning).toContain('Upstream network request failed');
    expect(body.data).toEqual([]);
  });

  it('reports stale status on /api/v1/health when cached non-unavailable entries exceed TTL', async () => {
    const tenMinutesAgo = Date.now() - 600_000;
    const kv = makeSeededQuakesKv(tenMinutesAgo, 180);
    kv.store.set(
      'feed:volcano',
      JSON.stringify({
        envelope: {
          feed: 'volcano',
          status: 'unavailable',
          fetchedAt: new Date(tenMinutesAgo).toISOString(),
          source: 'DOST-PHIVOLCS',
          sourceUrl: 'https://www.phivolcs.dost.gov.ph/',
          warning: 'Down',
          data: {
            volcano: 'Mt. Hibok-Hibok',
            alertLevel: null,
            label: 'Status unavailable',
            summary: 'Down',
            updatedAt: null,
          },
        },
        storedAtMs: tenMinutesAgo,
        ttlSeconds: 0,
      }),
    );
    const env = makeEnv({ TELEMETRY_CACHE: kv });

    const res = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/health'),
      env,
    );
    expect(res.status).toBe(200);
    const health = (await res.json()) as {
      feeds: Record<string, { status: string; fetchedAt: string | null }>;
    };
    expect(health.feeds.quakes.status).toBe('stale');
    expect(health.feeds.quakes.fetchedAt).toBe(new Date(tenMinutesAgo).toISOString());
    expect(health.feeds.volcano.status).toBe('unavailable');
  });

  it('parses multi-port Open-Meteo Marine data, classifies sea states, and caches /api/v1/marine for 900s', async () => {
    const kv = new MemoryKV();
    const env = makeEnv({ TELEMETRY_CACHE: kv });
    let capturedUrl = '';
    const marinePayload = [
      {
        latitude: 9.138,
        longitude: 124.795,
        current: {
          wave_height: 0.6,
          swell_wave_height: 0.4,
          wave_direction: 110,
          wave_period: 5.2,
        },
      },
      {
        latitude: 9.254,
        longitude: 124.745,
        current: {
          wave_height: 1.49,
          swell_wave_height: 0.9,
          wave_direction: 35,
          wave_period: 6.8,
        },
      },
      {
        latitude: 9.104,
        longitude: 124.788,
        current: {
          wave_height: 2.5,
          swell_wave_height: 1.8,
          wave_direction: 135,
          wave_period: 8.4,
        },
      },
    ];
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      capturedUrl = String(input);
      return new Response(JSON.stringify(marinePayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const res = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/marine'),
      env,
      fetcher,
    );
    expect(res.status).toBe(200);
    expect(capturedUrl).toContain('marine-api.open-meteo.com/v1/marine');
    const parsedUrl = new URL(capturedUrl);
    const lats = parsedUrl.searchParams.get('latitude')?.split(',').map(Number) ?? [];
    const lngs = parsedUrl.searchParams.get('longitude')?.split(',').map(Number) ?? [];
    expect(lats).toEqual([9.138, 9.254, 9.104]);
    expect(lngs).toEqual([124.795, 124.745, 124.788]);

    const body = (await res.json()) as TelemetryEnvelope<MarineSeaStateData>;
    expect(body.feed).toBe('marine');
    expect(body.status).toBe('live');
    expect(body.source).toContain('Open-Meteo Marine');
    expect(body.data.ports).toHaveLength(3);
    expect(body.data.ports[0]).toMatchObject({
      id: 'benoni',
      waveHeightM: 0.6,
      swellWaveHeightM: 0.4,
      waveDirectionDeg: 110,
      wavePeriodS: 5.2,
      seaState: 'calm',
    });
    expect(body.data.ports[1]).toMatchObject({
      id: 'balbagon',
      seaState: 'moderate',
    });
    expect(body.data.ports[2]).toMatchObject({
      id: 'guinsiliban',
      seaState: 'very_rough',
    });
    expect(body.data.maxWaveHeightM).toBeCloseTo(2.5, 1);
    expect(body.data.worstSeaState).toBe('very_rough');
    expect(body.data.guidanceNote.toLowerCase()).toContain('pcg');
    expect(kv.store.has('feed:marine')).toBe(true);
    const stored = JSON.parse(kv.store.get('feed:marine')!) as { ttlSeconds: number };
    expect(stored.ttlSeconds).toBe(900);

    // Health endpoint reports marine
    const healthRes = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/health'),
      env,
    );
    const health = (await healthRes.json()) as {
      feeds: Record<string, { status: string; fetchedAt: string | null }>;
    };
    expect(health.feeds.marine.status).toBe('live');
    expect(health.feeds.marine.fetchedAt).toBe(body.fetchedAt);
  });

  it('classifies rough threshold [1.5, 2.5) and serves stale marine cache on upstream outage', async () => {
    const kv = new MemoryKV();
    const env = makeEnv({ TELEMETRY_CACHE: kv });
    const roughPayload = [
      {
        latitude: 9.138,
        longitude: 124.795,
        current: { wave_height: 0.8, swell_wave_height: 0.5, wave_direction: 90, wave_period: 5 },
      },
      {
        latitude: 9.254,
        longitude: 124.745,
        current: { wave_height: 1.5, swell_wave_height: 1.0, wave_direction: 45, wave_period: 7 },
      },
      {
        latitude: 9.104,
        longitude: 124.788,
        current: { wave_height: 2.49, swell_wave_height: 1.6, wave_direction: 120, wave_period: 8 },
      },
    ];
    const okFetcher = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify(roughPayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const liveRes = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/marine'),
      env,
      okFetcher,
    );
    const liveBody = (await liveRes.json()) as TelemetryEnvelope<MarineSeaStateData>;
    expect(liveBody.data.ports[0].seaState).toBe('moderate');
    expect(liveBody.data.ports[1].seaState).toBe('rough');
    expect(liveBody.data.ports[2].seaState).toBe('rough');
    expect(liveBody.data.worstSeaState).toBe('rough');

    // Backdate KV entry past 900s TTL and simulate outage
    const stored = JSON.parse(kv.store.get('feed:marine')!) as {
      envelope: TelemetryEnvelope<MarineSeaStateData>;
      storedAtMs: number;
      ttlSeconds: number;
    };
    const oldMs = Date.now() - 1_200_000;
    kv.store.set('feed:marine', JSON.stringify({ ...stored, storedAtMs: oldMs }));

    const downFetcher = vi.fn<typeof fetch>(async () => new Response('Down', { status: 503 }));
    const staleRes = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/marine'),
      env,
      downFetcher,
    );
    const staleBody = (await staleRes.json()) as TelemetryEnvelope<MarineSeaStateData>;
    expect(staleBody.status).toBe('stale');
    expect(staleBody.warning).toBeTruthy();
    expect(staleBody.data.ports).toHaveLength(3);
  });

  it('serves fresh backup:phivolcs:volcano as fallback when direct scrape fails, and unavailable when missing or expired', async () => {
    const downFetcher = vi.fn<typeof fetch>(async () => new Response('Down', { status: 503 }));
    const freshMs = Date.now() - 30 * 60 * 1000;
    const backupEnvelope: TelemetryEnvelope<VolcanoStatus> = {
      feed: 'volcano',
      status: 'live',
      fetchedAt: new Date(freshMs).toISOString(),
      source: 'DOST-PHIVOLCS',
      sourceUrl: 'https://www.phivolcs.dost.gov.ph/',
      warning: null,
      data: {
        volcano: 'Mt. Hibok-Hibok',
        alertLevel: 1,
        label: 'Alert Level 1 — Low-level unrest',
        summary: 'Mt. Hibok-Hibok Alert Level 1',
        updatedAt: '2026-12-23',
      },
    };

    // Missing primary + fresh backup -> status=fallback without overwriting feed:volcano
    const freshKv = new MemoryKV();
    freshKv.store.set(
      'backup:phivolcs:volcano',
      JSON.stringify({ envelope: backupEnvelope, storedAtMs: freshMs, ttlSeconds: 1800 }),
    );
    const freshRes = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/volcano'),
      makeEnv({ TELEMETRY_CACHE: freshKv }),
      downFetcher,
    );
    const freshBody = (await freshRes.json()) as TelemetryEnvelope<VolcanoStatus>;
    expect(freshBody.status).toBe('fallback');
    expect(freshBody.data.alertLevel).toBe(1);
    expect(freshBody.fetchedAt).toBe(new Date(freshMs).toISOString());
    expect(freshBody.warning).toContain('Served from scheduled PHIVOLCS backup snapshot');
    expect(freshKv.putCount).toBe(0);

    // Stale primary + fresh backup -> serves fresh backup snapshot
    const stalePrimaryKv = new MemoryKV();
    stalePrimaryKv.store.set(
      'feed:volcano',
      JSON.stringify({
        envelope: {
          ...backupEnvelope,
          data: { ...backupEnvelope.data, alertLevel: 0, label: 'Alert Level 0 — No alert' },
        },
        storedAtMs: Date.now() - 3 * 60 * 60 * 1000,
        ttlSeconds: 1800,
      }),
    );
    stalePrimaryKv.store.set(
      'backup:phivolcs:volcano',
      JSON.stringify({ envelope: backupEnvelope, storedAtMs: freshMs, ttlSeconds: 1800 }),
    );
    const stalePrimaryRes = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/volcano'),
      makeEnv({ TELEMETRY_CACHE: stalePrimaryKv }),
      downFetcher,
    );
    const stalePrimaryBody = (await stalePrimaryRes.json()) as TelemetryEnvelope<VolcanoStatus>;
    expect(stalePrimaryBody.status).toBe('fallback');
    expect(stalePrimaryBody.data.alertLevel).toBe(1);

    // Expired backup (> 2 hours) -> unavailable, alertLevel null
    const expiredMs = Date.now() - (2 * 60 * 60 * 1000 + 60_000);
    const expiredKv = new MemoryKV();
    expiredKv.store.set(
      'backup:phivolcs:volcano',
      JSON.stringify({ envelope: backupEnvelope, storedAtMs: expiredMs, ttlSeconds: 1800 }),
    );
    const expiredRes = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/volcano'),
      makeEnv({ TELEMETRY_CACHE: expiredKv }),
      downFetcher,
    );
    const expiredBody = (await expiredRes.json()) as TelemetryEnvelope<VolcanoStatus>;
    expect(expiredBody.status).toBe('unavailable');
    expect(expiredBody.data.alertLevel).toBeNull();

    // Missing or invalid (null alertLevel / out-of-range) backup -> unavailable, never fakes Alert Level 0
    const invalidKv = new MemoryKV();
    invalidKv.store.set(
      'backup:phivolcs:volcano',
      JSON.stringify({
        envelope: {
          ...backupEnvelope,
          data: { ...backupEnvelope.data, alertLevel: 6 },
        },
        storedAtMs: freshMs,
        ttlSeconds: 1800,
      }),
    );
    const invalidRes = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/volcano'),
      makeEnv({ TELEMETRY_CACHE: invalidKv }),
      downFetcher,
    );
    const invalidBody = (await invalidRes.json()) as TelemetryEnvelope<VolcanoStatus>;
    expect(invalidBody.status).toBe('unavailable');
    expect(invalidBody.data.alertLevel).toBeNull();

    const emptyRes = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/volcano'),
      makeEnv(),
      downFetcher,
    );
    const emptyBody = (await emptyRes.json()) as TelemetryEnvelope<VolcanoStatus>;
    expect(emptyBody.status).toBe('unavailable');
    expect(emptyBody.data.alertLevel).toBeNull();
  });

  it('parses WOVODAT scroll-text for explicit Hibok-Hibok alerts, inferred level 0, and rejects broken markup', async () => {
    const wovodatHibokHtml = `
      <html>
        <body>
          <div id="scroll-text">
            <span class="ticker scroll-item">Taal - 1</span>
            <span class="scroll-item">Hibok-hibok - 2</span>
            <span class="scroll-item">Mayon - 2</span>
          </div>
        </body>
      </html>
    `;
    let requestedUrl = '';
    const resElevated = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/volcano'),
      makeEnv(),
      vi.fn<typeof fetch>(async (input) => {
        requestedUrl = String(input);
        return new Response(wovodatHibokHtml, { status: 200 });
      }),
    );
    expect(requestedUrl).toBe(
      'https://wovodat.phivolcs.dost.gov.ph/bulletin/list-of-bulletin',
    );
    const bodyElevated = (await resElevated.json()) as TelemetryEnvelope<VolcanoStatus>;
    expect(bodyElevated.status).toBe('live');
    expect(bodyElevated.data.alertLevel).toBe(2);
    expect(bodyElevated.data.label).toContain('Alert Level 2 (');
    expect(bodyElevated.data.summary).toContain('WOVODAT');

    const wovodatActiveWithoutHibokHtml = `
      <html>
        <body>
          <div id="scroll-text">
            <span class="scroll-item">Taal - 1</span>
            <span class="scroll-item">Kanlaon - 3</span>
            <span class="scroll-item">Mayon - 2</span>
            <span class="scroll-item">Bulusan - 1</span>
            <span class="scroll-item">Pinatubo - 0</span>
          </div>
        </body>
      </html>
    `;
    const resLevel0 = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/volcano'),
      makeEnv(),
      vi.fn<typeof fetch>(
        async () => new Response(wovodatActiveWithoutHibokHtml, { status: 200 }),
      ),
    );
    const bodyLevel0 = (await resLevel0.json()) as TelemetryEnvelope<VolcanoStatus>;
    expect(bodyLevel0.status).toBe('live');
    expect(bodyLevel0.data.alertLevel).toBe(0);
    expect(bodyLevel0.data.label).toBe('Alert Level 0 (No elevated bulletin)');
    expect(bodyLevel0.data.summary).toContain('WOVODAT');
    expect(bodyLevel0.data.summary).toContain('Taal - 1');
    expect(bodyLevel0.data.summary).toContain('Kanlaon - 3');
    expect(bodyLevel0.data.summary).toContain('Pinatubo - 0');
    expect(bodyLevel0.data.updatedAt).toBe(bodyLevel0.fetchedAt);

    // Empty, < 2 items, or non-volcano scroll-text must remain strictly unavailable
    const brokenCases = [
      '<html><body><div id="scroll-text"></div></body></html>',
      '<html><body><div id="scroll-text"><span class="scroll-item">Taal - 1</span></div></body></html>',
      '<html><body><div id="scroll-text"><span class="scroll-item">Error - 0</span><span class="scroll-item">Retry - 1</span></div></body></html>',
      '<html><body><p>Unexpected markup</p></body></html>',
    ];
    for (const html of brokenCases) {
      const resBroken = await handleRequest(
        new Request('https://proxy.lantaw.local/api/v1/volcano'),
        makeEnv(),
        vi.fn<typeof fetch>(async () => new Response(html, { status: 200 })),
      );
      const bodyBroken = (await resBroken.json()) as TelemetryEnvelope<VolcanoStatus>;
      expect(bodyBroken.status).toBe('unavailable');
      expect(bodyBroken.data.alertLevel).toBeNull();
    }

    // Falls back from WOVODAT to PHIVOLCS volcano-alert-level page when primary fails
    const seenUrls: string[] = [];
    const resFallback = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/volcano'),
      makeEnv(),
      vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        seenUrls.push(url);
        if (url.includes('wovodat.phivolcs.dost.gov.ph')) {
          return new Response('WOVODAT down', { status: 503 });
        }
        return new Response(PHIVOLCS_VOLCANO_ALERT_1_HTML, { status: 200 });
      }),
    );
    const bodyFallback = (await resFallback.json()) as TelemetryEnvelope<VolcanoStatus>;
    expect(seenUrls).toEqual([
      'https://wovodat.phivolcs.dost.gov.ph/bulletin/list-of-bulletin',
      'https://www.phivolcs.dost.gov.ph/index.php/volcano-hazard/volcano-alert-level',
    ]);
    expect(bodyFallback.status).toBe('live');
    expect(bodyFallback.data.alertLevel).toBe(1);
  });

  it('merges fresh backup:phivolcs:quakes with live USGS quakes without dropping USGS-only events', async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes('phivolcs.dost.gov.ph')) {
        return new Response('Service Unavailable', { status: 503 });
      }
      if (url.includes('earthquake.usgs.gov')) {
        return new Response(JSON.stringify(USGS_QUAKES_JSON), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('Unexpected URL', { status: 500 });
    });

    const freshMs = Date.now() - 25 * 60 * 1000;
    const backupEnvelope: TelemetryEnvelope<QuakeItem[]> = {
      feed: 'quakes',
      status: 'live',
      fetchedAt: new Date(freshMs).toISOString(),
      source: 'DOST-PHIVOLCS',
      sourceUrl: 'https://earthquake.phivolcs.dost.gov.ph/',
      warning: null,
      data: [
        {
          id: 'phivolcs-dup',
          // 1 min and ~3 km from us_dup_with_phivolcs (should deduplicate, keeping PHIVOLCS)
          time: '2026-12-22T07:00:00.000Z',
          magnitude: 3.4,
          depthKm: 10,
          lat: 9.21,
          lng: 124.73,
          place: '005 km N of Mambajao (Camiguin)',
          distanceKm: 4.6,
          source: 'DOST-PHIVOLCS',
        },
        {
          id: 'phivolcs-local-only',
          time: '2026-12-22T06:00:00.000Z',
          magnitude: 2.6,
          depthKm: 8,
          lat: 8.95,
          lng: 125.1,
          place: '012 km W of Gingoog City (Misamis Oriental)',
          distanceKm: 48.5,
          source: 'DOST-PHIVOLCS',
        },
      ],
    };

    const kv = new MemoryKV();
    kv.store.set(
      'backup:phivolcs:quakes',
      JSON.stringify({ envelope: backupEnvelope, storedAtMs: freshMs, ttlSeconds: 900 }),
    );
    const res = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/quakes'),
      makeEnv({ TELEMETRY_CACHE: kv }),
      fetcher,
    );
    const body = (await res.json()) as TelemetryEnvelope<QuakeItem[]>;
    expect(body.status).toBe('fallback');
    expect(body.source).toContain('USGS');
    expect(body.source).toContain('PHIVOLCS');
    expect(body.warning).toContain('backup snapshot');
    // 2 PHIVOLCS backup quakes + 1 unique USGS quake (duplicate dropped, too-far dropped)
    expect(body.data).toHaveLength(3);
    expect(body.data[0].id).toContain('us_unique_near');
    expect(body.data[1].id).toBe('phivolcs-dup');
    expect(body.data[2].id).toBe('phivolcs-local-only');

    // Expired backup (> 2 hours) -> falls back to live USGS-only events
    const expiredMs = Date.now() - (2 * 60 * 60 * 1000 + 60_000);
    const expiredKv = new MemoryKV();
    expiredKv.store.set(
      'backup:phivolcs:quakes',
      JSON.stringify({ envelope: backupEnvelope, storedAtMs: expiredMs, ttlSeconds: 900 }),
    );
    const expiredRes = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/quakes'),
      makeEnv({ TELEMETRY_CACHE: expiredKv }),
      fetcher,
    );
    const expiredBody = (await expiredRes.json()) as TelemetryEnvelope<QuakeItem[]>;
    expect(expiredBody.status).toBe('fallback');
    expect(expiredBody.data).toHaveLength(2);
    expect(expiredBody.data.every((q) => q.source === 'USGS')).toBe(true);
  });

  it('parses GDACS Western Pacific tropical cyclones, flags PAR proximity, and filters out distant Atlantic storms', async () => {
    const nowIso = new Date().toISOString();
    const gdacsGeoJson = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [129.5, 11.2] },
          properties: {
            eventid: 1001,
            eventname: 'TYPHOON KRISTINE',
            alertlevel: 'Orange',
            todate: nowIso,
            severitydata: { severity: 75, severityunit: 'kt' },
            url: { report: 'https://www.gdacs.org/report.aspx?eventid=1001' },
          },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-65.0, 22.0] },
          properties: {
            eventid: 2002,
            eventname: 'HURRICANE ATLANTIC',
            alertlevel: 'Red',
            todate: nowIso,
            severitydata: { severity: 110, severityunit: 'kt' },
          },
        },
      ],
    };

    const res = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/cyclones'),
      makeEnv(),
      vi.fn<typeof fetch>(async () =>
        new Response(JSON.stringify(gdacsGeoJson), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as TelemetryEnvelope<CycloneItem[]>;
    expect(body.feed).toBe('cyclones');
    expect(body.status).toBe('live');
    expect(body.data).toHaveLength(1);
    expect(body.data[0].name).toBe('TYPHOON KRISTINE');
    expect(body.data[0].inPar).toBe(true);
    expect(body.data[0].maxWindKmh).toBe(Math.round(75 * 1.852));
    expect(body.data[0].category).toBe('Typhoon');

    // Empty GDACS basin -> live status with 0 active systems
    const clearRes = await handleRequest(
      new Request('https://proxy.lantaw.local/api/v1/cyclones'),
      makeEnv(),
      vi.fn<typeof fetch>(async () =>
        new Response(JSON.stringify({ type: 'FeatureCollection', features: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    const clearBody = (await clearRes.json()) as TelemetryEnvelope<CycloneItem[]>;
    expect(clearBody.status).toBe('live');
    expect(clearBody.data).toEqual([]);
  });
});
