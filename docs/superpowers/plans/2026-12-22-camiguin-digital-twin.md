# LANTAW — Camiguin 3D Hazard & Awareness Digital Twin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local-first, deploy-ready desktop/laptop 3D Hazard & Situational Awareness Digital Twin for Camiguin Island with an OSIRIS-inspired obsidian-and-gold MapLibre GL JS v6 interface, decoupled TypeScript spatial/routing core, Cloudflare Worker telemetry cache, and reproducible offline GIS pipeline.

**Architecture:** npm workspaces monorepo separating pure TypeScript geospatial/risk/routing logic (`packages/core`), the desktop React + Vite + MapLibre GL JS v6 web app (`apps/web`), the Cloudflare Worker + KV live feed proxy (`workers/osint-proxy`), and the offline GIS extraction scripts (`scripts/gis-pipeline`). Bundled lightweight Camiguin development fixtures in `apps/web/public/data/` allow the full application to run locally immediately with zero paid keys, while the GIS pipeline generates production `<25 MiB` PMTiles/GeoJSON assets ready for Cloudflare Pages or R2.

**Tech Stack:** TypeScript 5, Node.js 24 + npm workspaces, React 19, Vite 6, Tailwind CSS 4, MapLibre GL JS v6, `pmtiles`, `@turf/boolean-point-in-polygon`, `@turf/boolean-intersects`, `@turf/distance`, `@turf/length`, Cloudflare Workers (`wrangler`), Vitest.

**Spec:** [docs/superpowers/specs/2026-12-22-camiguin-digital-twin-design.md](../specs/2026-12-22-camiguin-digital-twin-design.md)

## Global Constraints

- **Brand & Package Naming:** Project brand is **`LANTAW`** (`LANTAW · CAMIGUIN ISLAND AWARENESS TWIN`) with npm workspace scope `@lantaw/core`, `@lantaw/web`, and `@lantaw/osint-proxy`.
- **Target viewport:** Desktop and laptop browsers (`1280×720` primary; usable down to `1024px` width).
- **Language:** English only for v1 (structured message keys in `packages/core` for future localization).
- **Geographic scope:** Camiguin bbox `124.55°E, 9.02°N` to `124.90°E, 9.35°N`; seismic query radius `300 km` centered at `9.17°N, 124.72°E`.
- **Single 3D engine:** MapLibre GL JS v6 + `pmtiles` only (no `Three.js` or `deck.gl`).
- **Decoupled core:** `packages/core` has zero React or DOM (`window`/`document`) dependencies so a future mobile app can import it directly.
- **Asset size ceiling:** Every individual static asset in `public/data/` (`*.pmtiles`, `*.geojson`) must stay strictly under `25 MiB` for no-card Cloudflare Pages compatibility, with configurable `VITE_ASSET_BASE_URL` for optional R2 hosting later.
- **Visual identity:** Full-bleed `inset-0` 3D map canvas with obsidian/gold translucent glass HUD (`#04040a` void, `#080a14e0` glass, `#d4af37` gold, `#00e5ff` cyan, `JetBrains Mono` HUD/telemetry, `Inter` risk copy), defaulting to `NIGHT` basemap with `SAT` and `CIVIC` switchers.
- **Safety & attribution:** Never label missing datasets as clear, never default failed volcano scrapes to Alert Level 0, explicitly label the `0m–6m` storm surge plane as an approximate 30m-DEM illustration, and clearly mark OSM facilities and 1951/1871 overlays as public/illustrative pending PDRRMO/MDRRMO verification.
- **No database / Option A:** Self-running official/public feeds only; zero auth, zero community posting, zero PostgreSQL.

## Review Focus

1. **Out-of-bounds or offshore click/query:** Clicking outside Camiguin's bbox (`124.55–124.90°E, 9.02–9.35°N`) or in open water outside island boundaries must return an explicit `offshore` / `out_of_bounds` status instead of reporting "Not in mapped hazard zone" or throwing in the router. (Pinned in Tasks 2 & 3)
2. **Missing hazard dataset vs. genuine clear zone:** When a hazard category is absent from the loaded dataset manifest, `evaluatePointRisk` and `evaluateAreaRisk` must return `status: "unavailable"` with `"Official dataset unavailable — verify with MDRRMO/PHIVOLCS"` rather than `"clear"`. (Pinned in Task 2)
3. **Island ring-road cut off (unreachable evacuation center):** When user-clicked road blockages disconnect the origin from every hospital/shelter along Camiguin's single coastal circumferential highway, `findEvacuationRoute` must return `status: "unreachable"` listing blocking edge IDs rather than hanging or returning `Infinity`. (Pinned in Task 3)
4. **PHIVOLCS outage / HTML change / WAF block:** `/api/v1/volcano` must return `status: "unavailable"` with a link to `https://www.phivolcs.dost.gov.ph/` (never Alert Level 0), and `/api/v1/quakes` must fall back cleanly to USGS within 300 km (`status: "fallback"`) or stale KV cache if both fail. (Pinned in Task 4)
5. **Malformed or adversarial URL query params:** `?lat=abc&lng=999&layers=unknown,flood` must ignore invalid values, clamp/discard out-of-bounds coordinates, and fall back cleanly to default Camiguin state without crashing initialization. (Pinned in Task 5)

---

## File Structure Map

- `package.json`, `tsconfig.base.json`, `.gitignore` — npm workspaces root (`packages/core`, `apps/web`, `workers/osint-proxy`) and shared strict TS config.
- `packages/core/`
  - `src/types.ts` — Shared contracts (hazards, boundaries, POIs, road graph, historical overlays, telemetry envelopes, risk reports, route results).
  - `src/constants.ts` — Camiguin bbox, Hibok-Hibok crater coordinates, 5 municipalities, fly-to presets, agency links, disclaimer copy.
  - `src/translator.ts` — Plain-English hazard descriptions, severity labels, and dataset-unavailable copy.
  - `src/risk.ts` — `evaluatePointRisk`, `evaluateAreaRisk`, `findBarangayAtPoint`, `findNearestFacilities`.
  - `src/router.ts` — `buildRoadGraph`, `findEvacuationRoute` (A*/Dijkstra with `blockedEdgeIds`, hazard flagging, `preferHazardFree`).
  - `src/index.ts` — Public package barrel export.
  - `tests/*.test.ts` — Vitest unit suites for risk evaluation, barangay lookup, and blocked-road routing.
- `workers/osint-proxy/`
  - `wrangler.toml`, `package.json`, `tsconfig.json` — Local dev + deploy-ready Cloudflare Worker config with KV binding `TELEMETRY_CACHE` and cron triggers.
  - `src/types.ts`, `src/cache.ts` — Typed KV wrapper with TTL and stale-while-revalidate fallback.
  - `src/feeds/quakes.ts` — PHIVOLCS HTML parser + USGS 300 km GeoJSON fetcher & deduplicating merger.
  - `src/feeds/weather.ts` — Open-Meteo 5×5 Camiguin grid fetcher.
  - `src/feeds/thermal.ts` — NASA FIRMS CSV/GeoJSON fetcher (graceful keyless dev status when `NASA_FIRMS_KEY` is unset).
  - `src/feeds/volcano.ts` — PHIVOLCS Hibok-Hibok alert scraper (strictly never defaults failed fetches to Alert Level 0).
  - `src/index.ts` — HTTP router (`/api/v1/quakes`, `/weather`, `/thermal`, `/volcano`, `/health`) + scheduled cron handler + CORS headers.
  - `tests/*.test.ts` — Vitest unit tests with mocked HTML/JSON/failure fixtures.
