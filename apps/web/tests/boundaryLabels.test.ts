import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isWithinCamiguinBounds, type BoundaryFeatureCollection } from '@lantaw/core';
import { describe, expect, it } from 'vitest';
import {
  buildBoundaryLabelPointsGeoJson,
  buildOffshoreIsletsGeoJson,
  getBoundaryLabelPaint,
  getOffshoreIsletLabelPaint,
} from '../src/lib/boundaryLabels';
import { ALL_LAYER_IDS, DEFAULT_ACTIVE_LAYERS, parseUrlState } from '../src/lib/urlState';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BOUNDARIES_PATH = path.resolve(
  __dirname,
  '../public/data/camiguin-boundaries.geojson',
);

const boundaries = JSON.parse(
  fs.readFileSync(BOUNDARIES_PATH, 'utf8'),
) as BoundaryFeatureCollection;

describe('buildBoundaryLabelPointsGeoJson', () => {
  it('builds label points for all 5 Camiguin LGUs and all 58 official barangays inside bounds', () => {
    const { lguLabels, barangayLabels } = buildBoundaryLabelPointsGeoJson(boundaries);

    expect(lguLabels.features).toHaveLength(5);
    expect(barangayLabels.features).toHaveLength(58);

    const lguNames = lguLabels.features.map((f) => f.properties.displayName).sort();
    expect(lguNames).toEqual([
      'CATARMAN',
      'GUINSILIBAN',
      'MAHINOG',
      'MAMBAJAO',
      'SAGAY',
    ]);

    for (const feature of [...lguLabels.features, ...barangayLabels.features]) {
      const [lng, lat] = feature.geometry.coordinates;
      expect(isWithinCamiguinBounds({ lat, lng })).toBe(true);
      expect(feature.properties.displayName.length).toBeGreaterThan(0);
    }
  });

  it('returns empty collections when boundaries are null', () => {
    const { lguLabels, barangayLabels } = buildBoundaryLabelPointsGeoJson(null);
    expect(lguLabels.features).toEqual([]);
    expect(barangayLabels.features).toEqual([]);
  });

  it('uses high-contrast dark halos on night/sat and light halos on civic', () => {
    expect(getBoundaryLabelPaint('night').lguHaloColor).toBe('#04040a');
    expect(getBoundaryLabelPaint('sat').barangayHaloColor).toBe('#04040a');
    expect(getBoundaryLabelPaint('civic').lguHaloColor).toBe('#ffffff');
    expect(getBoundaryLabelPaint('civic').barangayHaloColor).toBe('#ffffff');
  });

  it('registers lgu_labels and barangay_labels as default toggleable URL-safe layers', () => {
    expect(ALL_LAYER_IDS).toContain('lgu_labels');
    expect(ALL_LAYER_IDS).toContain('barangay_labels');
    expect(DEFAULT_ACTIVE_LAYERS).toContain('lgu_labels');
    expect(DEFAULT_ACTIVE_LAYERS).toContain('barangay_labels');

    const parsed = parseUrlState('?layers=lgu_labels,barangay_labels');
    expect(parsed.layers).toEqual(['lgu_labels', 'barangay_labels']);
  });

  it('builds offshore islet labels for Mantigue Island and White Island inside Camiguin bounds', () => {
    const islets = buildOffshoreIsletsGeoJson();
    expect(islets.features).toHaveLength(2);
    const names = islets.features.map((f) => f.properties.name);
    expect(names).toEqual(['Mantigue Island', 'White Island']);
    for (const feature of islets.features) {
      const [lng, lat] = feature.geometry.coordinates;
      expect(isWithinCamiguinBounds({ lat, lng })).toBe(true);
    }
    expect(getOffshoreIsletLabelPaint('night').textColor).toBe('#80f2ff');
    expect(getOffshoreIsletLabelPaint('civic').haloColor).toBe('#ffffff');
  });
});
