# LANTAW — Local Alert, Navigation, Terrain & Awareness Watch

> **LANTAW** *(Bisaya: "to look out and watch over")* is a **3D Hazard & Disaster Awareness Map** built for **Camiguin Island, Philippines**.

LANTAW brings together official Philippine hazard references (**UP NOAH**, **DOST-PHIVOLCS**, **DOST-PAGASA**, **PSA/PSGC**), real **OpenStreetMap** Camiguin roads, buildings, streets, and facilities, live weather/seismic/typhoon feeds, smart evacuation routing, 3D terrain profiling, and bilingual **English / Bisaya (`EN | CEB`)** community guidance inside a high-contrast obsidian-and-gold 3D command interface.

> **Verification notice:** LANTAW is an informational situational awareness tool. Model-derived weather/sea guidance, development fixtures, and OSM-derived facilities are **not** official government warnings. Always verify active alerts, danger zones, ferry suspensions, and evacuation orders directly with **DOST-PHIVOLCS**, **DOST-PAGASA**, **PCG Northern Mindanao**, and **Camiguin PDRRMO / MDRRMO**.

---

## Key Capabilities

- **3D Orbital Intro & Volcanic Terrain:** Globe-to-island spin and descent into Camiguin's 3D terrain mesh (`NIGHT` / `SAT` / `CIVIC` basemaps, `3D` / `2D`, adjustable vertical exaggeration, 360° island orbit).
- **Complete Camiguin Coverage:** Official PSA/PSGC boundaries for all **5 municipalities** and **58 barangays**, **Mantigue Island** & **White Island**, **159 OSM street segments** (41 street names), **510 named local places**, **13,864 lazy-loaded 3D buildings**, and **77 facilities & lifelines**.
- **Multi-Hazard Inspector & Place Photos:** Click any point, street, or barangay to view its 4-hazard exposure matrix (Volcanic, Landslide, Flood, Storm Surge), DEM elevation & 4-point terrain slope, distance to Mt. Hibok-Hibok, curated Wikimedia Commons photos, and shareable **PNG / Printable** household risk cards.
- **Live Telemetry & DOST-PAGASA Scales:**
  - **Volcano Watch:** Mt. Hibok-Hibok Alert Level (DOST-PHIVOLCS / WOVODAT) + 4 km PDZ & 6 km reference rings.
  - **PAGASA-Scale Rain & Wind:** 48-hour Rain Monitor across 7 stations (5 LGUs + Mantigue + White Island), RainViewer Doppler radar loop, animated PAGASA-scale wind streamlines (`AMIHAN`, `HABAGAT`, `EASTERLIES`, TCWS velocity bands), and Benoni–Balingoan marine sea-state model.
  - **Typhoon & PAR Watch:** Live Western Pacific tropical cyclone tracking (GDACS) plotted against the official **Philippine Area of Responsibility (PAR)** boundary.
  - **Seismic & Thermal:** Regional earthquakes (DOST-PHIVOLCS + USGS within 300 km) and optional NASA FIRMS VIIRS thermal hotspots.
- **Smarter Evacuation Routing:** Custom destination selector (Auto nearest refuge, Saved Places, Hospitals, Ports/Airport, Schools/Barangay Halls), top-3 alternative refuge comparison, interactive roadblock simulation, road corridor steps, and 1-click **Google Maps** navigation handoff.
- **Field & Awareness Tools:**
  - **3D Terrain Measure Tool:** Click 2+ points (or load *Hubangon Valley → Coast* / *Mt. Hibok-Hibok → Mambajao*) for ground distance, bearing, ascent/descent, max slope, and SVG elevation profile.
  - **Hybrid Street View:** 3D ground-level camera + 8-point compass + Google Street View integration.
  - **Island History:** Illustrative historical overlays for the **1871 Old Vulcan eruption**, **1951 Mt. Hibok-Hibok eruption**, and **2001 Hubangon flash flood (TS Nanang)**.
  - **Offline PWA (`v2`):** Installable app (`manifest.webmanifest`, service worker caching all island datasets) + bilingual `EN | CEB` awareness briefing ticker.

---

## Monorepo Layout