- `apps/web/`
  - `public/data/` — Bundled lightweight Camiguin development fixtures (`camiguin-hazards-query.geojson`, `camiguin-boundaries.geojson`, `camiguin-poi.geojson`, `camiguin-roads.geojson`, `camiguin-history.geojson`, `dataset-manifest.json`) matching production schemas so local dev runs immediately.
  - `src/lib/urlState.ts` — URL query state serializer/parser (`?lat=&lng=&layers=&basemap=&mode=`).
  - `src/lib/dataLoader.ts` — Loads static assets from `VITE_ASSET_BASE_URL` (default `/data`) and live feeds from `VITE_API_BASE_URL` (default `/api/v1`).
  - `src/lib/mapStyles.ts` — MapLibre style builders for `NIGHT`, `SAT`, and `CIVIC` basemaps + `pmtiles://` registration + Camiguin terrain/vector sources.
  - `src/state/useTwinStore.ts` — Centralized React state hook for active layers, basemap, 3D/2D mode, active right drawer, pinned point/barangay, blocked road edges, surge height, historical era, and telemetry feeds.
  - `src/components/MapViewport.tsx` — Full-bleed MapLibre GL JS v6 canvas, intro fly-in, gold targeting ring, pulsing seismic rings, hazard/road/surge/history layers, hover cursor tracking, and click-to-pin / click-road-to-block handlers.
  - `src/components/TopHudBar.tsx` — Floating top-left Camiguin obsidian/gold emblem & title; top-right live `PHT` clock, `STATUS`, layer count, Hibok-Hibok alert badge, weather summary.
  - `src/components/LeftLayerRail.tsx` — 44px vertical icon rail with cyan active badges + floating glass flyout popovers for all 6 Camiguin layer groups.
  - `src/components/RightToolDock.tsx` — Right floating capsule dock for `SEARCH`, `PIN`, `ALERTS`, `ROUTE`, `SURGE`, `HISTORY`, `INFO`.
  - `src/components/BottomHud.tsx` — `3D|2D`, `NIGHT|SAT|CIVIC`, nav pad (`+/-`, `<^>v`), live cursor/barangay/elevation strip, and slim live marquee ticker.
  - `src/components/SpotlightSearch.tsx` — `Ctrl+F` command palette for municipalities, barangays, landmarks, and coordinates.
  - `src/components/drawers/RiskInspectorDrawer.tsx` — Point Risk Card + Barangay Area Overview + Share Link + "Find Safe Route".
  - `src/components/drawers/LiveAlertsDrawer.tsx` — Collapsible PHIVOLCS/USGS/weather/fire alerts drawer (`I`).
  - `src/components/drawers/RouteDrawer.tsx` — Evacuation route readout, blocked road chips, hazard warnings, `Prefer hazard-free shelters & routes` toggle.
  - `src/components/drawers/SurgeDrawer.tsx` — `0m–6m` water-level slider + explicit 30m-DEM accuracy banner.
  - `src/components/drawers/HistoryDrawer.tsx` — Present / 1951 Hibok-Hibok / 1871 Old Vulcan scrubber & context cards.
  - `src/components/drawers/InfoDrawer.tsx` — Agency credits, dataset manifest status, and official PDRRMO/MDRRMO disclaimer.
  - `src/components/ShortcutsModal.tsx` — `?` keyboard shortcut cheatsheet modal.
  - `tests/*.test.ts` — Vitest tests for URL state sanitization, data loader, and HUD/store logic.
- `scripts/gis-pipeline/`
  - `extract-camiguin.mjs` — Reproducible Node.js CLI orchestrator generating `<25 MiB` PMTiles & normalized GeoJSON from Mapterhorn, Protomaps, BetterGovPH UP NOAH, PHIVOLCS KMZ, PSA boundaries, and OSM Overpass, plus manifest & size-budget verifier.
  - `README.md` — Exact prerequisites (`pmtiles`, `ogr2ogr`, `tippecanoe`) and step-by-step data refresh / manual Cloudflare deployment guide.

---

### Task 1: Initialize Monorepo, Core Types & Bundled Camiguin Dev Fixtures

**Files:**
- Create: `.gitignore`
- Create: `package.json`
- Create: `tsconfig.base.json`
- Create: `packages/core/package.json`
- Create: `packages/core/tsconfig.json`
- Create: `packages/core/src/types.ts`
- Create: `packages/core/src/constants.ts`
- Create: `packages/core/src/index.ts`
- Create: `packages/core/tests/fixtures.test.ts`
- Create: `apps/web/public/data/dataset-manifest.json`
- Create: `apps/web/public/data/camiguin-boundaries.geojson`
- Create: `apps/web/public/data/camiguin-hazards-query.geojson`
- Create: `apps/web/public/data/camiguin-poi.geojson`
- Create: `apps/web/public/data/camiguin-roads.geojson`
- Create: `apps/web/public/data/camiguin-history.geojson`

**Interfaces:**
- Consumes: none (foundation task).
- Produces:
  - `CAMIGUIN_BBOX: [number, number, number, number]` (`[124.55, 9.02, 124.90, 9.35]`)
  - `HIBOK_HIBOK_CRATER: { lat: number; lng: number }` (`{ lat: 9.203, lng: 124.673 }`)
  - `FLY_TO_PRESETS: FlyToPreset[]` (all 5 municipalities + Mt. Hibok-Hibok + Old Vulcan / Sunken Cemetery + Benoni, Balbagon, Guinsiliban ports + Camiguin Airport `RPMH`)
  - Types in `packages/core/src/types.ts`: `HazardCategory`, `HazardSeverityLevel`, `HazardFeature`, `DatasetManifest`, `BoundaryFeature`, `PoiFeature`, `RoadEdgeFeature`, `HistoricalZoneFeature`, `TelemetryEnvelope<T>`, `QuakeItem`, `WeatherGridData`, `ThermalHotspot`, `VolcanoStatus`, `PointRiskReport`, `AreaRiskReport`, `EvacuationRouteResult`
  - Validated GeoJSON dev fixtures in `apps/web/public/data/` covering all 5 Camiguin municipalities, representative coastal & highland barangays, realistic circumferential + interior road loop, OSM-tagged hospitals/schools/barangay halls/ports/airport, sample UP NOAH + PHIVOLCS hazard zones, and 1951/1871 historical zones.

- [ ] **Step 1: Initialize git repo and workspace root config**

