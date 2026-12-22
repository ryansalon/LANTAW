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
      layers: ['flood', 'volcanic'],
      basemap: 'sat',
      viewMode: '3d',
    });
  });

  it('sanitizes malformed and adversarial query strings without crashing', () => {
    const state = parseUrlState(
      '?lat=abc&lng=999&layers=unknown,flood,__proto__,constructor,toString&basemap=evil&view=4d',
    );

    expect(state).toEqual({
      pin: null,
      layers: ['flood'],
      basemap: 'night',
      viewMode: '3d',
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
      layers: null,
      basemap: 'night',
      viewMode: '3d',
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
      layers: ['flood', 'volcanic', 'quakes', 'terrain_3d'],
      basemap: 'sat',
      viewMode: '2d',
    };

    const query = serializeUrlState(original);
    expect(parseUrlState(query)).toEqual(original);

    const noPin: TwinUrlState = {
      pin: null,
      layers: [...ALL_LAYER_IDS],
      basemap: 'night',
      viewMode: '3d',
    };
    expect(parseUrlState(serializeUrlState(noPin))).toEqual(noPin);

    const defaultLayers: TwinUrlState = {
      pin: null,
      layers: null,
      basemap: 'civic',
      viewMode: '3d',
    };
    expect(parseUrlState(serializeUrlState(defaultLayers))).toEqual(defaultLayers);

    const emptyLayers: TwinUrlState = {
      pin: null,
      layers: [],
      basemap: 'night',
      viewMode: '2d',
    };
    expect(parseUrlState(serializeUrlState(emptyLayers))).toEqual(emptyLayers);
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
      layers: ['flood'],
      basemap: 'night',
      viewMode: '3d',
    });
  });
});
