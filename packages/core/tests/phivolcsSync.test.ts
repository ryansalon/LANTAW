import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error ESM sync script lives outside @lantaw/core src
import {
  buildKvEntry,
  buildPhivolcsEnvelopes,
  parseHibokHibokVolcanoHtml,
  parsePhivolcsQuakesHtml,
  redactSecrets,
  syncPhivolcsToKv,
} from '../../../scripts/sync-phivolcs-kv.mjs';

const QUAKES_HTML = `
<html>
  <body>
    <table>
      <tr><th>Date - Time</th><th>Lat</th><th>Lon</th><th>Depth</th><th>Mag</th><th>Location</th></tr>
      <tr>
        <td><a href="/2026_Earthquake_Information/December/2026_1223_0100_B1.html">23 December 2026 - 09:00 AM</a></td>
        <td>9.21</td>
        <td>124.73</td>
        <td>010</td>
        <td>3.2</td>
        <td>005 km N of Mambajao (Camiguin)</td>
      </tr>
      <tr>
        <td>23 December 2026 - 08:00 AM</td>
        <td>14.59</td>
        <td>120.98</td>
        <td>012</td>
        <td>4.5</td>
        <td>Manila (outside 300km)</td>
      </tr>
    </table>
  </body>
</html>
`;

const VOLCANO_ALERT_1_HTML = `
<html>
  <body>
    <table>
      <tr><td>Mayon</td><td>Alert Level 2</td><td>2026-12-23</td></tr>
      <tr><td>Mt. Hibok-Hibok</td><td>Raised from Alert Level 0 to Alert Level 1 — 2026-12-23</td></tr>
    </table>
  </body>
</html>
`;

const VOLCANO_MISSING_HTML = `
<html>
  <body>
    <h1>Attention Required | Cloudflare</h1>
    <p>Mayon Volcano Alert Level 2 remains in effect.</p>
  </body>
</html>
`;

const VOLCANO_BLEED_ROW_HTML = `
<html>
  <body>
    <table>
      <tr><td>Mayon — Alert Level 2 | Hibok-Hibok — Monitoring ongoing</td></tr>
    </table>
  </body>
</html>
`;

const WOVODAT_HIBOK_2_HTML = `
<html>
  <body>
    <div id="scroll-text">
      <span class="scroll-item">Taal - 1</span>
      <span class="alert scroll-item">Hibok-hibok - 2</span>
      <span class="scroll-item">Mayon - 2</span>
    </div>
  </body>
</html>
`;

