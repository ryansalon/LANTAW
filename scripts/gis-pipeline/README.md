# LANTAW · Offline GIS Extraction Pipeline

Reproducible, dependency-free Node.js pipeline for extracting, normalizing, and verifying Camiguin Island static geospatial assets for **LANTAW · CAMIGUIN ISLAND AWARENESS TWIN**.

- **Strict bounding box:** `[124.55, 9.02, 124.90, 9.35]` (`124.55°E, 9.02°N` to `124.90°E, 9.35°N`)
- **Asset size ceiling:** every file in `apps/web/public/data/` (`*.pmtiles`, `*.geojson`, `dataset-manifest.json`) must stay strictly under **25 MiB** (`26,214,400` bytes) for no-card Cloudflare Pages deployment.
- **Safety tagging:**
  - All OSM-extracted facilities carry `verification_status: "osm_unverified"`.
  - Historical eruption overlays carry `verification_status: "illustrative"`.
  - Normalized hazard polygons conform to `@lantaw/core` `HazardProperties` (`hazard_category`, `sub_type`, `severity_level`, `severity_label`, `source_agency`, `reference_year`).

---

## 1. Prerequisites

Both scripts run on pure **Node.js 24 ESM built-ins** (no `npm install` needed inside `scripts/gis-pipeline/`). External CLI binaries are only required for the steps that invoke them:

| Tool | Required For | Install |
| --- | --- | --- |
| `pmtiles` (`go-pmtiles`) | `terrain`, `base` | **Windows:** `scoop install pmtiles` or download from [protomaps/go-pmtiles releases](https://github.com/protomaps/go-pmtiles/releases)<br>**macOS:** `brew install protomaps/tap/go-pmtiles`<br>**Linux:** download release binary to `/usr/local/bin` |
| `ogr2ogr` / `ogrinfo` (GDAL) | `noah`, `volcanic` | **Windows:** [OSGeo4W](https://trac.osgeo.org/osgeo4w/), `conda install -c conda-forge gdal`, or WSL2 `sudo apt install gdal-bin`<br>**macOS:** `brew install gdal`<br>**Linux:** `sudo apt install gdal-bin` |
| `tippecanoe` *(optional)* | Vector tile output (`camiguin-hazards.pmtiles`) | **Windows:** run inside WSL2 (`sudo apt install tippecanoe` or build from [felt/tippecanoe](https://github.com/felt/tippecanoe))<br>**macOS:** `brew install tippecanoe`<br>**Linux:** `sudo apt install tippecanoe` |

Verify availability or preview the full pipeline without modifying any files:

```bash
node scripts/gis-pipeline/extract-camiguin.mjs --step=all --dry-run
```

---

## 2. Running Extraction Steps

By default, all steps write to `apps/web/public/data/` (override with `--out-dir=<path>`). At the end of every non-dry-run execution, `extract-camiguin.mjs` updates `dataset-manifest.json` and runs `verifyAssetsDirectory`.

### Terrain DEM (`terrain`)
Extracts a Camiguin Terrarium DEM archive (`maxzoom=12`) from Mapterhorn:

```bash
node scripts/gis-pipeline/extract-camiguin.mjs --step=terrain
```

Source: `https://download.mapterhorn.com/planet.pmtiles` -> `camiguin-terrain.pmtiles`.

### Vector Basemap (`base`)
Extracts a local Camiguin basemap (`maxzoom=14`) from a Protomaps daily build URL:

```bash
node scripts/gis-pipeline/extract-camiguin.mjs --step=base \
  --protomaps-url=https://build.protomaps.com/YYYYMMDD.pmtiles
```

### OpenStreetMap POIs & Road Graph (`osm`)
Queries the Overpass API (`https://overpass-api.de/api/interpreter`) directly via `fetch`, normalizes facilities to `verification_status: "osm_unverified"`, snaps road intersections at shared nodes, and tags intersecting hazards against `camiguin-hazards-query.geojson`:

```bash
node scripts/gis-pipeline/extract-camiguin.mjs --step=osm
```

Outputs: `camiguin-poi.geojson` and `camiguin-roads.geojson`.

### UP NOAH Flood, Landslide & Storm Surge (`noah`)
1. Download Camiguin/Northern Mindanao layers from the BetterGovPH Hugging Face mirror:
   `https://huggingface.co/datasets/bettergovph/project-noah-hazard-maps`
2. Place extracted `.shp` / `.geojson` / `.gpkg` files into a local directory (e.g. `./downloads/noah-camiguin`).
3. Run:

```bash
node scripts/gis-pipeline/extract-camiguin.mjs --step=noah \
  --noah-dir=./downloads/noah-camiguin
```

This clips every layer to `124.55 9.02 124.9 9.35`, reprojects to `EPSG:4326`, normalizes attributes into `HazardProperties` (`source_agency: "UP NOAH"`), registers `files.hazardsQuery` in `dataset-manifest.json`, merges with non-NOAH agency features (e.g., MGB, DOST-PHIVOLCS) in `camiguin-hazards-query.geojson`, keeps `datasetMode: "dev_fixture"` until all 4 categories are refreshed from official extracts (or `--mark-official` is passed once no dev-fixture notes remain), and builds `camiguin-hazards.pmtiles` if `tippecanoe` is installed.

### DOST-PHIVOLCS Mt. Hibok-Hibok Volcanic Hazards (`volcanic`)
Download the official Hibok-Hibok `.kmz` package from DOST-PHIVOLCS GISWeb, then run:

```bash
node scripts/gis-pipeline/extract-camiguin.mjs --step=volcanic \
  --phivolcs-kmz=./downloads/hibok-hibok-hazards.kmz
```

This enumerates KML layers with `ogrinfo -so -q`, converts each layer individually via `ogr2ogr` clipped to Camiguin bounds, normalizes volcanic sub-types (`pyroclastic_density_current`, `lava_flow`, `lahar`, `tephra_fall`, `ballistic_projectile`) using both layer name and property values, registers `files.hazardsQuery`, merges into `camiguin-hazards-query.geojson` (`source_agency: "DOST-PHIVOLCS"`), leaves untouched dev-fixture category notes and `datasetMode: "dev_fixture"` intact on partial extracts, and refreshes `camiguin-hazards.pmtiles` if `tippecanoe` is installed.

### Full Run (`all`)

```bash
node scripts/gis-pipeline/extract-camiguin.mjs --step=all \
  --protomaps-url=https://build.protomaps.com/YYYYMMDD.pmtiles \
  --noah-dir=./downloads/noah-camiguin \
  --phivolcs-kmz=./downloads/hibok-hibok-hazards.kmz
```

---

## 3. Verifying Static Assets

Run the verifier directly anytime (defaults to `apps/web/public/data/`):

```bash
node scripts/gis-pipeline/verify-assets.mjs
node scripts/gis-pipeline/verify-assets.mjs path/to/custom-data-dir
```

It checks:
1. Every file is strictly under `25 MiB` (`25 * 1024 * 1024` bytes).
2. `dataset-manifest.json` exists, uses `"dev_fixture"` or `"official_extract"`, covers all 4 hazard categories (`flood`, `landslide`, `storm_surge`, `volcanic`), and points only to files that exist on disk.
3. Every `.geojson` file is a non-empty `FeatureCollection` with all coordinates inside `[124.55, 9.02, 124.90, 9.35]` and required properties per dataset role.
4. Every `.pmtiles` file begins with valid PMTiles magic header bytes (`PMTiles` / `0x50 0x4d 0x54 0x69 0x6c 0x65 0x73`).

---

## 4. Swapping in Official PDRRMO / MDRRMO Evacuation Centers

OSM imports intentionally **never** assign `category: "evacuation_center"` or `verification_status: "official_mdrrmo"`. Once Camiguin PDRRMO or a local MDRRMO provides an official shelter list:

1. Open `apps/web/public/data/camiguin-poi.geojson`.
2. Add or update the verified shelter feature with exact schema fields:

```json
{
  "type": "Feature",
  "properties": {
    "id": "mdrrmo-mambajao-gym",
    "name": "Mambajao Municipal Evacuation Center",
    "category": "evacuation_center",
    "municipality": "Mambajao",
    "barangay": "Poblacion (Mambajao)",
    "verification_status": "official_mdrrmo",
    "notes": "Verified with MDRRMO Mambajao roster (YYYY-MM-DD)."
  },
  "geometry": {
    "type": "Point",
    "coordinates": [124.7215, 9.2492]
  }
}
```

3. Re-run `node scripts/gis-pipeline/verify-assets.mjs` and `npm test --workspace=@lantaw/core` to confirm bbox bounds, required fields, and routing integrity.

> Keep `verification_status: "osm_unverified"` on any facility that has not been confirmed directly by PDRRMO/MDRRMO.

---

## 5. Quarterly Refresh Checklist

1. Pull updated source datasets (Mapterhorn DEM if updated, latest Protomaps build, fresh Overpass extract, BetterGovPH UP NOAH mirror updates, DOST-PHIVOLCS Hibok-Hibok releases).
2. Re-apply any curated `official_mdrrmo` evacuation center entries into `camiguin-poi.geojson` (note: `--step=osm` overwrites `camiguin-poi.geojson`, so back up and re-merge official MDRRMO rows afterward).
3. Run `node scripts/gis-pipeline/extract-camiguin.mjs --step=osm` (or `--step=all`) and check `dataset-manifest.json` (`generatedAt`, `datasetMode`, `referenceYear`).
4. Run:
   - `node scripts/gis-pipeline/verify-assets.mjs`
   - `npm test --workspace=@lantaw/core`
   - `npm run typecheck --workspace=@lantaw/core`
5. Confirm every asset in `apps/web/public/data/` stays strictly below `25 MiB`.

---

## 6. Deploying to Cloudflare Pages / R2 + Workers

### Option A: No-Card Cloudflare Pages (all files `< 25 MiB`)
1. Verify assets:
   ```bash
   node scripts/gis-pipeline/verify-assets.mjs
   ```
2. Build the frontend:
   ```bash
   npm run build --workspace=@lantaw/web
   ```
3. Deploy `apps/web/dist` manually via Wrangler or the Cloudflare Pages dashboard:
   ```bash
   npx wrangler pages deploy apps/web/dist --project-name=lantaw
   ```

### Option B: Cloudflare R2 for Large PMTiles + External Hosting
If future high-resolution terrain/basemap extracts exceed Cloudflare Pages' 25 MiB per-file ceiling:
1. Upload `*.pmtiles`, `*.geojson`, and `dataset-manifest.json` to an R2 bucket with CORS enabled for your app origin and `Range` header support (required by PMTiles).
2. Wire/configure `VITE_ASSET_BASE_URL` (e.g. `https://data.your-domain.example/camiguin`) when building `@lantaw/web` so `loadCamiguinDatasets` and `resolveTerrainTileUrl` fetch from your R2 public domain instead of `/data`.
3. Keep `apps/web/public/data/` slim (only `<25 MiB` committed fixtures or manifest).

### Telemetry Proxy Worker (`workers/osint-proxy`)
1. Create the KV namespace referenced in `workers/osint-proxy/wrangler.toml`:
   ```bash
   npx wrangler kv namespace create TELEMETRY_CACHE
   ```
2. Replace `REPLACE_WITH_KV_NAMESPACE_ID` in `workers/osint-proxy/wrangler.toml`, configure any optional secrets (see `workers/osint-proxy/.dev.vars.example`), and deploy:
   ```bash
   npx wrangler deploy --config workers/osint-proxy/wrangler.toml
   ```
