# LANTAW — Camiguin 3D Hazard & Awareness Digital Twin — Design Document

**Date:** 2026-12-22
**Status:** Ready for Approval (Updated with `osirisai.live` UI/HUD Architecture)
**Scope Size:** Full Project (Desktop/Laptop Web Application + Shared Spatial Core + Offline GIS Pipeline + Deploy-Ready Edge Telemetry Proxy)

---

## 1. Intent & Why

Build an **OSIRIS-inspired 3D Hazard & Situational Awareness Digital Twin for Camiguin Island** (~238 km², Northern Mindanao, Philippines) designed primarily to **help residents living on the island understand the real natural hazards around their homes, barangays, and roads**.

Inspired visually and ergonomically by **`osirisai.live`** (full-bleed 3D MapLibre canvas, obsidian-and-gold glass HUD, compact edge icon rails with popovers and collapsible drawers, live cursor telemetry, Spotlight search, and URL-shareable views), this platform replaces global geopolitical/cyber/market feeds with **hyper-local Camiguin awareness data**: Mt. Hibok-Hibok volcanic topography, official UP NOAH & DOST-PHIVOLCS hazard zones, live PHIVOLCS/USGS seismic activity, Open-Meteo weather/wind, NASA FIRMS thermal alerts, blocked-road circumferential highway evacuation routing, and 1951/1871 island history—all presented in **calm, plain English** so everyday Camiguin residents can immediately grasp risk without decoding GIS jargon.

**Delivery sequence decided by the user:**
1. Build and settle the **laptop and desktop web experience locally first** (deploy-ready repo; user will manually deploy later).
2. Once settled, build a **mobile app version** in a subsequent project—so spatial logic, risk evaluation, routing, and live telemetry stay strictly decoupled in `packages/core` and `workers/osint-proxy` for direct reuse later.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals (v1 Desktop/Laptop Web — English Only)
1. **OSIRIS-Style Full-Bleed 3D Map Experience:**
   - Unobstructed full-viewport (`inset-0`) **MapLibre GL JS v6** 3D terrain canvas locked to Camiguin bounds (`124.55°E, 9.02°N` to `124.90°E, 9.35°N`) with adjustable vertical exaggeration (default `1.3`), smooth intro fly-in choreography, `3D | 2D` toggle, and `NIGHT (Dark Tactical default) | SAT (Satellite) | CIVIC (Clean Light)` basemap switcher.
   - **Signature Obsidian & Gold HUD Aesthetic:** Deep obsidian glass panels (`#080a14e0` with backdrop blur), hairline gold-tinted borders (`rgba(212,175,55,0.18)`), Imperial Gold (`#d4af37`) and Tactical Cyan (`#00e5ff`) accents, `JetBrains Mono` for coordinates/telemetry/badges, and `Inter` for calm, highly readable resident risk copy.
   - **URL State Sync & Power-User Ergonomics:** Active layers and selected pin (`?lat=&lng=&layers=...`) sync to the URL for instant link sharing, plus keyboard shortcuts (`Ctrl+F` Spotlight search, `R` reset island view, `I` live alerts, `F` fullscreen, `?` shortcut cheatsheet, `Esc` dismiss).
2. **Official Hazard Coverage:**
   - **UP NOAH / MGB:** Flood (5-yr, 25-yr, 100-yr), rain-induced landslides, and storm surge advisories (1–4).
   - **DOST-PHIVOLCS:** Mt. Hibok-Hibok volcanic hazards (lava flows, pyroclastic density currents, lahars, ballistic/tephra zones).
   - *(Our call — missing/overlapping policy):* Ship with all openly available official Camiguin layers without blocking launch on gated FOIA requests. Explicitly distinguish **"Not in mapped hazard zone"** from **"Official dataset unavailable — verify with MDRRMO/PHIVOLCS"**. Where UP NOAH and MGB overlap, preserve source attribution per feature, highlight the highest severity in the summary, and list every contributing agency in the breakdown.
