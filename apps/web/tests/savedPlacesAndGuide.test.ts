import { CAMIGUIN_MUNICIPALITIES, type QuakeItem } from '@lantaw/core';
import { describe, expect, it } from 'vitest';
import {
  findNearestQuakeToPlace,
  findSavedPlaceNear,
  loadSavedPlaces,
  MAX_SAVED_PLACE_LABEL_LENGTH,
  MAX_SAVED_PLACES,
  removeSavedPlace,
  SAVED_PLACES_STORAGE_KEY,
  savePlace,
  type SavedPlace,
  type StorageLike,
} from '../src/lib/savedPlaces';
import {
  EMERGENCY_DIRECTORY,
  GO_BAG_CHECKLIST,
  PHIVOLCS_ALERT_LEVELS,
  PHIVOLCS_ATTRIBUTION_URL,
} from '../src/lib/volcanoGuide';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Map<string, string>;
} {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem(key: string) {
      return data.has(key) ? (data.get(key) ?? null) : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
    removeItem(key: string) {
      data.delete(key);
    },
  };
}

function makePlace(overrides: Partial<SavedPlace> = {}): SavedPlace {
  return {
    id: overrides.id ?? 'home-1',
    label: overrides.label ?? 'My Home',
    lat: overrides.lat ?? 9.2504,
    lng: overrides.lng ?? 124.7219,
    barangay: overrides.barangay !== undefined ? overrides.barangay : 'Poblacion',
    municipality:
      overrides.municipality !== undefined ? overrides.municipality : 'Mambajao',
    createdAt: overrides.createdAt ?? '2026-12-23T00:00:00.000Z',
  };
}

