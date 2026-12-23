import { isWithinCamiguinBounds } from '@lantaw/core';
import { describe, expect, it } from 'vitest';
import {
  buildGoogleStreetViewEmbedUrl,
  buildGoogleStreetViewExternalUrl,
  CAMIGUIN_STREET_SPOTS,
  getGoogleMapsEmbedApiKey,
  STREET_LEVEL_CAMERA_PITCH,
  STREET_LEVEL_CAMERA_ZOOM,
} from '../src/lib/streetView';

describe('streetView helpers', () => {
  it('builds a keyless Google Maps 360° Street View URL with normalized camera parameters', () => {
    const url = buildGoogleStreetViewExternalUrl(9.2504123, 124.7219456, {
      heading: 380,
      pitch: 12,
      fov: 90,
    });
    const parsed = new URL(url);
    expect(parsed.origin).toBe('https://www.google.com');
    expect(parsed.searchParams.get('api')).toBe('1');
    expect(parsed.searchParams.get('map_action')).toBe('pano');
    expect(parsed.searchParams.get('viewpoint')).toBe('9.250412,124.721946');
    expect(parsed.searchParams.get('heading')).toBe('20');
    expect(parsed.searchParams.get('pitch')).toBe('12');
    expect(parsed.searchParams.get('fov')).toBe('90');
  });

  it('returns null for embed URL when API key is unset or blank, and builds a valid embed URL when provided', () => {
    expect(getGoogleMapsEmbedApiKey('')).toBeNull();
    expect(getGoogleMapsEmbedApiKey('   ')).toBeNull();
    expect(getGoogleMapsEmbedApiKey(undefined)).toBeNull();
    expect(buildGoogleStreetViewEmbedUrl(9.1678, 124.7832, null)).toBeNull();
    expect(buildGoogleStreetViewEmbedUrl(9.1678, 124.7832, '   ')).toBeNull();

    const embed = buildGoogleStreetViewEmbedUrl(9.1678, 124.7832, 'AIza-demo-key', {
      heading: -45,
      pitch: 5,
    });
    expect(embed).not.toBeNull();
    const parsed = new URL(embed!);
    expect(parsed.pathname).toBe('/maps/embed/v1/streetview');
    expect(parsed.searchParams.get('key')).toBe('AIza-demo-key');
    expect(parsed.searchParams.get('location')).toBe('9.167800,124.783200');
    expect(parsed.searchParams.get('heading')).toBe('315');
    expect(parsed.searchParams.get('pitch')).toBe('5');
  });

  it('keeps all curated Camiguin road viewpoints inside CAMIGUIN_BBOX with realistic ground camera defaults', () => {
    expect(CAMIGUIN_STREET_SPOTS.length).toBeGreaterThanOrEqual(6);
    expect(STREET_LEVEL_CAMERA_ZOOM).toBeGreaterThanOrEqual(17);
    expect(STREET_LEVEL_CAMERA_PITCH).toBeGreaterThanOrEqual(65);

    for (const spot of CAMIGUIN_STREET_SPOTS) {
      expect(isWithinCamiguinBounds({ lat: spot.lat, lng: spot.lng })).toBe(true);
      expect(spot.heading).toBeGreaterThanOrEqual(0);
      expect(spot.heading).toBeLessThan(360);
    }
  });
});
