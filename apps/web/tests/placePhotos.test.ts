import { isWithinCamiguinBounds } from '@lantaw/core';
import { describe, expect, it } from 'vitest';
import {
  CAMIGUIN_PHOTO_LANDMARKS,
  isLikelyPhotographUrl,
  matchCamiguinLandmark,
  matchesRequiredTitleTokens,
} from '../src/lib/placePhotos';

describe('placePhotos', () => {
  it('recognizes Camiguin Airport, White Island, Mantigue Island, and Sunken Cemetery from map clicks', () => {
    expect(matchCamiguinLandmark(9.2534, 124.707)?.id).toBe('camiguin-airport');
    expect(matchCamiguinLandmark(9.2578, 124.6558)?.id).toBe('white-island');
    expect(matchCamiguinLandmark(9.1717, 124.8253)?.id).toBe('mantigue-island');
    expect(matchCamiguinLandmark(9.1938, 124.6335)?.id).toBe('sunken-cemetery');
    expect(matchCamiguinLandmark(9.139, 124.7942)?.id).toBe('benoni-port');

    // Open water far from any landmark returns null
    expect(matchCamiguinLandmark(9.05, 124.58)).toBeNull();
  });

  it('keeps all curated photo landmarks inside CAMIGUIN_BBOX with verified category or strict token rules', () => {
    expect(CAMIGUIN_PHOTO_LANDMARKS.length).toBeGreaterThanOrEqual(12);
    for (const spot of CAMIGUIN_PHOTO_LANDMARKS) {
      expect(isWithinCamiguinBounds({ lat: spot.lat, lng: spot.lng })).toBe(true);
      expect(spot.radiusMeters).toBeGreaterThan(200);
      expect(
        Boolean(spot.commonsCategory || spot.verifiedFiles?.length || spot.requiredTitleTokens?.length),
      ).toBe(true);
    }
  });

  it('strictly rejects unrelated search results via requiredTitleTokens', () => {
    const airport = CAMIGUIN_PHOTO_LANDMARKS.find((s) => s.id === 'camiguin-airport')!;
    expect(
      matchesRequiredTitleTokens(
        'Camiguin Airport Terminal Building',
        null,
        airport.requiredTitleTokens,
      ),
    ).toBe(true);
    expect(
      matchesRequiredTitleTokens(
        'Random Beach Sunset in Bohol',
        'Sunset photo',
        airport.requiredTitleTokens,
      ),
    ).toBe(false);

    const benoni = CAMIGUIN_PHOTO_LANDMARKS.find((s) => s.id === 'benoni-port')!;
    expect(
      matchesRequiredTitleTokens('Benoni Port Ferry Camiguin', null, benoni.requiredTitleTokens),
    ).toBe(true);
    expect(
      matchesRequiredTitleTokens('Manila Pier 15', 'Port in Philippines', benoni.requiredTitleTokens),
    ).toBe(false);
  });

  it('filters out SVG maps, seals, flags, and non-photographic Wikimedia files', () => {
    expect(
      isLikelyPhotographUrl(
        'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Camiguin_Airport.jpg/640px-Camiguin_Airport.jpg',
        'File:Camiguin Airport.jpg',
      ),
    ).toBe(true);
    expect(
      isLikelyPhotographUrl(
        'https://upload.wikimedia.org/wikipedia/commons/1/12/Ph_locator_camiguin_mambajao.png',
        'File:Ph locator camiguin mambajao.png',
      ),
    ).toBe(false);
    expect(
      isLikelyPhotographUrl(
        'https://upload.wikimedia.org/wikipedia/commons/a/aa/Seal_of_Camiguin.svg',
        'File:Seal of Camiguin.svg',
      ),
    ).toBe(false);
    expect(isLikelyPhotographUrl('not-a-url')).toBe(false);
  });
});