const WOVODAT_ACTIVE_NO_HIBOK_HTML = `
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

describe('sync-phivolcs-kv', () => {
  it('parses PHIVOLCS earthquake rows in UTC+8 and filters to 300 km around Camiguin', () => {
    const parsed = parsePhivolcsQuakesHtml(QUAKES_HTML);
    expect(parsed.parsedRowCount).toBe(2);
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0]).toMatchObject({
      magnitude: 3.2,
      depthKm: 10,
      source: 'DOST-PHIVOLCS',
      time: '2026-12-23T01:00:00.000Z',
    });
    expect(parsed.items[0].url).toBe(
      'https://earthquake.phivolcs.dost.gov.ph/2026_Earthquake_Information/December/2026_1223_0100_B1.html',
    );
  });

  it('never fakes Alert Level 0 when Hibok-Hibok is missing or mixed with other volcanoes', () => {
    expect(parseHibokHibokVolcanoHtml(VOLCANO_MISSING_HTML)).toBeNull();
    expect(parseHibokHibokVolcanoHtml(VOLCANO_BLEED_ROW_HTML)).toBeNull();

    const parsed = parseHibokHibokVolcanoHtml(VOLCANO_ALERT_1_HTML);
    expect(parsed).toMatchObject({
      volcano: 'Mt. Hibok-Hibok',
      alertLevel: 1,
      updatedAt: '2026-12-23',
    });
  });

  it('parses WOVODAT scroll-text for Hibok-Hibok and active volcano lists, rejecting empty or partial lists', () => {
    const fetchedAt = '2026-12-23T02:00:00.000Z';

    const elevated = parseHibokHibokVolcanoHtml(WOVODAT_HIBOK_2_HTML, fetchedAt);
    expect(elevated).toMatchObject({
      volcano: 'Mt. Hibok-Hibok',
      alertLevel: 2,
      updatedAt: fetchedAt,
    });
    expect(elevated.label).toContain('Alert Level 2 (');
    expect(elevated.summary).toContain('WOVODAT');

    const level0 = parseHibokHibokVolcanoHtml(WOVODAT_ACTIVE_NO_HIBOK_HTML, fetchedAt);
    expect(level0).toMatchObject({
      volcano: 'Mt. Hibok-Hibok',
      alertLevel: 0,
      label: 'Alert Level 0 (No elevated bulletin)',
      updatedAt: fetchedAt,
    });
    expect(level0.summary).toContain('WOVODAT');
    expect(level0.summary).toContain('Taal - 1');
    expect(level0.summary).toContain('Pinatubo - 0');

    expect(
      parseHibokHibokVolcanoHtml(
        '<html><body><div id="scroll-text"></div></body></html>',
        fetchedAt,
      ),
    ).toBeNull();
    expect(
      parseHibokHibokVolcanoHtml(
        '<html><body><div id="scroll-text"><span class="scroll-item">Taal - 1</span></div></body></html>',
        fetchedAt,
      ),
    ).toBeNull();
    expect(
      parseHibokHibokVolcanoHtml(
        '<html><body><div id="scroll-text"><span class="scroll-item">Error - 0</span><span class="scroll-item">Retry - 1</span></div></body></html>',
        fetchedAt,
      ),
    ).toBeNull();

    const brokenBuilt = buildPhivolcsEnvelopes({
      quakesHtml: QUAKES_HTML,
      volcanoHtml: '<html><body><div id="scroll-text"></div></body></html>',
      nowMs: Date.parse(fetchedAt),
    });
    expect(brokenBuilt.volcano.entry).toBeNull();
  });

  it('builds Worker-compatible CachedEntry payloads and skips volcano write when unparseable', () => {
    const nowMs = Date.parse('2026-12-23T02:00:00.000Z');
    const built = buildPhivolcsEnvelopes({
      quakesHtml: QUAKES_HTML,
      volcanoHtml: VOLCANO_MISSING_HTML,
      nowMs,
    });
    expect(built.quakes.entry).not.toBeNull();
    expect(built.quakes.entry.storedAtMs).toBe(nowMs);
    expect(built.quakes.entry.ttlSeconds).toBe(900);
    expect(built.quakes.entry.envelope.feed).toBe('quakes');
    expect(built.quakes.entry.envelope.status).toBe('live');
    expect(built.quakes.entry.envelope.data).toHaveLength(1);
    expect(built.volcano.entry).toBeNull();
    expect(built.volcano.skippedReason).toContain('explicit');

    const manual = buildKvEntry('volcano', built.quakes.entry.envelope, 1800, nowMs);
    expect(manual).toEqual({
      envelope: built.quakes.entry.envelope,
      storedAtMs: nowMs,
      ttlSeconds: 1800,
    });
  });

  it('redacts secrets in raw and URL-encoded forms', () => {
    const token = 'cf-secret/token+123=';
    const encoded = encodeURIComponent(token);
    const cleaned = redactSecrets(
      `Failed Authorization: Bearer ${token} for url?k=${encoded}`,
      [token],
    );
    expect(cleaned).not.toContain(token);
    expect(cleaned).not.toContain(encoded);
    expect(cleaned).toContain('[REDACTED]');
  });

  it('supports --dry-run without calling Cloudflare KV or logging secrets', async () => {
    const logs: string[] = [];
    const token = 'super-secret-cf-token-xyz';
    const firmsKey = 'super-secret-firms-key';
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes('earthquake.phivolcs.dost.gov.ph')) {
        return new Response(QUAKES_HTML, { status: 200 });
      }
      if (url.includes('wovodat.phivolcs.dost.gov.ph/bulletin/list-of-bulletin')) {
        return new Response(WOVODAT_ACTIVE_NO_HIBOK_HTML, { status: 200 });
      }
      throw new Error(`Unexpected write to ${url}`);
    });

    const result = await syncPhivolcsToKv({
      env: {
        CF_ACCOUNT_ID: 'acct-123',
        CF_KV_NAMESPACE_ID: 'ns-456',
        CF_API_TOKEN: token,
        NASA_FIRMS_KEY: firmsKey,
      },
      args: ['--dry-run'],
      fetcher,
      logger: {
        log: (msg: string) => logs.push(msg),
        warn: (msg: string) => logs.push(msg),
        error: (msg: string) => logs.push(msg),
      },
      nowMs: Date.parse('2026-12-23T02:00:00.000Z'),
    });

    expect(result.ok).toBe(true);
    expect(result.dryRun).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(result.payloads.quakes.envelope.data).toHaveLength(1);
    expect(result.payloads.volcano.envelope.data.alertLevel).toBe(0);
    expect(result.payloads.volcano.envelope.data.summary).toContain('WOVODAT');
    const combinedLogs = logs.join('\n');
    expect(combinedLogs).not.toContain(token);
    expect(combinedLogs).not.toContain(firmsKey);
  });

  it('skips cleanly with ok=true when Cloudflare KV secrets are missing', async () => {
    const fetcher = vi.fn<typeof fetch>();
    const result = await syncPhivolcsToKv({
      env: {},
      args: [],
      fetcher,
      logger: { log: () => {}, warn: () => {}, error: () => {} },
    });
    expect(result.ok).toBe(true);
    expect(result.skipped).toBe(true);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('pushes validated KV entries and never leaks CF_API_TOKEN when KV PUT fails', async () => {
    const token = 'cf-api-token-must-never-leak';
    const logs: string[] = [];
    const puts: Array<{ url: string; auth: string | null; body: string }> = [];
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.includes('earthquake.phivolcs.dost.gov.ph')) {
        return new Response(QUAKES_HTML, { status: 200 });
      }
      if (url.includes('wovodat.phivolcs.dost.gov.ph/bulletin/list-of-bulletin')) {
        return new Response('WOVODAT unavailable', { status: 503 });
      }
      if (url.includes('volcano-alert-level')) {
        return new Response(VOLCANO_ALERT_1_HTML, { status: 200 });
      }
      if (url.includes('api.cloudflare.com')) {
        puts.push({
          url,
          auth: new Headers(init?.headers).get('Authorization'),
          body: String(init?.body ?? ''),
        });
        if (url.includes('backup%3Aphivolcs%3Avolcano')) {
          throw new Error(`network fail Bearer ${token}`);
        }
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      return new Response('Unexpected', { status: 500 });
    });

    const result = await syncPhivolcsToKv({
      env: {
        CF_ACCOUNT_ID: 'acct-999',
        CF_KV_NAMESPACE_ID: 'ns-888',
        CF_API_TOKEN: token,
      },
      args: [],
      fetcher,
      logger: {
        log: (msg: string) => logs.push(msg),
        warn: (msg: string) => logs.push(msg),
        error: (msg: string) => logs.push(msg),
      },
      nowMs: Date.parse('2026-12-23T02:00:00.000Z'),
    });

    expect(puts).toHaveLength(2);
    expect(puts[0].url).toContain('values/backup%3Aphivolcs%3Aquakes?');
    expect(puts[0].url).not.toContain('feed%3Aquakes');
    expect(puts[0].url).toContain('expiration_ttl=86400');
    expect(puts[0].auth).toBe(`Bearer ${token}`);
    expect(puts[1].url).toContain('values/backup%3Aphivolcs%3Avolcano?');
    expect(puts[1].url).not.toContain('feed%3Avolcano');
    const parsedBody = JSON.parse(puts[0].body);
    expect(parsedBody.envelope.feed).toBe('quakes');
    expect(parsedBody.ttlSeconds).toBe(900);

    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain(token);
    expect(logs.join('\n')).not.toContain(token);
  });
});
