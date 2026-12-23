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
 * Multi-stage orbital camera choreography:
 * 1. `start`: Full 3D Earth globe suspended in space over Asia / Western Pacific.
 * 2. `globeSpin`: Smooth orbital pan toward the Philippine archipelago.
 * 3. `targetLock`: Regional target acquisition over Mindanao & Camiguin.
 * 4. `descent`: Dramatic 3D descent onto Camiguin Island's volcanic terrain.
 */
export const INTRO_WAYPOINTS = {
  start: {
    center: [92, 18] as [number, number],
    zoom: 1.45,
    pitch: 0,
    bearing: 0,
    durationMs: 0,
  },
  globeSpin: {
    center: [120.8, 12.6] as [number, number],
    zoom: 2.85,
    pitch: 14,
    bearing: -4,
    durationMs: 1550,
  },
  targetLock: {
    center: [CAMIGUIN_CENTER.lng, CAMIGUIN_CENTER.lat] as [number, number],
    zoom: 5.9,
    pitch: 28,
    bearing: -10,
    durationMs: 1050,
  },
  descent: {
    center: [CAMIGUIN_CENTER.lng, CAMIGUIN_CENTER.lat] as [number, number],
    zoom: 11.6,
    pitch: 55,
    bearing: -18,
    durationMs: 2450,
  },
} as const satisfies Record<string, IntroCameraWaypoint>;

export const INTRO_BOOT_MIN_MS = 1250;
export const INTRO_BOOT_MAX_MS = 2800;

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