Run: `git init`
Create `.gitignore` (ignoring `node_modules/`, `dist/`, `.wrangler/`, `.dev.vars`, `*.local`), root `package.json` with npm workspaces (`["packages/*", "apps/*", "workers/*"]`) and Vitest/TypeScript devDependencies, plus `tsconfig.base.json` (`strict: true`, `target: "ES2022"`, `moduleResolution: "bundler"`).

- [ ] **Step 2: Write `packages/core/src/types.ts`, `packages/core/src/constants.ts`, and `packages/core/src/index.ts`**

Define exact interfaces matching the spec's Standardized Data Contracts:
- `HazardCategory = 'flood' | 'landslide' | 'storm_surge' | 'volcanic'`
- `HazardProperties` with `hazard_category`, `sub_type`, `severity_level` (`1 | 2 | 3 | 4`), `severity_label`, `source_agency`, `reference_year`
- `PoiProperties` with `id`, `name`, `category` (`'evacuation_center' | 'hospital' | 'school' | 'barangay_hall' | 'port' | 'airport' | 'landmark'`), `municipality`, `barangay`, `verification_status` (`'osm_unverified' | 'official_mdrrmo'`)
- `RoadEdgeProperties` with `edge_id`, `name`, `highway_class`, `is_circumferential`, `length_m`, `hazards: HazardCategory[]`
- `TelemetryEnvelope<T>` with `feed`, `status: 'live' | 'stale' | 'fallback' | 'unavailable'`, `fetchedAt`, `source`, `sourceUrl`, `warning`, `data`
- `DatasetManifest` listing availability (`'available' | 'unavailable'`) and reference year per `HazardCategory` plus file metadata.

- [ ] **Step 3: Create realistic Camiguin local dev fixtures in `apps/web/public/data/`**

Author valid GeoJSON FeatureCollections bounded inside Camiguin (`124.62–124.80°E, 9.09–9.26°N`):
- `camiguin-boundaries.geojson`: 5 municipalities + representative barangay polygons (coastal & highland across Mambajao, Mahinog, Guinsiliban, Sagay, Catarman).
- `camiguin-hazards-query.geojson`: representative flood (5/25/100-yr), rain-induced landslide (UP NOAH + MGB overlap test area), storm surge (Adv 1–4 coastal strips), and PHIVOLCS Hibok-Hibok volcanic zones (pyroclastic, lava, lahar, tephra).
- `camiguin-poi.geojson`: Camiguin General Hospital, municipal schools & barangay halls (all `verification_status: 'osm_unverified'`), Benoni/Balbagon/Guinsiliban ports, Camiguin Airport (`RPMH`).
- `camiguin-roads.geojson`: Connected Camiguin circumferential ring road loop + interior cross/barangay spurs with exact shared junction coordinates so A* routing and ring-road blockage detours work out of the box.
- `camiguin-history.geojson`: 1951 Mt. Hibok-Hibok eruption impact zone + 1871 Old Vulcan / Sunken Cemetery subsidence zone (`verification_status: 'illustrative'`).
- `dataset-manifest.json`: declares available categories, agencies, and reference years.

- [ ] **Step 4: Write failing schema/fixture validation test in `packages/core/tests/fixtures.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { CAMIGUIN_BBOX, FLY_TO_PRESETS } from '../src/constants';

describe('Camiguin constants and dev fixtures', () => {
  it('defines Camiguin bounding box and all 11 required presets', () => {
    expect(CAMIGUIN_BBOX).toEqual([124.55, 9.02, 124.9, 9.35]);
    expect(FLY_TO_PRESETS.length).toBeGreaterThanOrEqual(11);
  });

  it('ships valid, size-compliant (<25 MiB) GeoJSON fixtures inside Camiguin bounds', () => {
    const dataDir = path.resolve(__dirname, '../../../apps/web/public/data');
    const files = [
      'camiguin-boundaries.geojson',
      'camiguin-hazards-query.geojson',
      'camiguin-poi.geojson',
      'camiguin-roads.geojson',
      'camiguin-history.geojson',
    ];
    for (const file of files) {
      const fullPath = path.join(dataDir, file);
      expect(fs.statSync(fullPath).size).toBeLessThan(25 * 1024 * 1024);
      const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      expect(parsed.type).toBe('FeatureCollection');
      expect(parsed.features.length).toBeGreaterThan(0);
    }
  });
});
```

- [ ] **Step 5: Install workspace dependencies and run test**

Run: `npm install && npm test --workspace=@lantaw/core`
Expected: PASS (all fixture and constant assertions green).

- [ ] **Step 6: Commit**

```bash
git add .gitignore package.json package-lock.json tsconfig.base.json packages/core apps/web/public/data
git commit -m "chore: initialize Camiguin Digital Twin monorepo, core types, and local dev fixtures"
```

---

### Task 2: Risk Evaluation Engine, Plain-English Translator & Barangay Lookup (`packages/core`)

**Files:**
- Create: `packages/core/src/translator.ts`
- Create: `packages/core/src/risk.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/tests/risk.test.ts`

**Interfaces:**
- Consumes: `packages/core/src/types.ts`, `packages/core/src/constants.ts`.
- Produces:
  - `translateHazardCategory(category: HazardCategory, severity: HazardSeverityLevel | null, status: 'present' | 'clear' | 'unavailable'): { headline: string; guidance: string }`
  - `isWithinCamiguinBounds(point: { lat: number; lng: number }): boolean`
  - `findBarangayAtPoint(point: { lat: number; lng: number }, boundaries: BoundaryFeatureCollection): { barangay: string; municipality: string; id: string } | null`
  - `evaluatePointRisk(input: { lat: number; lng: number; elevationM: number | null; slopeDeg: number | null }, datasets: { hazards: HazardFeatureCollection; boundaries: BoundaryFeatureCollection; pois: PoiFeatureCollection; manifest: DatasetManifest }): PointRiskReport`
  - `evaluateAreaRisk(boundaryId: string, datasets: { hazards: HazardFeatureCollection; boundaries: BoundaryFeatureCollection; manifest: DatasetManifest }): AreaRiskReport | null`

- [ ] **Step 1: Write failing tests in `packages/core/tests/risk.test.ts`**