describe('savedPlaces persistence & validation', () => {
  it('returns empty array when storage is missing, empty, or throws', () => {
    expect(loadSavedPlaces(null)).toEqual([]);
    expect(loadSavedPlaces(createMemoryStorage())).toEqual([]);

    const throwingStorage: StorageLike = {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('SecurityError');
      },
    };
    expect(loadSavedPlaces(throwingStorage)).toEqual([]);
  });

  it('recovers cleanly from corrupted JSON and non-array payloads', () => {
    const corrupted = createMemoryStorage({
      [SAVED_PLACES_STORAGE_KEY]: '{not valid json',
    });
    expect(loadSavedPlaces(corrupted)).toEqual([]);

    const nonArray = createMemoryStorage({
      [SAVED_PLACES_STORAGE_KEY]: JSON.stringify({ id: 'x', label: 'Home' }),
    });
    expect(loadSavedPlaces(nonArray)).toEqual([]);
  });

  it('filters invalid entries, trims labels, deduplicates ids, and enforces max 10 on load', () => {
    const valid = Array.from({ length: 12 }, (_, idx) =>
      makePlace({
        id: `place-${idx}`,
        label: `  House ${idx} ${'X'.repeat(50)}  `,
        lat: 9.15 + idx * 0.005,
        lng: 124.7 + idx * 0.005,
      }),
    );
    const mixed = [
      valid[0],
      valid[0], // duplicate id
      { id: '', label: 'Blank id', lat: 9.2, lng: 124.7, barangay: null, municipality: null, createdAt: '2026-01-01T00:00:00Z' },
      { id: 'bad-label', label: '   ', lat: 9.2, lng: 124.7, barangay: null, municipality: null, createdAt: '2026-01-01T00:00:00Z' },
      { id: 'oob-lat', label: 'Manila', lat: 14.6, lng: 121.0, barangay: null, municipality: null, createdAt: '2026-01-01T00:00:00Z' },
      { id: 'nan-lng', label: 'Bad', lat: 9.2, lng: 'oops', barangay: null, municipality: null, createdAt: '2026-01-01T00:00:00Z' },
      ...valid.slice(1),
    ];

    const storage = createMemoryStorage({
      [SAVED_PLACES_STORAGE_KEY]: JSON.stringify(mixed),
    });
    const loaded = loadSavedPlaces(storage);

    expect(loaded).toHaveLength(MAX_SAVED_PLACES);
    expect(loaded[0].id).toBe('place-0');
    expect(loaded[0].label.length).toBe(MAX_SAVED_PLACE_LABEL_LENGTH);
    expect(loaded[0].label.startsWith('House 0')).toBe(true);
    expect(new Set(loaded.map((p) => p.id)).size).toBe(MAX_SAVED_PLACES);
  });

  it('saves valid places, rejects out-of-bounds and blank labels, and trims label length', () => {
    const storage = createMemoryStorage();

    const longLabel = '   Grandma House Along Circumferential Road Near Port   ';
    const afterFirst = savePlace(
      {
        id: 'mama-house',
        label: longLabel,
        lat: 9.152,
        lng: 124.782,
        barangay: 'Benoni',
        municipality: 'Mahinog',
      },
      storage,
    );
    expect(afterFirst).toHaveLength(1);
    expect(afterFirst[0].label).toBe(longLabel.trim().slice(0, MAX_SAVED_PLACE_LABEL_LENGTH));
    expect(loadSavedPlaces(storage)).toHaveLength(1);

    // Out-of-bounds rejected
    const afterOob = savePlace(
      {
        id: 'cdo',
        label: 'Cagayan de Oro',
        lat: 8.48,
        lng: 124.64,
        barangay: null,
        municipality: null,
      },
      storage,
    );
    expect(afterOob).toHaveLength(1);
    expect(afterOob[0].id).toBe('mama-house');

    // Blank label rejected
    const afterBlank = savePlace(
      {
        id: 'blank',
        label: '   ',
        lat: 9.2,
        lng: 124.72,
      },
      storage,
    );
    expect(afterBlank).toHaveLength(1);
  });

  it('deduplicates and updates existing entry when id matches', () => {
    const storage = createMemoryStorage();
    savePlace(
      { id: 'home', label: 'My Home', lat: 9.25, lng: 124.72, barangay: 'Agoho', municipality: 'Mambajao' },
      storage,
    );
    const updated = savePlace(
      { id: 'home', label: 'Updated Home', lat: 9.24, lng: 124.71, barangay: 'Yumbing', municipality: 'Mambajao' },
      storage,
    );

    expect(updated).toHaveLength(1);
    expect(updated[0].label).toBe('Updated Home');
    expect(updated[0].lat).toBe(9.24);
    expect(updated[0].barangay).toBe('Yumbing');
  });

  it('enforces max-10 cap when saving more than 10 distinct places', () => {
    const storage = createMemoryStorage();
    let result: SavedPlace[] = [];
    for (let i = 0; i < 12; i++) {
      result = savePlace(
        {
          id: `p-${i}`,
          label: `Place ${i}`,
          lat: 9.12 + i * 0.01,
          lng: 124.68 + i * 0.005,
        },
        storage,
      );
    }

    expect(result).toHaveLength(MAX_SAVED_PLACES);
    expect(loadSavedPlaces(storage)).toHaveLength(MAX_SAVED_PLACES);
    // Most recent saves stay at the front
    expect(result[0].id).toBe('p-11');
  });

  it('removes a saved place by id and leaves list intact for unknown ids', () => {
    const storage = createMemoryStorage();
    savePlace({ id: 'a', label: 'Home A', lat: 9.25, lng: 124.72 }, storage);
    savePlace({ id: 'b', label: 'Home B', lat: 9.15, lng: 124.78 }, storage);

    expect(removeSavedPlace('missing', storage)).toHaveLength(2);
    const remaining = removeSavedPlace('a', storage);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe('b');
    expect(loadSavedPlaces(storage).map((p) => p.id)).toEqual(['b']);
  });

  it('matches nearby saved place coordinates within tolerance', () => {
    const places = [makePlace({ id: 'h1', lat: 9.2504, lng: 124.7219 })];
    expect(findSavedPlaceNear(9.25045, 124.72192, places)?.id).toBe('h1');
    expect(findSavedPlaceNear(9.26, 124.7219, places)).toBeNull();
  });
});

