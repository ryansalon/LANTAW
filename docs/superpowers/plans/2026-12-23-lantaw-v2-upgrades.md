# LANTAW v2 — Full Resident & Real-Data Upgrade Plan

> **For agentic workers:** Execute task-by-task via subagent-driven development with fresh implementer + reviewer per task, then final whole-branch review.

**Goal:** Upgrade LANTAW from v1 dev-fixture MVP into a full-scale, bilingual (`EN | CEB`), DEM-slope & elevation-aware, marine-lifeline-enabled, shareable-PNG, offline-PWA + mobile-responsive Camiguin Digital Twin powered by real PSA 58-barangay boundaries and real Camiguin OSM road/facility data.

**Branch:** `feat/lantaw-v2` (branched from `main` @ `002f101`)

## Global Constraints (Unchanged + Extended)
- **Zero React/DOM/Node deps in `packages/core/src/`** (mobile/app-reusable core).
- **Single 3D engine:** MapLibre GL JS + `pmtiles` only.
- **Asset cap:** Every static file in `apps/web/public/data/` strictly `< 25 MiB` and validated inside `CAMIGUIN_BBOX`.
- **Safety & honesty:** Never fake Alert Level 0, never label unavailable datasets as clear, never present OSM POIs / 1951–1871 overlays / 30m DEM surge as official PDRRMO/engineering surveys, always redact secrets (`NASA_FIRMS_KEY`, `CF_API_TOKEN`), sanitize all external URLs to `http:`/`https:`.
- **Zero new heavy runtime npm dependencies** unless strictly needed (use native Canvas2D for PNG Risk Card export and native Service Worker for PWA offline caching).

## Tasks
- **V2-1:** Binary min-heap Dijkstra router (`O((V+E) log V)`), hoisted shared route calculation in `useTwinStore`, and `lang: 'en' | 'ceb'` URL/store plumbing.
- **V2-2:** Bilingual English / Cebuano-Bisaya (`EN | CEB`) hazard translator (`@lantaw/core`) and `TopHudBar` + drawer UI localization.
- **V2-3:** Real 4-point DEM slope calculation (`±30m` `queryTerrainElevation`), multi-band coastal surge contours, 300 km quake fly-to bounds fix, and MapLibre error/1024px HUD polish.
- **V2-4:** Island Lifelines & Sea-State Monitor (`/api/v1/marine` via Open-Meteo Marine API for Benoni, Balbagon, Guinsiliban ports + PCG/CAMELCO links) and scheduled GitHub Actions PHIVOLCS-to-KV backup workflow.
- **V2-5:** Printable & Canvas2D PNG Household Risk Card export, Offline PWA (`manifest.webmanifest`, SVG icons, Service Worker precaching `/data/*`), and responsive `<768px` mobile bottom-sheet layout.
- **V2-6:** Pull real Camiguin PSA 58-barangay boundaries + real OSM Overpass road network & facilities (with `<25 MiB` verification) + optional live BetterGovPH UP NOAH PMTiles overlay toggle + full verification & review.