| Path | Workspace | Purpose |
| --- | --- | --- |
| `packages/core` | `@lantaw/core` | Zero-DOM TypeScript domain logic: Camiguin bounds, PAR geometry, PAGASA rain/wind scales, EN/CEB risk translator, hazard queries, and binary-heap evacuation router (`@turf/*`). |
| `apps/web` | `@lantaw/web` | React 19 + Vite + Tailwind + MapLibre GL 3D web app & PWA (`dist/`). |
| `workers/osint-proxy` | `@lantaw/osint-proxy` | Standard Fetch telemetry proxy aggregating DOST-PHIVOLCS, USGS, Open-Meteo weather/marine, GDACS cyclones, and optional NASA FIRMS under `/api/v1/*`. |
| `api/v1/[feed].ts` | — | Vercel Web Standard Serverless Function exposing `@lantaw/osint-proxy` directly on Vercel with CDN `s-maxage` caching. |
| `scripts/gis-pipeline` | — | Node.js ESM pipeline to extract, normalize, and verify Camiguin PSA/PSGC boundaries, OSM roads/buildings/places/POIs, and `.geojson` / `.pmtiles` assets. |
| `.github/workflows` | — | Optional scheduled (`*/30 * * * *`) PHIVOLCS-to-KV backup ingestor (`sync-phivolcs-kv.yml`). |

---

## Quick Local Start

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Vite automatically serves `/api/v1/*` in-process via `@lantaw/osint-proxy`, so live telemetry works immediately with a single command (no second terminal required).

To run the Cloudflare Wrangler Worker separately instead:

```bash
npm run dev:worker
```

### Verification Commands

```bash
npm test               # Run Vitest suites across @lantaw/core, @lantaw/web, and @lantaw/osint-proxy
npm run typecheck      # Type-check all workspaces with tsc --noEmit
npm run build          # Type-check and build production web bundle (apps/web/dist)
npm run verify:assets  # Validate <25 MiB ceiling, CAMIGUIN_BBOX bounds, and manifest integrity
```

### Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Ctrl+F` / `Cmd+F` | Open Spotlight Search (barangays, streets, places, shelters, coordinates) |
| `I` | Toggle Live Alerts & Typhoon/PAR drawer |
| `R` | Reset camera to Camiguin Island home view |
| `F` | Toggle fullscreen mode |
| `?` | Open/close Keyboard Shortcuts modal |
| `Esc` | Dismiss active modal or right-side drawer |

---

## Deployment

### Option 1: Vercel (Recommended — Web App + Live `/api/v1/*` Serverless API)

LANTAW ships with `vercel.json` and Vercel Web Standard Serverless Functions (`api/v1/[feed].ts`), so importing the GitHub repo in Vercel deploys both the 3D frontend and all live `/api/v1/*` telemetry feeds automatically:

1. Import `ryansalon/LANTAW` in Vercel.
2. Leave **Root Directory** at repo root (`.`) — *or* `apps/web` (both are preconfigured).
3. Optional Environment Variables (the app works out of the box without them):
   - `NASA_FIRMS_KEY` — enables live NASA FIRMS VIIRS thermal hotspots.
   - `VITE_GOOGLE_MAPS_API_KEY` — enables inline Google Street View embed inside the Street View drawer.
   - `VITE_ASSET_BASE_URL` — defaults to `/data` (point to R2/CDN only if hosting external archives).
   - `VITE_API_BASE_URL` — defaults to `/api/v1`.

### Option 2: Cloudflare Pages + Workers + KV

1. **Cloudflare Pages:** Run `npm run verify:assets`, `npm test`, and `npm run build`, then deploy `apps/web/dist`:
   ```bash
   npx wrangler pages deploy apps/web/dist --project-name=lantaw
   ```
2. **Cloudflare Worker (`@lantaw/osint-proxy`):** Create KV namespace `TELEMETRY_CACHE`, update `workers/osint-proxy/wrangler.toml`, optionally set `NASA_FIRMS_KEY`, and deploy:
   ```bash
   npx wrangler kv namespace create TELEMETRY_CACHE
   npx wrangler deploy --config workers/osint-proxy/wrangler.toml
   ```

---

## Updating Camiguin GIS & PDRRMO Data

`apps/web/public/data/` ships with real PSA/PSGC 58-barangay boundaries, real OSM roads, 13,864 building footprints, 159 street segments, 510 named places, and 77 POIs (`osm_unverified`). See [scripts/gis-pipeline/README.md](scripts/gis-pipeline/README.md) to refresh OSM/PSA extracts or swap in verified `official_mdrrmo` evacuation centers. After any data update, run `npm run verify:assets` and `npm test`.
