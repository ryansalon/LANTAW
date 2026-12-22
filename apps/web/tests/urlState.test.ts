import { describe, expect, it } from 'vitest';
import {
  ALL_LAYER_IDS,
  parseUrlState,
  serializeUrlState,
  type TwinUrlState,
} from '../src/lib/urlState';

describe('urlState', () => {
  it('parses valid query parameters accurately', () => {
    const state = parseUrlState(
      '?lat=9.2504&lng=124.7219&layers=flood,volcanic&basemap=sat&view=3d',
    );

    expect(state).toEqual({
      pin: { lat: 9.2504, lng: 124.7219 },
      boundaryId: null,
      layers: ['flood', 'volcanic'],
      basemap: 'sat',
      viewMode: '3d',
      lang: 'en',
    });
  });

  it('sanitizes malformed and adversarial query strings without crashing', () => {
    const state = parseUrlState(
      '?lat=abc&lng=999&layers=unknown,flood,__proto__,constructor,toString&basemap=evil&view=4d',
    );

    expect(state).toEqual({
      pin: null,
      boundaryId: null,
      layers: ['flood'],
      basemap: 'night',
      viewMode: '3d',
      lang: 'en',
    });
  });

  it('rejects out-of-bounds, partial, empty, and non-finite coordinates', () => {
    expect(parseUrlState('?lat=14.5995&lng=120.9842').pin).toBeNull();
    expect(parseUrlState('?lat=9.2504').pin).toBeNull();
    expect(parseUrlState('?lng=124.7219').pin).toBeNull();
    expect(parseUrlState('?lat=&lng=').pin).toBeNull();
    expect(parseUrlState('?lat=NaN&lng=Infinity').pin).toBeNull();
    expect(parseUrlState('?lat=9.25abc&lng=124.72').pin).toBeNull();
  });

  it('uses safe defaults when parameters are omitted and deduplicates layers', () => {
    expect(parseUrlState('')).toEqual({
      pin: null,
      boundaryId: null,
      layers: null,
      basemap: 'night',
      viewMode: '3d',
      lang: 'en',
    });

    const parsed = parseUrlState('layers=flood,flood, boundaries ,bad,roads&basemap=civic&view=2d');
    expect(parsed.layers).toEqual(['flood', 'boundaries', 'roads']);
    expect(parsed.basemap).toBe('civic');
    expect(parsed.viewMode).toBe('2d');
  });

  it('returns an empty layer array when layers param contains only invalid entries or is empty', () => {
    expect(parseUrlState('?layers=nope,__proto__').layers).toEqual([]);
    expect(parseUrlState('?layers=').layers).toEqual([]);
  });

  it('round-trips valid TwinUrlState through serializeUrlState and parseUrlState', () => {
    const original: TwinUrlState = {
      pin: { lat: 9.203, lng: 124.673 },
      boundaryId: null,
      layers: ['flood', 'volcanic', 'quakes', 'terrain_3d'],
      basemap: 'sat',
      viewMode: '2d',
      lang: 'en',
    };

    const query = serializeUrlState(original);
    expect(parseUrlState(query)).toEqual(original);

    const noPin: TwinUrlState = {
      pin: null,
      boundaryId: null,
      layers: [...ALL_LAYER_IDS],
      basemap: 'night',
      viewMode: '3d',
      lang: 'en',
    };
    expect(parseUrlState(serializeUrlState(noPin))).toEqual(noPin);

    const defaultLayers: TwinUrlState = {
      pin: null,
      boundaryId: null,
      layers: null,
      basemap: 'civic',
      viewMode: '3d',
      lang: 'en',
    };
    expect(parseUrlState(serializeUrlState(defaultLayers))).toEqual(defaultLayers);

    const emptyLayers: TwinUrlState = {
      pin: null,
      boundaryId: null,
      layers: [],
      basemap: 'night',
      viewMode: '2d',
      lang: 'en',
    };
    expect(parseUrlState(serializeUrlState(emptyLayers))).toEqual(emptyLayers);
  });

  it('parses, sanitizes, and round-trips boundary query parameter for area overview mode', () => {
    const parsed = parseUrlState('?boundary=brgy-mambajao-agoho&basemap=night&view=3d');
    expect(parsed.boundaryId).toBe('brgy-mambajao-agoho');
    expect(parsed.pin).toBeNull();

    const roundTrip = serializeUrlState({
      pin: null,
      boundaryId: 'brgy-mambajao-agoho',
      layers: ['flood', 'storm_surge'],
      basemap: 'sat',
      viewMode: '3d',
    });
    expect(roundTrip).toContain('boundary=brgy-mambajao-agoho');
    expect(parseUrlState(roundTrip)).toEqual({
      pin: null,
      boundaryId: 'brgy-mambajao-agoho',
      layers: ['flood', 'storm_surge'],
      basemap: 'sat',
      viewMode: '3d',
      lang: 'en',
    });

    // Rejects malformed / adversarial boundary IDs
    expect(parseUrlState('?boundary=../../evil').boundaryId).toBeNull();
    expect(parseUrlState('?boundary=agoho<script>').boundaryId).toBeNull();
    expect(parseUrlState('?boundary=brgy_invalid_underscore').boundaryId).toBeNull();
    expect(parseUrlState('?boundary=').boundaryId).toBeNull();

    const sanitizedQuery = serializeUrlState({
      pin: null,
      boundaryId: '../../evil',
      layers: null,
      basemap: 'night',
      viewMode: '3d',
    });
    expect(sanitizedQuery).not.toContain('boundary=');
    expect(parseUrlState(sanitizedQuery).boundaryId).toBeNull();
  });

  it('parses lang=en|ceb, rejects invalid values safely, and serializes lang=ceb only', () => {
    expect(parseUrlState('?lang=ceb').lang).toBe('ceb');
    expect(parseUrlState('?lang=en').lang).toBe('en');
    expect(parseUrlState('?lang=fr').lang).toBe('en');
    expect(parseUrlState('?lang=').lang).toBe('en');

    const cebQuery = serializeUrlState({
      pin: null,
      boundaryId: null,
      layers: null,
      basemap: 'night',
      viewMode: '3d',
      lang: 'ceb',
    });
    expect(cebQuery).toContain('lang=ceb');
    expect(parseUrlState(cebQuery).lang).toBe('ceb');

    const enQuery = serializeUrlState({
      pin: null,
      boundaryId: null,
      layers: null,
      basemap: 'night',
      viewMode: '3d',
      lang: 'en',
    });
    expect(enQuery).not.toContain('lang=');
    expect(parseUrlState(enQuery).lang).toBe('en');

    const badQuery = serializeUrlState({
      pin: null,
      boundaryId: null,
      layers: null,
      basemap: 'night',
      viewMode: '3d',
      lang: 'fr' as unknown as TwinUrlState['lang'],
    });
    expect(badQuery).not.toContain('lang=');
    expect(parseUrlState(badQuery).lang).toBe('en');
  });

  it('drops out-of-bounds pin and invalid layers during serialization', () => {
    const query = serializeUrlState({
      pin: { lat: 14.5995, lng: 120.9842 },
      layers: ['flood', 'invalid' as unknown as (typeof ALL_LAYER_IDS)[number]],
      basemap: 'evil' as unknown as TwinUrlState['basemap'],
      viewMode: '9d' as unknown as TwinUrlState['viewMode'],
    });
    expect(parseUrlState(query)).toEqual({
      pin: null,
      boundaryId: null,
      layers: ['flood'],
      basemap: 'night',
      viewMode: '3d',
      lang: 'en',
    });
  });
});