describe('findNearestQuakeToPlace', () => {
  const samplePlace = makePlace({ lat: 9.2504, lng: 124.7219 });

  it('returns null when quake list is empty or has no valid coordinates', () => {
    expect(findNearestQuakeToPlace(samplePlace, [])).toBeNull();
    const invalid: QuakeItem[] = [
      {
        id: 'bad',
        time: '2026-12-23T00:00:00Z',
        magnitude: 3.0,
        depthKm: 10,
        lat: Number.NaN,
        lng: 124.7,
        place: 'Invalid',
        distanceKm: 0,
        source: 'PHIVOLCS',
      },
    ];
    expect(findNearestQuakeToPlace(samplePlace, invalid)).toBeNull();
  });

  it('finds the closest valid earthquake with accurate haversine distance in km', () => {
    const quakes: QuakeItem[] = [
      {
        id: 'far',
        time: '2026-12-23T01:00:00Z',
        magnitude: 4.5,
        depthKm: 25,
        lat: 8.48,
        lng: 124.65,
        place: 'Cagayan de Oro',
        distanceKm: 77,
        source: 'USGS',
      },
      {
        id: 'invalid',
        time: '2026-12-23T01:10:00Z',
        magnitude: 2.0,
        depthKm: 5,
        lat: Number.POSITIVE_INFINITY,
        lng: 124.72,
        place: 'Broken',
        distanceKm: 0,
        source: 'PHIVOLCS',
      },
      {
        id: 'near',
        time: '2026-12-23T01:30:00Z',
        magnitude: 3.2,
        depthKm: 8,
        lat: 9.203,
        lng: 124.673,
        place: 'Mt. Hibok-Hibok, Camiguin',
        distanceKm: 5,
        source: 'PHIVOLCS',
      },
    ];

    const nearest = findNearestQuakeToPlace(samplePlace, quakes);
    expect(nearest).not.toBeNull();
    expect(nearest!.quake.id).toBe('near');
    // Mambajao (9.2504, 124.7219) to crater (9.203, 124.673) is ~7.5 km
    expect(nearest!.distanceKm).toBeGreaterThan(6.5);
    expect(nearest!.distanceKm).toBeLessThan(8.5);
  });
});

describe('volcanoGuide & emergency directory', () => {
  it('defines complete DOST-PHIVOLCS Alert Levels 0 through 5 in both en and ceb', () => {
    expect(PHIVOLCS_ATTRIBUTION_URL).toBe('https://www.phivolcs.dost.gov.ph/');
    expect(PHIVOLCS_ALERT_LEVELS.map((entry) => entry.level)).toEqual([0, 1, 2, 3, 4, 5]);

    for (const entry of PHIVOLCS_ALERT_LEVELS) {
      expect(entry.badge.trim().length).toBeGreaterThan(0);
      expect(entry.color).toMatch(/^#[0-9a-f]{6}$/i);

      for (const lang of ['en', 'ceb'] as const) {
        expect(entry.title[lang].trim().length, `level ${entry.level} title.${lang}`).toBeGreaterThan(0);
        expect(entry.meaning[lang].trim().length, `level ${entry.level} meaning.${lang}`).toBeGreaterThan(0);
        expect(entry.actions[lang].length, `level ${entry.level} actions.${lang}`).toBeGreaterThan(0);
        for (const action of entry.actions[lang]) {
          expect(action.trim().length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('provides bilingual go-bag items and Camiguin emergency directory entries marked as community reference', () => {
    expect(GO_BAG_CHECKLIST.length).toBeGreaterThanOrEqual(8);
    for (const item of GO_BAG_CHECKLIST) {
      expect(item.label.en.trim().length).toBeGreaterThan(0);
      expect(item.label.ceb.trim().length).toBeGreaterThan(0);
      expect(item.detail.en.trim().length).toBeGreaterThan(0);
      expect(item.detail.ceb.trim().length).toBeGreaterThan(0);
    }

    expect(EMERGENCY_DIRECTORY.length).toBeGreaterThanOrEqual(7);
    const municipalitiesCovered = new Set(
      EMERGENCY_DIRECTORY.map((entry) => entry.municipality).filter(Boolean),
    );
    for (const muni of CAMIGUIN_MUNICIPALITIES) {
      expect(municipalitiesCovered.has(muni), `directory should include ${muni}`).toBe(true);
    }

    for (const entry of EMERGENCY_DIRECTORY) {
      expect(entry.isCommunityReference).toBe(true);
      expect(entry.referenceContact.trim().length).toBeGreaterThan(0);
      expect(entry.role.en.trim().length).toBeGreaterThan(0);
      expect(entry.role.ceb.trim().length).toBeGreaterThan(0);
    }
  });
});
