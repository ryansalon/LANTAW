# LANTAW · Camiguin Island Awareness Twin

**LANTAW** is a 3D hazard and situational awareness digital twin for **Camiguin Island, Philippines**. It combines official PSA/PSGC 58-barangay boundaries, real OpenStreetMap Camiguin roads & facilities, volcanic/flood/landslide/storm-surge overlays, live seismic/weather/marine/thermal feeds, interactive evacuation routing, coastal surge scenarios, bilingual **English / Bisaya (`EN | CEB`)** risk explanations, shareable PNG/Print household risk cards, and offline PWA caching in an OSIRIS-inspired obsidian/gold/cyan interface.

> **Verification notice:** LANTAW is an informational situational awareness tool. Bundled development fixtures and OSM-derived facilities are **not** official advisories. Always confirm active alerts, danger zones, and evacuation orders directly with DOST-PHIVOLCS, UP NOAH, PAGASA, and your local MDRRMO/PDRRMO.

---

## Monorepo Layout

| Path | Workspace | Purpose |
| --- | --- | --- |
| `packages/core` | `@lantaw/core` | Shared zero-DOM types, Camiguin bounds & presets, English/Cebuano risk translator, hazard queries, and binary-heap road-graph evacuation routing (`@turf/*`). |
| `apps/web` | `@lantaw/web` | React 19 + Vite + Tailwind + MapLibre GL 3D HUD (`NIGHT`/`SAT`/`CIVIC` basemaps, `EN | CEB` toggle, Spotlight search, 4-point DEM slope, PNG/Print risk card, offline PWA & mobile bottom-sheet UI). |
| `workers/osint-proxy` | `@lantaw/osint-proxy` | Cloudflare Worker + KV proxy aggregating DOST-PHIVOLCS, USGS, Open-Meteo weather & marine sea-state (`/api/v1/marine`), and optional NASA FIRMS feeds under `/api/v1/*`. |
| `scripts/gis-pipeline` | — | Dependency-free Node.js ESM pipeline to extract, normalize, and verify Camiguin PSA/PSGC boundaries, OSM roads/POIs, and `.geojson` / `.pmtiles` assets. |
| `.github/workflows` | — | Optional scheduled (`*/30 * * * *`) PHIVOLCS-to-KV backup ingestor (`sync-phivolcs-kv.yml` -> `backup:phivolcs:quakes` & `backup:phivolcs:volcano`). |

---

## Quick Local Start

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (`http://localhost:5173`). The frontend loads bundled fixtures from `apps/web/public/data/` immediately.

### Optional Live Telemetry Proxy Worker

To serve proxied `/api/v1/*` telemetry feeds (including DOST-PHIVOLCS and optional NASA FIRMS VIIRS hotspots) during local development:

1. Copy `workers/osint-proxy/.dev.vars.example` to `workers/osint-proxy/.dev.vars` (optional `NASA_FIRMS_KEY`).
2. Start the Worker alongside `npm run dev`:

```bash
npm run dev:worker
```

Vite proxies `/api/v1` to `http://127.0.0.1:8787`. Without the Worker running, dev mode falls back directly to USGS earthquakes and Open-Meteo weather while marking PHIVOLCS volcano and NASA FIRMS feeds unavailable.

### Verification Commands

```bash
npm test            # Run Vitest suites across @lantaw/core, @lantaw/osint-proxy, @lantaw/web
npm run typecheck   # Type-check all workspaces with tsc --noEmit
npm run build       # Type-check and build production web bundle (apps/web/dist)
npm run verify:assets  # Validate <25 MiB ceiling, bbox, schema, and PMTiles headers
```

### Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Ctrl+F` / `Cmd+F` | Open Spotlight Search (barangays, facilities, presets, coordinates) |
| `I` | Toggle Live Alerts drawer |
| `R` | Reset camera to Camiguin Island home view |
| `F` | Toggle fullscreen mode |
| `?` | Open/close Keyboard Shortcuts modal (also clickable in the bottom telemetry bar) |
| `Esc` | Dismiss active modal or right-side drawer |

