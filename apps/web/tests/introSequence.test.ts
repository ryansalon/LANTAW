import { CAMIGUIN_CENTER, isWithinCamiguinBounds } from '@lantaw/core';
import { describe, expect, it } from 'vitest';
import {
  buildIntroBeaconGeoJson,
  INTRO_WAYPOINTS,
  shouldSkipIntroOnLoad,
} from '../src/lib/introSequence';

describe('introSequence', () => {
  it('progresses monotonically from full Earth globe view down to Camiguin 3D terrain', () => {
    expect(INTRO_WAYPOINTS.start.zoom).toBeLessThan(2);
    expect(INTRO_WAYPOINTS.globeSpin.zoom).toBeGreaterThan(INTRO_WAYPOINTS.start.zoom);
    expect(INTRO_WAYPOINTS.targetLock.zoom).toBeGreaterThan(INTRO_WAYPOINTS.globeSpin.zoom);
    expect(INTRO_WAYPOINTS.descent.zoom).toBeGreaterThan(INTRO_WAYPOINTS.targetLock.zoom);
    expect(INTRO_WAYPOINTS.descent.pitch).toBeGreaterThan(40);

    const [lng, lat] = INTRO_WAYPOINTS.descent.center;
    expect(lng).toBeCloseTo(CAMIGUIN_CENTER.lng, 4);
    expect(lat).toBeCloseTo(CAMIGUIN_CENTER.lat, 4);
    expect(isWithinCamiguinBounds({ lat, lng })).toBe(true);
  });

  it('skips intro for reduced motion or deep-linked pin/boundary URLs', () => {
    expect(
      shouldSkipIntroOnLoad({
        reducedMotion: false,
        hasInitialPin: false,
        hasInitialBoundary: false,
      }),
    ).toBe(false);

    expect(
      shouldSkipIntroOnLoad({
        reducedMotion: true,
        hasInitialPin: false,
        hasInitialBoundary: false,
      }),
    ).toBe(true);

    expect(
      shouldSkipIntroOnLoad({
        reducedMotion: false,
        hasInitialPin: true,
        hasInitialBoundary: false,
      }),
    ).toBe(true);

    expect(
      shouldSkipIntroOnLoad({
        reducedMotion: false,
        hasInitialPin: false,
        hasInitialBoundary: true,
      }),
    ).toBe(true);
  });

  it('places the orbital target beacon on Camiguin Island center', () => {
    const fc = buildIntroBeaconGeoJson();
    expect(fc.features).toHaveLength(1);
    const [lng, lat] = fc.features[0].geometry.coordinates;
    expect(lng).toBeCloseTo(CAMIGUIN_CENTER.lng, 4);
    expect(lat).toBeCloseTo(CAMIGUIN_CENTER.lat, 4);
  });
});