Cover all normal and Review Focus #1 & #2 cases:
```ts
describe('risk evaluation engine', () => {
  it('returns out_of_bounds when coordinates fall outside Camiguin bbox', () => {
    const report = evaluatePointRisk({ lat: 14.5995, lng: 120.9842, elevationM: 10, slopeDeg: 0 }, datasets);
    expect(report.locationStatus).toBe('out_of_bounds');
    expect(report.categories).toEqual([]);
  });

  it('returns offshore when coordinates are inside bbox but outside all island boundaries', () => {
    const report = evaluatePointRisk({ lat: 9.03, lng: 124.56, elevationM: 0, slopeDeg: 0 }, datasets);
    expect(report.locationStatus).toBe('offshore');
  });

  it('distinguishes unavailable dataset from genuine clear zone', () => {
    const manifestWithGap = { ...manifest, categories: { ...manifest.categories, volcanic: { status: 'unavailable' as const, agencies: ['DOST-PHIVOLCS'] } } };
    const report = evaluatePointRisk({ lat: 9.2504, lng: 124.7219, elevationM: 12, slopeDeg: 3 }, { ...datasets, manifest: manifestWithGap });
    const volcanic = report.categories.find((c) => c.category === 'volcanic');
    expect(volcanic?.status).toBe('unavailable');
    expect(volcanic?.guidance).toMatch(/verify with MDRRMO\/PHIVOLCS/i);
  });

  it('keeps both UP NOAH and MGB agencies when overlapping landslide polygons match and surfaces highest severity', () => {
    const report = evaluatePointRisk(overlappingLandslidePoint, datasets);
    const landslide = report.categories.find((c) => c.category === 'landslide');
    expect(landslide?.status).toBe('present');
    expect(landslide?.highestSeverityLevel).toBe(3);
    expect(landslide?.agencies).toEqual(expect.arrayContaining(['UP NOAH', 'MGB']));
  });

  it('evaluates full barangay boundary polygon in evaluateAreaRisk so coastal hazards are never missed', () => {
    const area = evaluateAreaRisk(coastalBarangayId, datasets);
    expect(area?.locationType).toBe('barangay');
    expect(area?.categories.find((c) => c.category === 'storm_surge')?.status).toBe('present');
  });

  it('computes distance to Mt. Hibok-Hibok crater and nearest refuge facility with verification_status', () => {
    const report = evaluatePointRisk(mambajaoPoint, datasets);
    expect(report.distanceToHibokHibokKm).toBeGreaterThan(0);
    expect(report.nearestRefuge?.verification_status).toBe('osm_unverified');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test --workspace=@lantaw/core`
Expected: FAIL because `src/risk.ts` and `src/translator.ts` do not exist yet.

- [ ] **Step 3: Implement `packages/core/src/translator.ts` and `packages/core/src/risk.ts` and export from `src/index.ts`**

- Use `@turf/boolean-point-in-polygon`, `@turf/boolean-intersects`, and `@turf/distance` (no full `@turf/turf` umbrella import so bundle stays lean).
- Ensure `translateHazardCategory` outputs calm, plain-English headlines and actionable resident guidance keyed cleanly by `(category, severity, status)` for future i18n.
- Ensure `evaluatePointRisk` returns `locationStatus: 'on_island' | 'offshore' | 'out_of_bounds'`, sorted nearest hospital & nearest refuge facility, crater distance in km, and per-category breakdown (`present | clear | unavailable`).
- Ensure `evaluateAreaRisk` supports both barangay and municipality polygons via `booleanIntersects`.

- [ ] **Step 4: Run tests and TypeScript check**

