import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_DISCLAIMER,
  evaluateAreaRisk,
  evaluatePointRisk,
  getDisclaimer,
  type AreaRiskReport,
  type BoundaryFeatureCollection,
  type DatasetManifest,
  type HazardFeatureCollection,
  type HistoricalZoneFeatureCollection,
  type PoiFeatureCollection,
  type PointRiskReport,
  type RoadEdgeFeatureCollection,
} from '@lantaw/core';
import { describe, expect, it, vi } from 'vitest';
import type { LoadedCamiguinDatasets } from '../src/lib/dataLoader';
import {
  LANTAW_DATA_CACHE_NAME,
  LANTAW_DATA_FILENAMES,
  LANTAW_STATIC_CACHE_NAME,
  precacheIslandData,
} from '../src/lib/pwa';
import {
  buildPrintableRiskHtml,
  buildRiskCardFilename,
  buildRiskCardSummaryModel,
  renderRiskCardToCanvas,
} from '../src/lib/riskCardExport';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');
const DATA_DIR = path.resolve(PUBLIC_DIR, 'data');

function loadFixtureDatasets(): LoadedCamiguinDatasets {
  const readJson = <T,>(filename: string): T =>
    JSON.parse(fs.readFileSync(path.join(DATA_DIR, filename), 'utf-8')) as T;

  return {
    manifest: readJson<DatasetManifest>('dataset-manifest.json'),
    boundaries: readJson<BoundaryFeatureCollection>('camiguin-boundaries.geojson'),
    hazards: readJson<HazardFeatureCollection>('camiguin-hazards-query.geojson'),
    pois: readJson<PoiFeatureCollection>('camiguin-poi.geojson'),
    roads: readJson<RoadEdgeFeatureCollection>('camiguin-roads.geojson'),
    history: readJson<HistoricalZoneFeatureCollection>('camiguin-history.geojson'),
  };
}

function makeManifestWithUnavailableFlood(base: DatasetManifest): DatasetManifest {
  return {
    ...base,
    categories: {
      ...base.categories,
      flood: {
        status: 'unavailable',
        agencies: [],
        note: 'Simulated missing flood dataset',
      },
    },
  };
}

describe('buildRiskCardSummaryModel (Point Mode)', () => {
  const datasets = loadFixtureDatasets();
  const generatedAt = '2026-12-23T02:15:00.000Z';

  it('builds a complete English Point Mode risk card with elevation, slope, refuge OSM note, credits, and PDRRMO disclaimer', () => {
    const report = evaluatePointRisk(
      { lat: 9.2504, lng: 124.7219, elevationM: 12, slopeDeg: 21.4 },
      datasets,
      'en',
    );
    const model = buildRiskCardSummaryModel(
      { mode: 'point', report, generatedAt },
      'en',
    );

    expect(model.brandTitle).toBe('LANTAW · CAMIGUIN ISLAND AWARENESS TWIN');
    expect(model.mode).toBe('point');
    expect(model.lang).toBe('en');
    expect(model.timestampPht).toContain('PHT');
    expect(model.coordinates).toBe('9.2504°N, 124.7219°E');
    expect(model.locationTitle.length).toBeGreaterThan(0);

    const elevMetric = model.metrics.find((m) => m.label === 'ELEV');
    const slopeMetric = model.metrics.find((m) => m.label === 'SLOPE');
    const hibokMetric = model.metrics.find((m) => m.label === 'HIBOK-HIBOK');
    expect(elevMetric?.value).toBe('12m');
    expect(slopeMetric?.value).toBe('21.4°');
    expect(slopeMetric?.badge).toBe('Steep');
    expect(hibokMetric?.value).toMatch(/km$/);

    expect(model.hazards.length).toBe(4);
    expect(model.nearestRefuge).not.toBeNull();
    expect(model.nearestRefuge?.osmDisclaimer).toMatch(/OSM/i);
    expect(model.nearestRefuge?.osmDisclaimer).toMatch(/PDRRMO|MDRRMO/i);
    expect(model.osmDisclaimer).toMatch(/OSM/i);
    expect(model.osmDisclaimer).toMatch(/PDRRMO|MDRRMO/i);
    expect(model.agencyCredits).toEqual(
      expect.arrayContaining(['DOST-PHIVOLCS', 'UP NOAH', 'MGB', 'OpenStreetMap']),
    );
    expect(model.disclaimer).toBe(DEFAULT_DISCLAIMER);
  });

  it('builds a Cebuano Point Mode risk card with localized labels, slope steepness, OSM note, and CEB disclaimer', () => {
    const report = evaluatePointRisk(
      { lat: 9.2504, lng: 124.7219, elevationM: 12, slopeDeg: 32.5 },
      datasets,
      'ceb',
    );
    const model = buildRiskCardSummaryModel(
      { mode: 'point', report, generatedAt },
      'ceb',
    );

    expect(model.lang).toBe('ceb');
    expect(model.cardHeading).toMatch(/PANIMALAY|RISK CARD/i);
    const slopeMetric = model.metrics.find((m) => m.label === 'BAKILID');
    expect(slopeMetric?.value).toBe('32.5°');
    expect(slopeMetric?.badge).toBe('Grabe ka Bakilid');
    expect(model.osmDisclaimer).toMatch(/OSM/i);
    expect(model.osmDisclaimer).toMatch(/PDRRMO|MDRRMO/i);
    expect(model.disclaimer).toBe(getDisclaimer('ceb'));
  });

  it('never renders unavailable hazards as clear in en or ceb', () => {
    const missingDatasets = {
      ...datasets,
      manifest: makeManifestWithUnavailableFlood(datasets.manifest),
    };

    for (const lang of ['en', 'ceb'] as const) {
      const report = evaluatePointRisk(
        { lat: 9.2504, lng: 124.7219, elevationM: 10, slopeDeg: 4.2 },
        missingDatasets,
        lang,
      );
      const model = buildRiskCardSummaryModel(
        { mode: 'point', report, generatedAt },
        lang,
      );
      const flood = model.hazards.find((h) => h.category === 'flood');
      expect(flood).toBeDefined();
      expect(flood?.status).toBe('unavailable');
      expect(flood?.statusBadge).toBe(lang === 'ceb' ? 'WALAY DATOS' : 'UNAVAILABLE');
      expect(flood?.statusBadge).not.toMatch(/CLEAR|WALA SA MAPA|SAFE|LUWAS/i);
      expect(flood?.guidance).toMatch(/MDRRMO|PHIVOLCS/i);
    }
  });
});