---

## Environment Configuration (`apps/web/.env.example`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_ASSET_BASE_URL` | `/data` | Base URL for `dataset-manifest.json`, GeoJSON layers, and local `.pmtiles` terrain archives. Set to an R2 public URL to host assets externally with zero code changes. |
| `VITE_API_BASE_URL` | `/api/v1` | Base URL for the `@lantaw/osint-proxy` Worker API. |

---

## Swapping Official GIS & PDRRMO Data

`apps/web/public/data/` ships with **real PSA/PSGC 3Q 2026 boundaries** (all 5 Camiguin municipalities and all 58 barangays), **real OpenStreetMap Camiguin roads (1,214 edges) and facilities (77 POIs, `osm_unverified`)**, and bundled hazard/history overlays (`"datasetMode": "dev_fixture"`). To refresh boundaries (`--step=boundaries`), OSM roads/POIs (`--step=osm`), UP NOAH / DOST-PHIVOLCS hazard polygons, build local `.pmtiles`, or swap in verified `official_mdrrmo` evacuation centers, follow [scripts/gis-pipeline/README.md](scripts/gis-pipeline/README.md).

After any data change, run `npm run verify:assets` and `npm test`.

---

## Manual Deployment Checklist (Cloudflare)

### 1. Cloudflare Pages (No-Card, Static Assets `< 25 MiB`)
- [ ] Run `npm run verify:assets` and confirm every file in `apps/web/public/data/` is strictly under **25 MiB**.
- [ ] Run `npm test`, `npm run typecheck`, and `npm run build` (set `VITE_API_BASE_URL` to your deployed Worker URL if not routing `/api/v1` on the same domain).
- [ ] Deploy `apps/web/dist`:
  ```bash
  npx wrangler pages deploy apps/web/dist --project-name=lantaw
  ```

### 2. Cloudflare Workers + KV (`@lantaw/osint-proxy`)
- [ ] Create the KV namespace:
  ```bash
  npx wrangler kv namespace create TELEMETRY_CACHE
  ```
- [ ] Replace `REPLACE_WITH_KV_NAMESPACE_ID` in `workers/osint-proxy/wrangler.toml` with the returned namespace ID (and set `CORS_ORIGIN` to your Pages domain).
- [ ] Optional: add a NASA FIRMS `MAP_KEY` secret for live thermal hotspots:
  ```bash
  npx wrangler secret put NASA_FIRMS_KEY --config workers/osint-proxy/wrangler.toml
  ```
- [ ] Deploy the Worker:
  ```bash
  npx wrangler deploy --config workers/osint-proxy/wrangler.toml
  ```

### 3. Optional Cloudflare R2 (Only if Assets Exceed 25 MiB)
- [ ] Upload `*.pmtiles`, `*.geojson`, and `dataset-manifest.json` to an R2 bucket with CORS enabled for your app origin and `Range` header support (required for PMTiles).
- [ ] Build `@lantaw/web` with `VITE_ASSET_BASE_URL=https://<your-r2-domain>` (both GeoJSON loading and local `.pmtiles` terrain URLs read `VITE_ASSET_BASE_URL` automatically).

### 4. Optional PHIVOLCS GitHub Actions Backup (`sync-phivolcs-kv.yml`)
- [ ] If PHIVOLCS ever blocks Cloudflare Worker IPs/TLS, add repository secrets `CF_ACCOUNT_ID`, `CF_KV_NAMESPACE_ID`, and `CF_API_TOKEN` in GitHub Settings → Secrets and Variables → Actions. The workflow automatically refreshes `backup:phivolcs:quakes` and `backup:phivolcs:volcano` every 30 minutes (and safely skips with exit 0 if secrets are unset).