Run: `npm test --workspace=@lantaw/core && npx tsc -p packages/core/tsconfig.json --noEmit`
Expected: PASS, 0 TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add packages/core
git commit -m "feat(core): add point and barangay hazard risk evaluator with plain-English guidance"
```

---

### Task 3: Blocked-Road Evacuation Router (`packages/core`)

**Files:**
- Create: `packages/core/src/router.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/tests/router.test.ts`

**Interfaces:**
- Consumes: `packages/core/src/types.ts` (`RoadEdgeFeature`, `PoiFeature`, `HazardCategory`, `EvacuationRouteResult`).
- Produces:
  - `buildRoadGraph(roads: RoadEdgeFeatureCollection): RoadGraph`
  - `findEvacuationRoute(options: { origin: { lat: number; lng: number }; graph: RoadGraph; destinations: PoiFeature[]; blockedEdgeIds: string[]; activeHazardCategories?: HazardCategory[]; preferHazardFree?: boolean }): EvacuationRouteResult`

- [ ] **Step 1: Write failing tests in `packages/core/tests/router.test.ts`**

Cover shortest path, ring-road blockage detour, hazard flagging, `preferHazardFree` shelter/edge ranking, offshore origin, and Review Focus #3 (all ring-road exits blocked):
```ts
describe('blocked-road evacuation router', () => {
  it('computes shortest passable route from an on-island origin to nearest refuge', () => {
    const result = findEvacuationRoute({ origin: mambajaoOrigin, graph, destinations: pois, blockedEdgeIds: [] });
    expect(result.status).toBe('ok');
    expect(result.distanceMeters).toBeGreaterThan(0);
    expect(result.routeGeoJson.geometry.coordinates.length).toBeGreaterThanOrEqual(2);
  });

  it('reroutes around the opposite side of Camiguin when a circumferential highway segment is blocked', () => {
    const direct = findEvacuationRoute({ origin: northCoastalOrigin, graph, destinations: [targetShelter], blockedEdgeIds: [] });
    const blockedEdge = direct.edgeIds[0];
    const detour = findEvacuationRoute({ origin: northCoastalOrigin, graph, destinations: [targetShelter], blockedEdgeIds: [blockedEdge] });
    expect(detour.status).toBe('ok');
    expect(detour.edgeIds).not.toContain(blockedEdge);
    expect(detour.distanceMeters).toBeGreaterThan(direct.distanceMeters);
  });

  it('flags hazards crossed on the route and prefers hazard-free shelters when preferHazardFree is true', () => {
    const result = findEvacuationRoute({
      origin: coastalOrigin,
      graph,
      destinations: [floodedCloserShelter, dryFurtherShelter],
      blockedEdgeIds: [],
      activeHazardCategories: ['flood', 'storm_surge'],
      preferHazardFree: true,
    });
    expect(result.status).toBe('ok');
    expect(result.destination?.id).toBe(dryFurtherShelter.properties.id);
  });

  it('returns unreachable cleanly when both sides of the circumferential highway are blocked', () => {
    const result = findEvacuationRoute({
      origin: northCoastalOrigin,
      graph,
      destinations: [southShelter],
      blockedEdgeIds: [westRingEdgeId, eastRingEdgeId],
    });
    expect(result.status).toBe('unreachable');
    expect(result.blockingEdgeIds).toEqual(expect.arrayContaining([westRingEdgeId, eastRingEdgeId]));
  });

  it('returns out_of_bounds for coordinates outside Camiguin', () => {
    const result = findEvacuationRoute({ origin: { lat: 14.6, lng: 121.0 }, graph, destinations: pois, blockedEdgeIds: [] });
    expect(result.status).toBe('out_of_bounds');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test --workspace=@lantaw/core`
Expected: FAIL (`findEvacuationRoute` not found).

- [ ] **Step 3: Implement `packages/core/src/router.ts` and export from `src/index.ts`**

- Build an undirected weighted adjacency graph snapping shared coordinates to 5 decimal places (~1.1m).
- Snap origin and candidate destinations (`hospital`, `evacuation_center`, `school`, `barangay_hall`) to nearest passable graph nodes (rejecting origins outside Camiguin bbox or >5 km from any road).
- Run Dijkstra / A* skipping `blockedEdgeIds`. When `preferHazardFree: true`, evaluate hazard-free destinations first and apply a `4×` edge weight multiplier to edges tagged with any active hazard category; if no hazard-free route exists, fall back to the shortest passable route and set `hazardFreeUnavailable: true` with an explicit warning.
- Collect deduplicated `hazardsCrossed`, `destinationHazards`, `estimatedDriveMinutes` (30 km/h island road speed), and `estimatedWalkMinutes` (4.5 km/h).

- [ ] **Step 4: Run tests and TypeScript check**

Run: `npm test --workspace=@lantaw/core && npx tsc -p packages/core/tsconfig.json --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/core
git commit -m "feat(core): add blocked-road evacuation router with hazard flagging and safe-route preference"
```

---

### Task 4: Cloudflare Worker Live Telemetry Proxy (`workers/osint-proxy`)

**Files:**
- Create: `workers/osint-proxy/package.json`
- Create: `workers/osint-proxy/tsconfig.json`
- Create: `workers/osint-proxy/wrangler.toml`
- Create: `workers/osint-proxy/src/cache.ts`
- Create: `workers/osint-proxy/src/feeds/quakes.ts`
- Create: `workers/osint-proxy/src/feeds/weather.ts`
- Create: `workers/osint-proxy/src/feeds/thermal.ts`
- Create: `workers/osint-proxy/src/feeds/volcano.ts`
- Create: `workers/osint-proxy/src/index.ts`
- Test: `workers/osint-proxy/tests/worker.test.ts`

**Interfaces:**
- Consumes: `@lantaw/core` (`CAMIGUIN_BBOX`, `TelemetryEnvelope`, `QuakeItem`, `WeatherGridData`, `ThermalHotspot`, `VolcanoStatus`).
- Produces:
  - HTTP JSON endpoints on Worker `fetch()`:
    - `GET /api/v1/quakes` (TTL 180s) -> `TelemetryEnvelope<QuakeItem[]>`
    - `GET /api/v1/weather` (TTL 900s) -> `TelemetryEnvelope<WeatherGridData>`
    - `GET /api/v1/thermal` (TTL 1800s) -> `TelemetryEnvelope<ThermalHotspot[]>`
    - `GET /api/v1/volcano` (TTL 1800s) -> `TelemetryEnvelope<VolcanoStatus>`
    - `GET /api/v1/health` -> `{ ok: boolean; feeds: Record<string, { status: string; fetchedAt: string | null }> }`
  - `scheduled()` cron handler refreshing cached feeds.

- [ ] **Step 1: Scaffold `workers/osint-proxy` package & `wrangler.toml`**

Configure `wrangler.toml` with KV namespace placeholder (`TELEMETRY_CACHE`), cron schedule (`*/3 * * * *`), and optional secret `NASA_FIRMS_KEY` documented in `.dev.vars.example`.

- [ ] **Step 2: Write failing tests in `workers/osint-proxy/tests/worker.test.ts`**

Include Review Focus #4 (PHIVOLCS outage/HTML change/WAF failure):
```ts
describe('osint-proxy worker', () => {
  it('merges PHIVOLCS and USGS quakes within 300km of Camiguin and deduplicates matching events', async () => {
    const res = await handleRequest('/api/v1/quakes', mockEnvWithBothFeeds);
    const body = await res.json();
    expect(body.status).toBe('live');
    expect(body.data.every((q: QuakeItem) => q.distanceKm <= 300)).toBe(true);
  });

  it('falls back to USGS with status=fallback when PHIVOLCS returns HTTP 503 or unparseable HTML', async () => {
    const res = await handleRequest('/api/v1/quakes', mockEnvPhivolcsDown);
    const body = await res.json();
    expect(body.status).toBe('fallback');
    expect(body.source).toContain('USGS');
  });

  it('returns status=unavailable and PHIVOLCS link (never Alert Level 0) when volcano scrape fails with empty cache', async () => {
    const res = await handleRequest('/api/v1/volcano', mockEnvPhivolcsDown);
    const body = await res.json();
    expect(body.status).toBe('unavailable');
    expect(body.data.alertLevel).toBeNull();
    expect(body.sourceUrl).toContain('phivolcs.dost.gov.ph');
  });

  it('serves stale KV cache when all upstream quake sources fail', async () => {
    const res = await handleRequest('/api/v1/quakes', mockEnvAllDownWithStaleKv);
    const body = await res.json();
    expect(body.status).toBe('stale');
    expect(body.data.length).toBeGreaterThan(0);
  });

  it('returns clean unavailable envelope for /api/v1/thermal when NASA_FIRMS_KEY is unset locally', async () => {
    const res = await handleRequest('/api/v1/thermal', mockEnvNoFirmsKey);
    const body = await res.json();
    expect(body.status).toBe('unavailable');
    expect(body.warning).toMatch(/NASA_FIRMS_KEY/i);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npm test --workspace=@lantaw/osint-proxy`
Expected: FAIL because feed modules do not exist yet.

- [ ] **Step 4: Implement `cache.ts`, feed fetchers (`quakes.ts`, `weather.ts`, `thermal.ts`, `volcano.ts`), and `index.ts`**

- `quakes.ts`: Fetches PHIVOLCS latest earthquake bulletin HTML + USGS FDSNWS GeoJSON (`latitude=9.17&longitude=124.72&maxradiuskm=300`), parses & filters within 300 km, deduplicates events within 2 min & 25 km, falls back to USGS (`status: 'fallback'`) if PHIVOLCS fails, or stale KV (`status: 'stale'`) if both fail.
- `weather.ts`: Queries Open-Meteo across a 5×5 coordinate grid over Camiguin (`124.62–124.80°E, 9.09–9.26°N`) for precipitation, wind speed/direction, temperature, and surface pressure (no API key needed).
- `thermal.ts`: Queries NASA FIRMS VIIRS area API for `124.55,9.02,124.90,9.35` when `env.NASA_FIRMS_KEY` is present; returns `status: 'unavailable'` with setup note when unset.
- `volcano.ts`: Scrapes PHIVOLCS volcano bulletin for Mt. Hibok-Hibok alert level; on HTTP/parse error with empty cache, returns `{ status: 'unavailable', data: { volcano: 'Mt. Hibok-Hibok', alertLevel: null, label: 'Status unavailable — verify on PHIVOLCS' } }`. Never synthesizes Alert Level 0 on error.

- [ ] **Step 5: Run tests and TypeScript check**

Run: `npm test --workspace=@lantaw/osint-proxy && npx tsc -p workers/osint-proxy/tsconfig.json --noEmit`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add workers/osint-proxy
git commit -m "feat(worker): add Cloudflare edge telemetry proxy with PHIVOLCS/USGS fallback and KV cache"
```

---

### Task 5: Desktop 3D MapLibre App Foundation & OSIRIS Obsidian/Gold HUD Shell (`apps/web`)

**Files:**
- Create: `apps/web/package.json`
- Create: `apps/web/tsconfig.json`
- Create: `apps/web/vite.config.ts`
- Create: `apps/web/index.html`
- Create: `apps/web/src/styles/index.css`
- Create: `apps/web/src/lib/urlState.ts`
- Create: `apps/web/src/lib/dataLoader.ts`
- Create: `apps/web/src/lib/mapStyles.ts`
- Create: `apps/web/src/state/useTwinStore.ts`
- Create: `apps/web/src/components/MapViewport.tsx`
- Create: `apps/web/src/components/TopHudBar.tsx`
- Create: `apps/web/src/components/LeftLayerRail.tsx`
- Create: `apps/web/src/components/RightToolDock.tsx`
- Create: `apps/web/src/components/BottomHud.tsx`
- Create: `apps/web/src/App.tsx`
- Create: `apps/web/src/main.tsx`
- Test: `apps/web/tests/urlState.test.ts`

**Interfaces:**
- Consumes: `@lantaw/core` (`CAMIGUIN_BBOX`, `FLY_TO_PRESETS`, `findBarangayAtPoint`, types).
- Produces:
  - `parseUrlState(search: string): PartialTwinUrlState` and `serializeUrlState(state: PartialTwinUrlState): string`
  - `useTwinStore()` React context/store exposing active layers, basemap (`'night' | 'sat' | 'civic'`), projection mode (`'3d' | '2d'`), terrain exaggeration, active right drawer (`'search' | 'pin' | 'alerts' | 'route' | 'surge' | 'history' | 'info' | null`), selected point/barangay, cursor telemetry (`lat`, `lng`, `barangay`, `municipality`, `elevationM`, `zoom`), and map controller ref (`flyTo`, `resetIslandView`, `zoomIn`, `zoomOut`, `panBy`).
  - Full-bleed MapLibre GL JS v6 viewport wrapped by the OSIRIS-inspired obsidian/gold HUD (`#04040a`, `#080a14e0`, `#d4af37`, `#00e5ff`, `JetBrains Mono` + `Inter`).

- [ ] **Step 1: Scaffold `apps/web` (Vite + React 19 + Tailwind CSS 4 + MapLibre GL JS v6 + `pmtiles` + `lucide-react`)**

Configure `vite.config.ts` with dev proxy `/api/v1` -> `http://127.0.0.1:8787` (wrangler dev) and clean local dev fallback so the UI boots smoothly even when wrangler isn't running. Load `JetBrains Mono` and `Inter` in `index.html`, and define CSS design tokens (`--bg-void: #04040a`, `--glass: rgba(8,10,20,0.88)`, `--gold: #d4af37`, `--cyan: #00e5ff`, `--border-gold: rgba(212,175,55,0.18)`) in `src/styles/index.css`.

- [ ] **Step 2: Write failing tests in `apps/web/tests/urlState.test.ts` (pins Review Focus #5)**

```ts
describe('URL state sanitization', () => {
  it('parses valid lat, lng, layers, basemap, and 3d/2d mode', () => {
    const parsed = parseUrlState('?lat=9.2504&lng=124.7219&layers=flood,volcanic&basemap=sat&view=3d');
    expect(parsed.pin).toEqual({ lat: 9.2504, lng: 124.7219 });
    expect(parsed.layers).toEqual(['flood', 'volcanic']);
    expect(parsed.basemap).toBe('sat');
    expect(parsed.viewMode).toBe('3d');
  });

  it('drops malformed/out-of-bounds coordinates and unknown layer IDs safely', () => {
    const parsed = parseUrlState('?lat=abc&lng=999&layers=unknown,flood&basemap=evil');
    expect(parsed.pin).toBeNull();
    expect(parsed.layers).toEqual(['flood']);
    expect(parsed.basemap).toBe('night');
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npm test --workspace=@lantaw/web`
Expected: FAIL (`urlState.ts` not found).

- [ ] **Step 4: Implement `urlState.ts`, `dataLoader.ts`, `mapStyles.ts`, `useTwinStore.ts`, and HUD shell components**

- Register `pmtiles` protocol on MapLibre; load local `camiguin-terrain.pmtiles` when present or gracefully fall back to Mapterhorn remote `pmtiles://` / flat hillshade offline without crashing.
- Build `NIGHT` (pitch-black obsidian vector), `SAT` (ESRI World Imagery with attribution), and `CIVIC` (clean light civic) basemaps.
- Implement smooth intro fly-in animation onto Camiguin Island (`pitch: 52`, `bearing: -18`, `zoom: 11.4`), plus `3D|2D` pitch toggle and `R` reset view.
- Wire **TopHudBar** (gold Camiguin emblem, title, live `PHT` clock, `STATUS`, active layer count, Hibok-Hibok badge, weather pill), **LeftLayerRail** (6 category icons with cyan active-count badges + floating glass flyouts with `ALL/NONE` + opacity slider), **RightToolDock** (7 icon buttons with hover monospace labels), and **BottomHud** (`3D|2D`, `NIGHT|SAT|CIVIC`, scale bar, `+ / -` & `< ^ > v` nav pad, live `CURSOR · BARANGAY · ELEV · ZOOM` strip, and slim ticker frame).

- [ ] **Step 5: Run tests and verify TypeScript + Vite build**

Run: `npm test --workspace=@lantaw/web && npm run build --workspace=@lantaw/web`
Expected: PASS and clean Vite production bundle.

- [ ] **Step 6: Commit**

```bash
git add apps/web package-lock.json
git commit -m "feat(web): build MapLibre 3D Camiguin viewport and OSIRIS-inspired obsidian/gold HUD shell"
```

---

### Task 6: Official Hazard Layers, Spotlight Search (`Ctrl+F`) & Pin/Barangay Risk Inspector (`apps/web`)

**Files:**
- Create: `apps/web/src/components/SpotlightSearch.tsx`
- Create: `apps/web/src/components/drawers/RiskInspectorDrawer.tsx`
- Modify: `apps/web/src/components/MapViewport.tsx`
- Modify: `apps/web/src/App.tsx`
- Test: `apps/web/tests/searchAndRisk.test.ts`

**Interfaces:**
- Consumes: `@lantaw/core` (`evaluatePointRisk`, `evaluateAreaRisk`, `FLY_TO_PRESETS`), `useTwinStore`, `MapViewport` map controller.
- Produces:
  - `SpotlightSearch` modal (`Ctrl+F`) supporting keyboard navigation (`↑↓`, `Enter`, `Esc`), `"Use My Location"` geolocation trigger, quick preset chips (5 municipalities, Mt. Hibok-Hibok, Sunken Cemetery, 3 ports, airport), live filtering of all Camiguin barangays & OSM facilities, and `lat, lng` coordinate jump.
  - `RiskInspectorDrawer` rendering both **Point Mode** (glowing gold targeting ring on map, elevation/slope, distance to Hibok-Hibok, plain-English hazard cards distinguishing `present` / `clear` / `unavailable`, nearest hospital/refuge with `osm_unverified` disclaimer, **"Find Safe Route"** button, **"Copy Share Link"**) and **Barangay / Municipality Area Overview Mode** (boundary highlight + full area hazard summary + prompt to click exact home).

- [ ] **Step 1: Write failing unit tests in `apps/web/tests/searchAndRisk.test.ts`**

Test Spotlight search filtering (municipality name, barangay name, `"9.2504, 124.7219"` coordinate parsing, out-of-bounds coordinate rejection) and Risk Inspector state transitions (selecting barangay -> Area mode; clicking map -> Point mode with URL update).

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test --workspace=@lantaw/web`
Expected: FAIL.

- [ ] **Step 3: Render draped hazard, boundary, and POI layers in `MapViewport.tsx` and build `SpotlightSearch.tsx` + `RiskInspectorDrawer.tsx`**

- Add MapLibre vector/GeoJSON layers for Flood (5/25/100-yr), Landslide, Storm Surge (Adv 1–4), Volcanic (Lava, Pyroclastic, Lahar, Tephra), Barangay Boundaries, and OSM Facilities with calm, high-contrast colors against `NIGHT`, `SAT`, and `CIVIC` basemaps.
- Add animated gold targeting ring marker on the clicked pin and highlighted outline on selected barangay/municipality.
- Wire `Ctrl+F` globally to open `SpotlightSearch`, and map click to run `evaluatePointRisk` (reading `map.queryTerrainElevation(lngLat)` when terrain is loaded) and open `RiskInspectorDrawer`.

- [ ] **Step 4: Run tests and production build**

Run: `npm test --workspace=@lantaw/web && npm run build --workspace=@lantaw/web`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web
git commit -m "feat(web): add draped hazard layers, Spotlight search, and Pin/Barangay Risk Inspector"
```

---

### Task 7: Live Self-Running Telemetry, Collapsible Alerts Drawer (`I`) & Bottom Live Ticker (`apps/web`)

**Files:**
- Create: `apps/web/src/hooks/useTelemetryFeeds.ts`
- Create: `apps/web/src/components/drawers/LiveAlertsDrawer.tsx`
- Modify: `apps/web/src/components/MapViewport.tsx`
- Modify: `apps/web/src/components/TopHudBar.tsx`
- Modify: `apps/web/src/components/BottomHud.tsx`
- Modify: `apps/web/src/App.tsx`
- Test: `apps/web/tests/telemetryHud.test.ts`

**Interfaces:**
- Consumes: `workers/osint-proxy` `/api/v1/{quakes,weather,thermal,volcano}`, `@lantaw/core` (`TelemetryEnvelope`, `QuakeItem`, `WeatherGridData`, `ThermalHotspot`, `VolcanoStatus`).
- Produces:
  - `useTelemetryFeeds()` polling hook (respecting feed cadences, handling offline/dev fallback gracefully, exposing feed health & last-sync timestamps).
  - Pulsing 3D-compatible seismic epicenter rings scaled by magnitude/depth, weather rainfall/wind overlay, and thermal hotspot markers on `MapViewport`.
  - `LiveAlertsDrawer` (`I` hotkey) with collapsible slim-bar mode, category tabs (`ALL | QUAKE | WEATHER | FIRE`), source attribution links, quiet-island `"All Clear"` baseline state, and click-to-fly-to-epicenter.
  - Populated bottom marquee ticker displaying live regional quakes, Camiguin weather/wind summary, and Hibok-Hibok alert badge status.

- [ ] **Step 1: Write failing tests in `apps/web/tests/telemetryHud.test.ts`**

Verify:
- When `/api/v1/volcano` returns `status: 'unavailable'`, the formatted Hibok-Hibok badge text explicitly displays `"STATUS UNAVAILABLE"` (never `"ALERT LEVEL 0"` or `"NORMAL"`).
- When `quakes` and `thermal` arrays are empty with `status: 'live'`, the quiet-island summary renders `"ALL CLEAR"` with timestamp rather than an empty/error state.
- Ticker builder formats quakes, weather, and unavailable feeds cleanly.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test --workspace=@lantaw/web`
Expected: FAIL.

- [ ] **Step 3: Implement `useTelemetryFeeds.ts`, `LiveAlertsDrawer.tsx`, map telemetry layers, TopHudBar badges, and BottomHud marquee**

- Poll `/api/v1/quakes` (3 min), `/api/v1/weather` (15 min), `/api/v1/thermal` (30 min), `/api/v1/volcano` (30 min); if local Worker isn't running during pure frontend dev, gracefully fall back to direct USGS + Open-Meteo client fetch while marking volcano/thermal clearly as `"Local proxy offline — start wrangler dev"` so the app still looks alive in local dev.
- Render pulsing orange/red concentric seismic rings + magnitude labels on `MapViewport`, plus subtle wind vector arrows/rain intensity heatmap when toggled.

- [ ] **Step 4: Run tests and production build**

Run: `npm test --workspace=@lantaw/web && npm run build --workspace=@lantaw/web`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web
git commit -m "feat(web): wire live seismic/weather/thermal telemetry, Alerts drawer, and bottom ticker"
```

---

### Task 8: Interactive 3D Simulators (`ROUTE`, `SURGE`), Island History (`HISTORY`) & Sources Drawer (`INFO`)

**Files:**
- Create: `apps/web/src/components/drawers/RouteDrawer.tsx`
- Create: `apps/web/src/components/drawers/SurgeDrawer.tsx`
- Create: `apps/web/src/components/drawers/HistoryDrawer.tsx`
- Create: `apps/web/src/components/drawers/InfoDrawer.tsx`
- Modify: `apps/web/src/components/MapViewport.tsx`
- Modify: `apps/web/src/App.tsx`
- Test: `apps/web/tests/simulators.test.ts`

**Interfaces:**
- Consumes: `@lantaw/core` (`buildRoadGraph`, `findEvacuationRoute`), `useTwinStore`, `camiguin-roads.geojson`, `camiguin-history.geojson`, `dataset-manifest.json`.
- Produces:
  - `RouteDrawer`: Interactive evacuation routing from pinned point to nearest refuge/hospital; road-click mode on `MapViewport` to toggle red blocked circumferential/barangay segments; removable blocked-segment chips; hazard-crossed warnings; `Prefer hazard-free shelters & routes` toggle; clear unreachable warning when island ring road is severed.
  - `SurgeDrawer`: `0m – 6m` (0.5m step) interactive translucent 3D coastal water-plane slider in MapLibre + permanent accuracy banner explaining 30m DEM illustration vs. official UP NOAH storm-surge zones (with 1-click toggle to overlay UP NOAH Storm Surge Adv 1–4).
  - `HistoryDrawer`: `PRESENT | 1951 HIBOK-HIBOK | 1871 OLD VULCAN` timeline scrubber activating historical 3D map overlays, camera fly-to focus, and plain-English historical cards marked `"Illustrative historical zone"`.
  - `InfoDrawer`: Agency attributions (DOST-PHIVOLCS, UP NOAH, MGB, USGS, Open-Meteo, NASA FIRMS, OpenStreetMap, Mapterhorn, Protomaps), dataset manifest availability table, and Camiguin PDRRMO/MDRRMO official-advisory disclaimer.

- [ ] **Step 1: Write failing tests in `apps/web/tests/simulators.test.ts`**

Verify:
- Surge slider clamps strictly to `[0, 6]` meters and always carries the 30m-DEM illustrative disclaimer text.
- History scrubber switches cleanly between `'present'`, `'1951'`, and `'1871'` and surfaces the illustrative verification notice.
- Route state toggles `blockedEdgeIds` idempotently and clears all blocks cleanly.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test --workspace=@lantaw/web`
Expected: FAIL.

- [ ] **Step 3: Implement `RouteDrawer`, `SurgeDrawer`, `HistoryDrawer`, `InfoDrawer`, and MapLibre interactive overlays**

- In `MapViewport.tsx`:
  - Render clickable road-graph layer when `ROUTE` drawer is open (hover highlight in cyan, blocked segments in pulsing crimson, active route line in bright gold with destination halo).
  - Render translucent cyan-blue 3D water plane (`fill-extrusion` / custom WebGL elevation plane at `surgeMeters` above sea level) clipped to Camiguin's coastal buffer when `surgeMeters > 0`.
  - Render `1951` pyroclastic/eruption zone and `1871` Old Vulcan / Sunken Cemetery subsidence polygons with subtle glowing outlines when selected in `HISTORY`.

- [ ] **Step 4: Run tests and production build**

Run: `npm test --workspace=@lantaw/web && npm run build --workspace=@lantaw/web`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web
git commit -m "feat(web): add blocked-road evacuation router, 0-6m storm surge visual, 1951/1871 history, and info drawer"
```

---

### Task 9: Reproducible Offline GIS Extraction Pipeline (`scripts/gis-pipeline`)

**Files:**
- Create: `scripts/gis-pipeline/extract-camiguin.mjs`
- Create: `scripts/gis-pipeline/verify-assets.mjs`
- Create: `scripts/gis-pipeline/README.md`
- Test: `packages/core/tests/pipelineVerify.test.ts`

**Interfaces:**
- Consumes: Camiguin bbox (`124.55,9.02,124.90,9.35`), external CLI tools (`pmtiles`, `ogr2ogr`, `tippecanoe`) when invoked by the user, plus OSM Overpass API & BetterGovPH UP NOAH mirror URLs.
- Produces:
  - `node scripts/gis-pipeline/extract-camiguin.mjs --step=<all|terrain|base|osm|noah|volcanic>` — extracts & normalizes real Camiguin datasets into `apps/web/public/data/` conforming to `@lantaw/core` schemas and updates `dataset-manifest.json`.
  - `node scripts/gis-pipeline/verify-assets.mjs` — validates every generated file in `apps/web/public/data/` for valid GeoJSON/PMTiles headers, Camiguin bbox bounds, required properties, and strict `<25 MiB` per-file ceiling.

- [ ] **Step 1: Write failing test in `packages/core/tests/pipelineVerify.test.ts`**

Test `verify-assets.mjs` validator helper against both valid `<25 MiB` assets (passes) and an oversized/malformed fixture (fails with exact error message).

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test --workspace=@lantaw/core`
Expected: FAIL.

- [ ] **Step 3: Implement `scripts/gis-pipeline/extract-camiguin.mjs`, `verify-assets.mjs`, and `README.md`**

- `extract-camiguin.mjs`:
  - `terrain`: runs `pmtiles extract --bbox=124.55,9.02,124.90,9.35 https://download.mapterhorn.com/planet.pmtiles apps/web/public/data/camiguin-terrain.pmtiles`.
  - `base`: runs `pmtiles extract` on Protomaps build URL (configurable via `--protomaps-url`).
  - `osm`: queries Overpass API for Camiguin hospitals, schools, barangay halls, ports, airport, and routable highways, normalizing into `camiguin-poi.geojson` (`verification_status: 'osm_unverified'`) and `camiguin-roads.geojson`.
  - `noah` & `volcanic`: documents and automates `ogr2ogr` clipping/normalization + `tippecanoe` packing of BetterGovPH UP NOAH shapefiles/PMTiles and PHIVOLCS Hibok-Hibok `.kmz` into `camiguin-hazards.pmtiles` + simplified `camiguin-hazards-query.geojson`.
- `verify-assets.mjs`: checks every file `< 25 * 1024 * 1024` bytes and validates manifest consistency.
- `README.md`: step-by-step instructions for installing `pmtiles`/`gdal`/`tippecanoe`, refreshing quarterly data, swapping in official PDRRMO/MDRRMO evacuation lists, and manually deploying to Cloudflare Pages + Workers.

- [ ] **Step 4: Run tests and execute `node scripts/gis-pipeline/verify-assets.mjs` against bundled dev fixtures**

Run: `npm test --workspace=@lantaw/core && node scripts/gis-pipeline/verify-assets.mjs`
Expected: PASS, every asset validated and well under 25 MiB.

- [ ] **Step 5: Commit**

```bash
git add scripts/gis-pipeline packages/core/tests/pipelineVerify.test.ts
git commit -m "feat(gis): add reproducible Camiguin GIS extraction pipeline and 25 MiB asset verifier"
```

---

### Task 10: Keyboard Shortcuts Modal (`?`), Whole-Workspace Verification & Local/Deploy Runbook

**Files:**
- Create: `apps/web/src/components/ShortcutsModal.tsx`
- Modify: `apps/web/src/App.tsx`
- Create: `README.md`

**Interfaces:**
- Consumes: All workspace packages (`@lantaw/core`, `@lantaw/osint-proxy`, `@lantaw/web`).
- Produces:
  - Global keyboard shortcut handler (`Ctrl+F` Search, `I` Live Alerts, `R` Reset Island View, `F` Fullscreen, `Esc` Close Drawer/Modal, `?` Shortcuts Modal) ignoring keypresses while typing in an input.
  - Root `README.md` with exact local run commands (`npm run dev`, `npm run dev:worker`, `npm test`, `npm run build`) and step-by-step manual Cloudflare Pages + Worker deployment guide.

- [ ] **Step 1: Add `ShortcutsModal.tsx` and wire global keyboard shortcuts in `App.tsx`**

Ensure shortcuts never hijack typing inside `<input>` or `<textarea>`, and `Esc` cleanly closes open modals/flyouts/drawers.

- [ ] **Step 2: Add root npm scripts and write root `README.md`**

Root `package.json` scripts:
- `"dev": "npm run dev --workspace=@lantaw/web"`
- `"dev:worker": "npm run dev --workspace=@lantaw/osint-proxy"`
- `"test": "npm test --workspaces"`
- `"build": "npm run build --workspaces --if-present"`
- `"verify:assets": "node scripts/gis-pipeline/verify-assets.mjs"`

- [ ] **Step 3: Run full verification suite across all workspaces**

Run: `npm test && npm run build && npm run verify:assets`
Expected: All unit tests across `@lantaw/core`, `@lantaw/osint-proxy`, and `@lantaw/web` pass; TypeScript compiles cleanly; Vite production bundle builds cleanly; asset verifier passes.

- [ ] **Step 4: Live local browser smoke check**

Start Vite dev server locally, verify desktop rendering (`1280×720`) with zero console/page errors, confirm full-bleed 3D canvas, Top HUD, Left Rail flyout, Right Dock drawers (`Ctrl+F` Spotlight, Pin Risk Card, Route Detour, Surge 0–6m, History 1951/1871, Alerts), and `?` shortcuts modal work smoothly.

- [ ] **Step 5: Final commit**

```bash
git add README.md package.json apps/web
git commit -m "feat: add keyboard shortcuts modal, root runbook, and verify end-to-end build"
```
