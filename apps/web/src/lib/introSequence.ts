import { CAMIGUIN_CENTER } from '@lantaw/core';
import type { FeatureCollection, Point } from 'geojson';

export type IntroPhase = 'booting' | 'globe' | 'locking' | 'zooming' | 'complete';

export interface IntroCameraWaypoint {
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
  durationMs: number;
}

/**
 * Multi-stage orbital camera choreography with a true globe spin first:
 * 1. `start`: Whole 3D Earth in space (~105° west of the Philippines).
 * 2. `globeSpin`: Pure orbital planet spin across the Indian Ocean & Asia into the Philippines.
 * 3. `targetLock`: Crisp target acquisition over Mindanao & Camiguin.
 * 4. `descent`: Fast, dramatic 3D dive onto Camiguin Island's volcanic terrain.
 */
export const INTRO_WAYPOINTS = {
  start: {
    center: [18, 18] as [number, number],
    zoom: 1.5,
    pitch: 0,
    bearing: 0,
    durationMs: 0,
  },
  globeSpin: {
    center: [122.5, 11.8] as [number, number],
    zoom: 1.85,
    pitch: 8,
    bearing: -4,
    durationMs: 2100,
  },
  targetLock: {
    center: [CAMIGUIN_CENTER.lng, CAMIGUIN_CENTER.lat] as [number, number],
    zoom: 6.2,
    pitch: 28,
    bearing: -10,
    durationMs: 780,
  },
  descent: {
    center: [CAMIGUIN_CENTER.lng, CAMIGUIN_CENTER.lat] as [number, number],
    zoom: 11.6,
    pitch: 55,
    bearing: -18,
    durationMs: 1850,
  },
} as const satisfies Record<string, IntroCameraWaypoint>;

export const INTRO_BOOT_MIN_MS = 1050;
export const INTRO_BOOT_MAX_MS = 2600;
export const INTRO_LOCK_HOLD_MS = 140;

/** Smooth sinusoidal ease-in-out for realistic planetary spin. */
export function globeSpinEasing(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return -(Math.cos(Math.PI * clamped) - 1) / 2;
}

export function shouldSkipIntroOnLoad(opts: {
  reducedMotion: boolean;
  hasInitialPin: boolean;
  hasInitialBoundary: boolean;
}): boolean {
  return opts.reducedMotion || opts.hasInitialPin || opts.hasInitialBoundary;
}

export function buildIntroBeaconGeoJson(): FeatureCollection<Point, { label: string }> {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { label: 'CAMIGUIN' },
        geometry: {
          type: 'Point',
          coordinates: [CAMIGUIN_CENTER.lng, CAMIGUIN_CENTER.lat],
        },
      },
    ],
  };
}
