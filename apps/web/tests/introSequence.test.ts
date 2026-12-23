import { CAMIGUIN_CENTER, isWithinCamiguinBounds } from '@lantaw/core';
import { describe, expect, it } from 'vitest';
import {
  buildIntroBeaconGeoJson,
  globeSpinEasing,
  INTRO_WAYPOINTS,
  shouldSkipIntroOnLoad,
} from '../src/lib/introSequence';

describe('introSequence', () => {
  it('spins the whole Earth first (~100°+ rotation at space zoom) then locks and descends to Camiguin', () => {
    expect(INTRO_WAYPOINTS.start.zoom).toBeLessThan(2);
    expect(INTRO_WAYPOINTS.globeSpin.zoom).toBeLessThan(2.2);
    const spinLongitudeDelta =
      INTRO_WAYPOINTS.globeSpin.center[0] - INTRO_WAYPOINTS.start.center[0];
    expect(spinLongitudeDelta).toBeGreaterThanOrEqual(90);

    expect(INTRO_WAYPOINTS.targetLock.zoom).toBeGreaterThan(INTRO_WAYPOINTS.globeSpin.zoom);
    expect(INTRO_WAYPOINTS.descent.zoom).toBeGreaterThan(INTRO_WAYPOINTS.targetLock.zoom);
    expect(INTRO_WAYPOINTS.descent.pitch).toBeGreaterThan(40);

    // Total active camera sequence stays snappy (~4.7s)
    const totalMotionMs =
      INTRO_WAYPOINTS.globeSpin.durationMs +
      INTRO_WAYPOINTS.targetLock.durationMs +
      INTRO_WAYPOINTS.descent.durationMs;
    expect(totalMotionMs).toBeLessThanOrEqual(5200);

    expect(globeSpinEasing(0)).toBeCloseTo(0, 6);
    expect(globeSpinEasing(0.5)).toBeCloseTo(0.5, 6);
    expect(globeSpinEasing(1)).toBeCloseTo(1, 6);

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