describe('buildRiskCardSummaryModel (Area Mode)', () => {
  const datasets = loadFixtureDatasets();
  const generatedAt = '2026-12-23T02:15:00.000Z';

  it('builds Area Mode summaries in en and ceb, preserves unavailable hazards, and always includes OSM + PDRRMO disclaimers', () => {
    const missingDatasets = {
      ...datasets,
      manifest: makeManifestWithUnavailableFlood(datasets.manifest),
    };

    for (const lang of ['en', 'ceb'] as const) {
      const report = evaluateAreaRisk(
        'brgy-mambajao-agoho',
        missingDatasets,
        lang,
      );
      expect(report).not.toBeNull();
      const model = buildRiskCardSummaryModel(
        { mode: 'area', report: report as AreaRiskReport, generatedAt },
        lang,
      );

      expect(model.mode).toBe('area');
      expect(model.locationTitle).toBe('AGOHO');
      expect(model.areaCallout).not.toBeNull();
      expect(model.metrics.length).toBeGreaterThanOrEqual(2);
      expect(model.osmDisclaimer).toMatch(/OSM/i);
      expect(model.osmDisclaimer).toMatch(/PDRRMO|MDRRMO/i);
      expect(model.disclaimer).toBe(getDisclaimer(lang));

      const flood = model.hazards.find((h) => h.category === 'flood');
      expect(flood?.status).toBe('unavailable');
      expect(flood?.statusBadge).toBe(lang === 'ceb' ? 'WALAY DATOS' : 'UNAVAILABLE');
      expect(flood?.statusBadge).not.toMatch(/CLEAR|WALA SA MAPA|SAFE|LUWAS/i);
    }
  });

  it('generates clean PNG export filenames', () => {
    const report = evaluatePointRisk(
      { lat: 9.2504, lng: 124.7219, elevationM: 12, slopeDeg: 4.5 },
      datasets,
      'en',
    );
    const model = buildRiskCardSummaryModel(
      { mode: 'point', report, generatedAt },
      'en',
    );
    expect(buildRiskCardFilename(model)).toMatch(/^lantaw-risk-card-[a-z0-9-]+\.png$/);
  });
});