3. **"Check My Home / Barangay" Risk Inspector (Point & Area Modes):**
   - **Point Mode (Pin Drop / "Use My Location"):** Clicking anywhere on the 3D terrain places a glowing **gold targeting ring** on the map and opens a sleek floating Risk Inspector drawer showing terrain elevation, approximate local slope, all intersecting hazard zones with plain-English takeaways, distance to Mt. Hibok-Hibok crater, nearest hospital/school/barangay hall, official source attribution, and a 1-click **"Copy Share Link"** button.
   - **Area Overview Mode (Barangay / Municipality Selection — our call):** Selecting any of Camiguin's 5 municipalities or 58 barangays via Spotlight Search (`Ctrl+F`) or quick picker evaluates the **full PSA/PSGC administrative boundary polygon** (not a single centroid) so coastal barangays never falsely show "no storm surge/flood risk", and prompts the user to click their exact house for point elevation and routing.
   - **Live Cursor Telemetry Strip:** Hovering over the island updates the bottom telemetry bar in real time with `CURSOR lat, lng`, live **`BARANGAY Name, Municipality`** (client-side point-in-polygon), terrain **`ELEV Xm`**, and `ZOOM`.
4. **Blocked-Road Evacuation Router (`ROUTE` Tool):**
   - Fast client-side A*/Dijkstra routing over Camiguin's OSM road graph from any pinned location to the nearest refuge facility or hospital, letting users click any road segment (especially along the single coastal circumferential highway) to simulate a landslide or flood blockage and immediately see alternate detours.
   - *(User's call on facility data):* Start with best-effort public/OpenStreetMap facilities (hospitals, schools, barangay halls) clearly labeled as *"Public OSM data — verify official evacuation designation with Camiguin PDRRMO/MDRRMO"*, stored in a clean swap-ready `camiguin-poi.geojson`.
   - *(Our call on "safe" routing semantics):* Default to the shortest passable road route around user-clicked road blockages while explicitly **flagging any hazard zones** crossed by the route or destination. Include a **"Prefer hazard-free shelters & routes"** toggle that ranks shelters outside active/toggled hazard zones first and penalizes high-hazard road edges, clearly warning if no completely hazard-free route exists along the single coastal ring road.
5. **Interactive Storm Surge Visual Slider (`SURGE` Tool, `0m – 6m`):** Translucent 3D water plane rising across coastal terrain to illustrate which low-lying roads and coastal areas submerge first—explicitly labeled as an approximate 30m-DEM visual paired alongside official UP NOAH storm-surge hazard polygons.
6. **Live Self-Running Situational Telemetry (Option A):** Automated edge-cached feeds with zero manual upkeep:
   - **Seismic & Volcanic Pulse:** DOST-PHIVOLCS earthquake bulletins (primary) merged/backed up with USGS FDSNWS GeoJSON within a 300 km radius of Camiguin (`9.17°N, 124.72°E`), rendered as pulsing 3D rings scaled by magnitude and depth + collapsible **Live Alerts (`I`)** drawer & bottom slim marquee ticker, alongside Mt. Hibok-Hibok's current PHIVOLCS alert level badge.
   - **Weather & Wind:** Open-Meteo 5×5 coordinate grid over Camiguin (rainfall intensity, wind speed/direction, surface pressure) + subtle animated wind visualization when toggled.
   - **Fire / Thermal Anomalies:** NASA FIRMS (VIIRS/MODIS) filtered to Camiguin's bounding box (gracefully disabled/mocked locally if no `NASA_FIRMS_KEY` is configured yet).
   - *(Our call on PHIVOLCS resilience):* Never falsely default a failed volcano alert scrape to "Alert Level 0 / Normal"—always display **"STATUS UNAVAILABLE — VERIFY ON PHIVOLCS"** with a direct link to `phivolcs.dost.gov.ph` if live fetch fails and cache is stale/empty. If PHIVOLCS blocks direct Cloudflare Worker TLS/WAF during implementation, support an optional zero-cost scheduled GitHub Actions fetcher that writes normalized JSON to KV (remaining 100% automated Option A).
7. **Historical Camiguin Scrubber (`HISTORY` Tool):** Educational 3D overlays of the **1951 Mt. Hibok-Hibok eruption** impact area and **1871 Old Vulcan / Sunken Cemetery** subsidence area.
   - *(User's call):* Start with approximate curated overlays clearly labeled *"Illustrative historical zone — verify with PHIVOLCS/PDRRMO"* in a clean swap-ready `camiguin-history.geojson`.
8. **Spotlight Search (`Ctrl+F`) & Quick Fly-To Presets:** Centered command palette + quick chips for all 5 municipalities, 58 barangays, Mt. Hibok-Hibok, Old Vulcan / Sunken Cemetery, Benoni/Balbagon/Guinsiliban ports, Camiguin Airport (`RPMH`), and coordinate jump.
9. **Reproducible Offline GIS Pipeline:** Documented CLI scripts to extract and normalize static `.pmtiles` and GeoJSON assets from open/official sources, keeping every individual static file under **25 MiB** so the app deploys cleanly to no-card Cloudflare Pages static assets or Cloudflare R2 without code changes.

### Non-Goals (Deferred Out of v1)
- **Global OSIRIS features unrelated to Camiguin resident awareness:** Global satellite orbital shells, financial/crypto markets terminal, cyber/malware/DNS/WHOIS recon suite, global conflict theaters, CCTV networks, Bluetooth World Remote, and BYOK AI chat/forecast copilot.
- **Mobile app & small-screen touch UI:** Explicitly deferred until the desktop/laptop experience is settled.
- **Bisaya / Cebuano localization:** Deferred out of v1 (English first, per user decision; risk copy in `packages/core` kept cleanly separated for future translation).
- **Live cloud provisioning & deployment:** Local setup and deploy-ready configuration first; user will manually deploy to Cloudflare later.
- **Community reporting, admin dashboard, auth, or database (PostgreSQL/PostGIS):** User selected Option A (fully self-running official data) for v1.
- **Live ADS-B flight tracking (`adsb.lol`) and maritime AIS ship feeds:** Deferred out of v1. (Static port/airport reference pins remain.)
- **3D Viewshed / Radio Line-of-Sight raycasting & full Style Studio theme editor:** Deferred out of v1 (`NIGHT | SAT | CIVIC` switching covers core visual modes cleanly).

### Anti-Goals (Failure Conditions Even If Code Works)
- **Cluttered permanent sidebars hiding the island:** Blocking the 3D Camiguin terrain behind bulky fixed panels instead of OSIRIS's sleek floating rails, popovers, and collapsible drawers.
- **Misleading hazard or safety claims:** Presenting the 30m-DEM storm-surge slider as survey-grade accuracy, reporting "No hazard" when a dataset is unavailable, defaulting a broken volcano scrape to "Normal / Alert 0", or presenting OSM schools as official PDRRMO evacuation centers without clear disclaimers.
- **Dead "war room" on calm days:** Looking broken or empty when there are 0 nearby quakes or fires; default view must showcase Camiguin's live weather, Hibok-Hibok status, 3D topography, and instant pin/barangay risk inspection with crisp `● LIVE` / `ALL CLEAR` telemetry.
- **Opaque GIS jargon:** Exposing raw shapefile codes (`Var: 3`, `LHZ_PDC`) inside resident-facing cards instead of calm, plain-English explanations.
- **UI-locked business logic:** Embedding hazard intersection, risk translation, or road-graph routing inside React components where the future mobile app cannot reuse them.

---

## 3. Constraints

- **Target Environment:** Modern desktop and laptop browsers (primary layout at `1280×720` and above; usable down to `1024px` width).
- **Operating Cost & Hosting Compatibility:** \$0/month on Cloudflare's free tier. Individual static asset files (`*.pmtiles`, `*.geojson`) must stay **under 25 MiB** each so the repo deploys cleanly to **Cloudflare Pages** with no credit card required (while also supporting an optional `VITE_ASSET_BASE_URL` pointing to Cloudflare R2 later).
- **Geographic Bounds:** Camera and static extracts scoped to Camiguin (`124.55°E, 9.02°N` to `124.90°E, 9.35°N`). Seismic queries use a 300 km radius centered at `9.17°N, 124.72°E`.
- **Attribution & Safety Disclaimer:** Every hazard layer, Risk Card, historical overlay, facility pin, and live feed must attribute its source (DOST-PHIVOLCS, UP NOAH, MGB, USGS, Open-Meteo, NASA FIRMS, OpenStreetMap) with reference year or fetch timestamp, plus a persistent `DISCLAIMER` link/notice that the platform is an awareness aid and does not replace official MDRRMO / PDRRMO / PHIVOLCS orders.
- **Zero-Friction Local Dev:** Full desktop app + local Worker proxy (`wrangler dev` or Vite dev proxy) must run out-of-the-box locally with bundled lightweight Camiguin development fixtures before or after running the full GIS pipeline, and without requiring a `NASA_FIRMS_KEY` or Cloudflare account.

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs | Verdict |
| :--- | :--- | :--- | :--- |
| **1. Static 3D Web App + Lightweight Cloudflare Edge Cache** | React + TS + Vite + MapLibre GL JS v6 serving static `.pmtiles`/GeoJSON (under 25 MiB/file for Pages or R2); tiny Cloudflare Worker + KV caches PHIVOLCS/USGS quakes, Open-Meteo weather, NASA FIRMS thermal, and Hibok-Hibok alert level. Pure TS `core/` package handles risk math & routing client-side. | \$0/mo free tier, zero cold starts, protects API keys & CORS, captures local PHIVOLCS M2–M3 tremors, runs fully locally now and deploys cleanly later, and keeps `core/` + Worker API directly reusable for the future mobile app. | **Selected** |
| **2. 100% Static Frontend Only (No Worker)** | Same React + MapLibre frontend calling browser-accessible public APIs directly (USGS + Open-Meteo). | Simplest deploy (zero Worker code), but loses PHIVOLCS local tremors (USGS misses smaller Hibok-Hibok quakes) and NASA FIRMS thermal alerts (CORS + API key). | Rejected |
| **3. React Frontend + Python FastAPI Backend** | Python FastAPI backend scraping/caching feeds and computing risk/routing server-side on Render/Fly. | Familiar Python GIS stack and easier path to PostGIS later, but free tiers suffer 30–50s cold starts, always-on servers cost money, and server-side spatial math is unnecessary for a 238 km² island. | Rejected |

**Why Approach 1 fits best:** For Camiguin residents, catching smaller local PHIVOLCS earthquakes around Mt. Hibok-Hibok matters, while paying for or waiting on a sleeping backend server just to cache 3–4 small JSON feeds is unnecessary. Putting spatial/risk/routing math in a pure TypeScript package gives instant desktop interaction locally today and a drop-in engine for the future mobile app.

---

## 5. System Architecture & OSIRIS-Inspired HUD Layout

```text
+-----------------------------------------------------------------------------+
|                    DESKTOP WEB APP (apps/web: React + Vite + TS)            |
|  - MapLibre GL JS v6 (Full-Bleed 3D Terrain, Draped Vectors, Gold Pin Ring) |
|  - OSIRIS-style Floating HUD (Top Telemetry, Left Layer Rail, Right Dock)   |
|  - Imports packages/core (Risk scoring, Plain-English labels, A* Router)    |
+-------------------------------+-----------------------+---------------------+
                                |                       |
         HTTP Range Requests    |                       | Cached REST JSON
         (Local / Pages / R2)   v                       v
+-------------------------------+-----+   +-------------+---------------------+
|   STATIC ASSETS (<25 MiB per file)  |   |  EDGE OSINT PROXY (workers/)      |
|   public/data/ (local) -> Pages/R2  |   |  Cloudflare Worker + KV Cache     |
|   - camiguin-terrain.pmtiles        |   |  - GET /api/v1/quakes   (2-3 min) |
|   - camiguin-base.pmtiles           |   |  - GET /api/v1/weather  (15 min)  |
|   - camiguin-hazards.pmtiles        |   |  - GET /api/v1/thermal  (30 min)  |
|   - camiguin-hazards-query.geojson  |   |  - GET /api/v1/volcano  (30 min)  |
|   - camiguin-boundaries.geojson     |   |  - GET /api/v1/health             |
|   - camiguin-poi.geojson            |   +-----------------+-----------------+
|   - camiguin-roads.geojson          |                     |
|   - camiguin-history.geojson        |                     v
+-------------------------------------+     Upstream Public Sources:
                                            PHIVOLCS, USGS, Open-Meteo,
                                            NASA FIRMS
```

### HUD Chrome Layout (Adapted Directly from `osirisai.live`)

```text
+-----------------------------------------------------------------------------+
| [ICON] LANTAW                            PHT 23:15:02 · STATUS: LIVE        |
|        CAMIGUIN ISLAND AWARENESS TWIN    4 LAYERS · HIBOK-HIBOK: [BADGE]    |
|-----------------------------------------------------------------------------|
| [!]2 |                                                           | [SEARCH] |
| [~]1 |                                                           | [PIN]    |
| [*]  |            FULL-BLEED 3D MAPLIBRE CAMIGUIN CANVAS         | [ALERTS] |
| [+]1 |        (Floating glass popovers on left when clicked;     | [ROUTE]  |
| [H]  |         collapsible glass drawers on right when active)   | [SURGE]  |
| [3D] |                                                           | [HIST]   |
|      |                                                           | [INFO]   |
|-----------------------------------------------------------------------------|
| [3D|2D] [NIGHT|SAT|CIVIC]  2km                             [+][-] [<^>v]    |
| CURSOR 9.2504, 124.7219 · Poblacion, Mambajao · 42m · Z12.4   ? shortcuts   |
+-----------------------------------------------------------------------------+
| SOURCES · DISCLAIMER |  ● M3.2 48km N of Mambajao · Rain 2.1mm/h  | ● LIVE  |
+-----------------------------------------------------------------------------+
```

- **Top Floating HUD Bar (transparent gradient over canvas):**
  - *Left:* Custom **LANTAW** volcanic island emblem (Imperial Gold) + wide-tracked `LANTAW` title + `CAMIGUIN ISLAND AWARENESS TWIN` subtitle + subtle monospace capability line (`VOLCANIC · FLOOD · LANDSLIDE · STORM SURGE · SEISMIC · EVACUATION`).
  - *Right:* Crisp `JetBrains Mono` telemetry cluster — live `PHT HH:MM:SS` clock, `STATUS: LIVE` (emerald), active layer count (`X LAYERS` in cyan), **Mt. Hibok-Hibok Alert Level pill** (never falsely defaulting to Normal on error), and current island weather badge.
- **Left Vertical Icon Rail (~44px floating capsule + cyan active-count badges):**
  Clicking any icon opens a sleek translucent glass **flyout popover** directly to its right with `ALL / NONE` quick actions, per-layer switches, color swatches, and dataset availability badges:
  1. **Official Hazards:** Flood (5/25/100-yr), Rain-Induced Landslide, Storm Surge (Adv 1–4), Volcanic (Lava, Pyroclastic, Lahar, Tephra) + layer opacity slider.
  2. **Seismic & Volcano:** PHIVOLCS/USGS Earthquakes (300km pulsing rings), Mt. Hibok-Hibok Danger/Monitoring Reference.
  3. **Weather & Thermal:** Open-Meteo Rain Intensity, Surface Wind Vectors, NASA FIRMS Fire/Thermal Hotspots.
  4. **Lifelines & Facilities:** Hospitals, Schools & Barangay Halls (OSM), Seaports (Benoni, Balbagon, Guinsiliban), Camiguin Airport (`RPMH`), Circumferential Highway highlight.
  5. **Island History:** 1951 Mt. Hibok-Hibok Eruption Zone, 1871 Old Vulcan / Sunken Cemetery Subsidence.
  6. **3D Display:** 3D Terrain toggle + vertical exaggeration slider, 3D Buildings, Barangay & Municipality Boundaries.
- **Right Vertical Tool Dock (sleek floating capsule with hover monospace labels):**
  Clicking a tool lights up its gold/cyan edge accent and opens a **collapsible floating glass drawer** docked beside the rail:
  1. **Search (`SEARCH`, `Ctrl+F`):** Centered Spotlight-style command palette with instant `Your location`, quick chips (5 municipalities, Mt. Hibok-Hibok, Sunken Cemetery, 3 ports, airport), all 58 barangays, and coordinate jump (`↑↓ move · ↵ go · Esc close`).
  2. **Risk Inspector (`PIN`):** Opens automatically on map click or barangay selection; places a glowing gold targeting ring on the 3D terrain; shows plain-English Point Risk Card or Barangay Area Overview, source credits, 1-click **"Find Safe Route"**, and **"Copy Share Link"**.
  3. **Live Alerts (`ALERTS`, `I`):** Collapsible real-time Camiguin feed (PHIVOLCS/USGS quakes, weather advisories, thermal anomalies) with category tabs (`ALL | QUAKE | WEATHER | FIRE`), source links, and click-to-fly-to-epicenter. Can collapse into a slim top-right status strip.
  4. **Evacuation & Blocked-Road Router (`ROUTE`):** Routes from pinned location to nearest hospital/school/barangay hall; click road segments to toggle simulated blockages; flags hazards crossed; includes **"Prefer hazard-free shelters & routes"** toggle.
  5. **Storm Surge Simulator (`SURGE`):** Interactive `0m – 6m` translucent 3D coastal water plane + explicit 30m-DEM accuracy banner paired with official UP NOAH storm-surge zones.
  6. **Historical Scrubber (`HISTORY`):** `PRESENT | 1951 HIBOK-HIBOK | 1871 OLD VULCAN` timeline control with plain-English historical cards.
  7. **Sources & Disclaimer (`INFO`):** Full agency attribution, dataset reference years, and official Camiguin PDRRMO/MDRRMO verification notice.
- **Bottom Floating Controls, Telemetry & Ticker:**
  - *Bottom-Left:* Grouped floating glass pill switchers `3D | 2D` and `NIGHT | SAT | CIVIC` (gold active outline) + scale bar.
  - *Bottom-Right:* Compact glass navigation pad (`+ / −` zoom + 4-way `< ^ > v` directional pan).
  - *Telemetry Strip:* Live cursor `CURSOR lat, lng` · **`BARANGAY, MUNICIPALITY`** (cyan, live client-side lookup) · `ELEV Xm` · `ZOOM X.X`, paired with right-aligned shortcut hints (`Press ? for shortcuts · F fullscreen · R reset view`).
  - *Bottom-Most Ticker (~28px):* Left-pinned `SOURCES` & `DISCLAIMER` links, smoothly scrolling Camiguin live seismic/weather/alert marquee in the center, and pulsing emerald `● LIVE` status indicator on the right.

### Key Technical Decisions

1. **Single 3D Engine (Our Call):** Use **MapLibre GL JS v6** with the `pmtiles` protocol for 3D terrain (`raster-dem` Terrarium encoding), draped vector hazards, pulsing 3D seismic rings, and custom WebGL / fill layers—avoiding a redundant `deck.gl` + `Three.js` dual stack.
2. **Monorepo Package Split (Our Call — For Future Mobile App):**
   - `packages/core`: Pure TypeScript library (zero React/DOM dependencies) with standardized schemas, plain-English risk translator, point-in-polygon & polygon-vs-polygon area risk evaluation (`@turf/turf` submodules, distinguishing `present` / `clear` / `unavailable`), barangay cursor lookup, and A*/Dijkstra blocked-road router with hazard flagging and `preferHazardFree` mode.
   - `apps/web`: Desktop/laptop React + TypeScript + Vite + Tailwind CSS application implementing the OSIRIS-inspired obsidian/gold HUD.
   - `workers/osint-proxy`: Cloudflare Worker + KV cache (`wrangler.toml` configured for local dev + easy manual deploy later).
   - `scripts/gis-pipeline`: Reproducible offline ETL scripts and `README` documenting exact extraction and normalization steps.
3. **Offline Static GIS Sources (Verified & Swap-Ready, `<25 MiB` per file):**
   - `camiguin-terrain.pmtiles`: Extracted from Mapterhorn (`https://download.mapterhorn.com/planet.pmtiles`) for Camiguin bbox.
   - `camiguin-base.pmtiles`: Extracted from Protomaps OSM planet build for Camiguin bbox.
   - `camiguin-hazards.pmtiles` + simplified `camiguin-hazards-query.geojson`: Clipped from UP Project NOAH (BetterGovPH Hugging Face `bettergovph/project-noah-hazard-maps`) + DOST-PHIVOLCS GISWeb Hibok-Hibok `.kmz` volcanic hazards.
   - `camiguin-boundaries.geojson`: PSA/PSGC municipality and barangay polygons for Camiguin's 5 municipalities and 58 barangays.
   - `camiguin-poi.geojson`: OSM Overpass hospitals, schools, barangay halls, seaports, and Camiguin Airport (`RPMH`), tagged `verification_status: "osm_unverified" | "official_mdrrmo"` for seamless LGU data swaps later.
   - `camiguin-roads.geojson`: OSM Overpass road network for Camiguin pre-snapped into a routable graph with precomputed hazard intersection tags per edge.
   - `camiguin-history.geojson`: Approximate curated 1951 Hibok-Hibok & 1871 Old Vulcan overlays tagged `verification_status: "illustrative"`.

### Standardized Data Contracts

**Normalized Hazard Feature Properties:**
```json
{
  "hazard_category": "flood | landslide | storm_surge | volcanic",
  "sub_type": "flood_100yr | rain_induced | surge_adv4 | pyroclastic | lava | lahar | tephra",
  "severity_level": 1,
  "severity_label": "Low | Moderate | High | Very High",
  "source_agency": "UP NOAH | DOST-PHIVOLCS | MGB",
  "reference_year": 2024
}
```

**Edge Proxy Response Envelope (`workers/osint-proxy`):**
```json
{
  "feed": "quakes | weather | thermal | volcano",
  "status": "live | stale | fallback | unavailable",
  "fetchedAt": "2026-12-22T14:50:00Z",
  "source": "DOST-PHIVOLCS + USGS",
  "sourceUrl": "https://earthquake.phivolcs.dost.gov.ph/",
  "warning": null,
  "data": {}
}
```

---

## 6. Phased Delivery Plan (High-Level)

- **Phase 1 — Foundation, Data Pipeline & OSIRIS-Style 3D Camiguin Explorer:** Initialize monorepo (`packages/core`, `apps/web`, `workers/osint-proxy`, `scripts/gis-pipeline`), build GIS extraction scripts + bundled local dev fixtures, ship full-bleed MapLibre 3D viewport with obsidian/gold HUD chrome (top telemetry bar, left icon rail + flyouts, right tool dock, `NIGHT|SAT|CIVIC` & `3D|2D` switchers, live cursor barangay/elevation strip, `Ctrl+F` Spotlight search, URL state sync), official hazard layers, and Pin + Barangay Area Risk Inspector.
- **Phase 2 — Live Self-Running Telemetry & Alerts Drawer:** Implement local-dev & deploy-ready Cloudflare Worker + KV caching for PHIVOLCS/USGS earthquakes, Open-Meteo weather/wind, NASA FIRMS thermal, and Mt. Hibok-Hibok alert status; wire pulsing 3D seismic rings, collapsible Live Alerts (`I`) drawer, weather/wind overlays, and bottom live marquee ticker.
- **Phase 3 — Interactive 3D Simulators & Island History:** Ship blocked-road evacuation router (`ROUTE` drawer with hazard flagging & hazard-free preference toggle), labeled `0m–6m` storm-surge visual water plane (`SURGE` drawer), and 1951/1871 historical scrubber (`HISTORY` drawer); verify desktop performance, keyboard shortcuts (`?`), and polish UX ready for manual deployment.

---

## 7. What Is Left to the Builder

The builder has full freedom over these implementation choices without needing to come back to the user:
- Fine-grained Tailwind spacing, micro-animations, custom SVG icon strokes, and exact hazard layer color stops within the defined obsidian (`#04040a` / `#080a14e0`), gold (`#d4af37`), and cyan (`#00e5ff`) visual system.
- Specific open/free Satellite raster tile provider (e.g., ESRI World Imagery with required attribution) and MapLibre style JSON definitions for Night, Satellite, and Clean Civic modes.
- Rendering technique for the `0m–6m` storm-surge water plane, animated wind particles, and pulsing seismic rings inside MapLibre GL JS v6 as long as desktop interaction stays smooth.
- Exact PHIVOLCS HTML scraper parsing logic, retry/timeout thresholds, optional GitHub Actions fallback script if PHIVOLCS WAF blocks Worker egress, and unit test fixtures for `packages/core` and `workers/osint-proxy`.
- Choice of scripting language (Node.js / Python / PowerShell) for `scripts/gis-pipeline`, provided generated files respect the `<25 MiB` per-file ceiling and ship with lightweight local dev fallback fixtures.
