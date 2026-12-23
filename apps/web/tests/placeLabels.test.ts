import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isWithinCamiguinBounds } from '@lantaw/core';
import { describe, expect, it } from 'vitest';
import {
  findNearestNamedPlaceOrStreet,
  getStreetAndPlaceLabelPaint,
  splitPlacesAndStreets,
  type CamiguinPlacesFeatureCollection,
} from '../src/lib/placeLabels';
import { searchCamiguin } from '../src/lib/searchIndex';
import { ALL_LAYER_IDS, DEFAULT_ACTIVE_LAYERS } from '../src/lib/urlState';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../public/data');
const placesFc = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'camiguin-places.geojson'), 'utf8'),
) as CamiguinPlacesFeatureCollection;

describe('camiguin-places.geojson & street/place labels', () => {
  it('splits real Camiguin OSM streets and places cleanly inside CAMIGUIN_BBOX', () => {
    const { streets, majorPlaces, localPlaces } = splitPlacesAndStreets(placesFc);

    expect(streets.features.length).toBeGreaterThanOrEqual(100);
    expect(majorPlaces.features.length).toBeGreaterThanOrEqual(80);
    expect(localPlaces.features.length).toBeGreaterThanOrEqual(200);

    const streetNames = new Set(streets.features.map((f) => f.properties.name));
    expect(streetNames.has('Camiguin Circumferential Road')).toBe(true);
    expect(streetNames.has('Burgos Street')).toBe(true);

    for (const f of [...majorPlaces.features, ...localPlaces.features]) {
      const [lng, lat] = f.geometry.coordinates;
      expect(isWithinCamiguinBounds({ lat, lng })).toBe(true);
    }
  });

  it('registers street_labels as an active-by-default toggleable layer with basemap-adaptive paint', () => {
    expect(ALL_LAYER_IDS).toContain('street_labels');
    expect(DEFAULT_ACTIVE_LAYERS).toContain('street_labels');
    expect(getStreetAndPlaceLabelPaint('night').streetHaloColor).toBe('#04040a');
    expect(getStreetAndPlaceLabelPaint('civic').streetHaloColor).toBe('#ffffff');
  });

  it('finds nearby named OSM places and streets and indexes them in Spotlight Search', () => {
    const katibawasan = placesFc.features.find(
      (f) => f.properties.kind === 'place' && f.properties.name.includes('Katibawasan'),
    );
    expect(katibawasan).toBeDefined();
    if (katibawasan && katibawasan.geometry.type === 'Point') {
      const [lng, lat] = katibawasan.geometry.coordinates;
      const hit = findNearestNamedPlaceOrStreet(lat, lng, placesFc);
      expect(hit?.name).toContain('Katibawasan');
    }

    const mockDatasets = {
      manifest: JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'dataset-manifest.json'), 'utf8')),
      boundaries: JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'camiguin-boundaries.geojson'), 'utf8')),
      hazards: JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'camiguin-hazards-query.geojson'), 'utf8')),
      pois: JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'camiguin-poi.geojson'), 'utf8')),
      roads: JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'camiguin-roads.geojson'), 'utf8')),
      history: JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'camiguin-history.geojson'), 'utf8')),
      places: placesFc,
    };

    const burgosMatches = searchCamiguin('Burgos', mockDatasets);
    expect(burgosMatches.some((r) => r.kind === 'street' && r.title === 'Burgos Street')).toBe(true);

    const resortMatches = searchCamiguin('Highland Resort', mockDatasets);
    expect(
      resortMatches.some((r) => r.kind === 'place' && r.title.includes('Highland Resort')),
    ).toBe(true);
  });
});