describe('buildPrintableRiskHtml', () => {
  it('escapes untrusted HTML/JS payloads to prevent XSS and preserves disclaimers and CSP', () => {
    const xssPayload = '<script>alert("xss")</script><img src=x onerror=alert(1)> & \'test\'';
    const syntheticReport: PointRiskReport = {
      locationStatus: 'on_island',
      lat: 9.2504,
      lng: 124.7219,
      elevationM: 15,
      slopeDeg: 12.3,
      barangay: xssPayload,
      municipality: 'Mambajao',
      distanceToHibokHibokKm: 7.5,
      overallHeadline: `Headline ${xssPayload}`,
      categories: [
        {
          category: 'flood',
          status: 'unavailable',
          highestSeverityLevel: null,
          highestSeverityLabel: null,
          agencies: ['Agency<script>'],
          referenceYears: [2024],
          subTypes: [],
          headline: `Flood ${xssPayload}`,
          guidance: `Verify with MDRRMO/PHIVOLCS ${xssPayload}`,
        },
      ],
      nearestHospital: null,
      nearestRefuge: {
        id: 'ref-1',
        name: `Hall ${xssPayload}`,
        category: 'barangay_hall',
        municipality: 'Mambajao',
        barangay: 'Agoho',
        verification_status: 'osm_unverified',
        distanceKm: 0.4,
        lat: 9.25,
        lng: 124.72,
      },
      disclaimer: `${DEFAULT_DISCLAIMER}`,
    };

    const model = buildRiskCardSummaryModel(
      { mode: 'point', report: syntheticReport, generatedAt: '2026-12-23T02:15:00.000Z' },
      'en',
    );
    const html = buildPrintableRiskHtml(model);

    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x onerror=');
    expect(html).toContain('&lt;SCRIPT&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('&#39;test&#39;');
    expect(html).toContain('UNAVAILABLE');
    expect(html).not.toMatch(/>\s*CLEAR\s*</i);
    expect(html).toMatch(/OSM/i);
    expect(html).toMatch(/PDRRMO/i);
    expect(html).toContain('DOST-PHIVOLCS');
    expect(html).toMatch(
      /@media print\s*\{[\s\S]*\.badge\s*\{[^}]*color:\s*#92400e;[^}]*background:\s*#fef3c7;[^}]*border-color:\s*#d97706;/,
    );
  });
});

describe('renderRiskCardToCanvas (Area Mode metric typography)', () => {
  const datasets = loadFixtureDatasets();
  const generatedAt = '2026-12-23T02:15:00.000Z';

  it('shrinks and wraps long non-numeric Area Mode metric values in en and ceb instead of squishing at 21px', () => {
    for (const lang of ['en', 'ceb'] as const) {
      const report = evaluateAreaRisk('brgy-mambajao-agoho', datasets, lang);
      expect(report).not.toBeNull();
      const model = buildRiskCardSummaryModel(
        { mode: 'area', report: report as AreaRiskReport, generatedAt },
        lang,
      );

      const fillTextCalls: Array<{ text: string; font: string }> = [];
      let currentFont = '';
      const mockCtx = {
        get font() {
          return currentFont;
        },
        set font(val: string) {
          currentFont = val;
        },
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        textBaseline: 'top',
        fillRect: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        arcTo: vi.fn(),
        arc: vi.fn(),
        quadraticCurveTo: vi.fn(),
        closePath: vi.fn(),
        fill: vi.fn(),
        stroke: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
        createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
        measureText: (text: string) => {
          const match = currentFont.match(/(\d+(?:\.\d+)?)px/);
          const px = match ? Number(match[1]) : 16;
          return { width: text.length * px * 0.6 };
        },
        fillText: (text: string) => {
          fillTextCalls.push({ text, font: currentFont });
        },
      };
      const fakeCanvas = {
        width: 0,
        height: 0,
        getContext: () => mockCtx,
      } as unknown as HTMLCanvasElement;

      renderRiskCardToCanvas(model, fakeCanvas);

      const expectedFirstWord = lang === 'ceb' ? 'Nagkalain-lain' : 'Varies';
      const metricCalls = fillTextCalls.filter((c) => c.text.includes(expectedFirstWord));
      expect(metricCalls.length).toBeGreaterThanOrEqual(1);
      for (const call of metricCalls) {
        expect(call.font).toContain('14px');
        expect(call.font).not.toContain('21px');
      }
    }
  });
});

describe('precacheIslandData (offline cold-boot resilience)', () => {
  it('caches shell and same-origin script/style assets into lantaw-static-v1 and fetches each /data/* file once without PRECACHE_DATA postMessage', async () => {
    const origin = 'https://lantaw.local';
    const staticStore = new Map<string, Response>();
    const dataStore = new Map<string, Response>();
    const postMessageSpy = vi.fn();
    const fetchCalls: string[] = [];

    const makeCache = (store: Map<string, Response>) => ({
      put: vi.fn(async (key: string, res: Response) => {
        store.set(key, res);
      }),
      match: vi.fn(async (key: string) => store.get(key)),
    });

    const staticCache = makeCache(staticStore);
    const dataCache = makeCache(dataStore);

    vi.stubGlobal('window', {
      location: { origin },
      caches: {
        open: vi.fn(async (name: string) =>
          name === LANTAW_STATIC_CACHE_NAME ? staticCache : dataCache,
        ),
      },
    });
    vi.stubGlobal('document', {
      querySelectorAll: (selector: string) => {
        if (selector.includes('script')) {
          return [
            { src: `${origin}/assets/index-abc.js`, getAttribute: () => '/assets/index-abc.js' },
            { src: 'https://cdn.example.com/external.js', getAttribute: () => 'https://cdn.example.com/external.js' },
          ];
        }
        if (selector.includes('link')) {
          return [
            { href: `${origin}/assets/index-def.css`, getAttribute: () => '/assets/index-def.css' },
            { href: 'https://fonts.example.com/font.css', getAttribute: () => 'https://fonts.example.com/font.css' },
          ];
        }
        return [];
      },
    });
    vi.stubGlobal('navigator', {
      serviceWorker: {
        controller: { postMessage: postMessageSpy },
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        fetchCalls.push(url);
        return {
          ok: true,
          type: 'basic',
          clone() {
            return this;
          },
        } as unknown as Response;
      }),
    );

    try {
      const result = await precacheIslandData('/data');
      expect(result.failedUrls).toEqual([]);
      expect(result.cachedCount).toBe(LANTAW_DATA_FILENAMES.length);
      expect(result.totalCount).toBe(LANTAW_DATA_FILENAMES.length);
      expect(LANTAW_DATA_CACHE_NAME).toBe('lantaw-data-v2');
      expect(LANTAW_STATIC_CACHE_NAME).toBe('lantaw-static-v2');

      expect([...staticStore.keys()].sort()).toEqual([
        '/',
        '/index.html',
        `${origin}/assets/index-abc.js`,
        `${origin}/assets/index-def.css`,
      ]);
      expect(dataStore.size).toBe(LANTAW_DATA_FILENAMES.length);

      for (const filename of LANTAW_DATA_FILENAMES) {
        const count = fetchCalls.filter((u) => u === `/data/${filename}`).length;
        expect(count).toBe(1);
      }
      expect(postMessageSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('manifest.webmanifest PWA configuration', () => {
  it('exists with valid installable manifest fields and existing SVG icon asset', () => {
    const manifestPath = path.join(PUBLIC_DIR, 'manifest.webmanifest');
    expect(fs.existsSync(manifestPath)).toBe(true);

    const raw = fs.readFileSync(manifestPath, 'utf-8');
    const manifest = JSON.parse(raw) as {
      name?: string;
      short_name?: string;
      start_url?: string;
      display?: string;
      theme_color?: string;
      background_color?: string;
      icons?: Array<{ src?: string; sizes?: string; type?: string; purpose?: string }>;
    };

    expect(manifest.name).toBe('LANTAW — Camiguin Island Awareness Twin');
    expect(manifest.short_name).toBe('LANTAW');
    expect(manifest.start_url).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toBe('#04040a');
    expect(manifest.background_color).toBe('#04040a');
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect((manifest.icons?.length ?? 0)).toBeGreaterThanOrEqual(1);

    for (const icon of manifest.icons ?? []) {
      expect(typeof icon.src).toBe('string');
      expect(icon.type).toBe('image/svg+xml');
      const iconRel = icon.src!.replace(/^\/+/, '');
      const iconDiskPath = path.join(PUBLIC_DIR, iconRel);
      expect(fs.existsSync(iconDiskPath), `Icon missing at ${iconDiskPath}`).toBe(true);
    }
  });
});
