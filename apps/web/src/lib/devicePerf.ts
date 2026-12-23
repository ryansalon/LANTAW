export interface DevicePerfProfile {
  tier: 'low' | 'standard';
  /** Capped WebGL canvas pixelRatio to prevent 4x-9x overdraw on Retina/mobile GPUs. */
  mapPixelRatio: number;
  /** Disable WebGL MSAA on constrained/mobile GPUs for smooth 3D terrain panning. */
  antialias: boolean;
  /** Max cached raster/vector tiles in MapLibre memory. */
  maxTileCacheSize: number;
  /** Wind streamline Canvas2D particle count. */
  windParticleCount: number;
  /** Target FPS for WindStreamOverlay Canvas2D loop. */
  windTargetFps: number;
  /** Draw soft outer halo behind each wind particle (disabled on low-tier GPUs). */
  windDrawHalo: boolean;
  /** Minimum interval (ms) between cursor telemetry & hover hit-test flushes. */
  cursorThrottleMs: number;
}

export interface DeviceHints {
  viewportWidth: number;
  devicePixelRatio: number;
  hardwareConcurrency?: number;
  deviceMemoryGb?: number;
  reducedMotion?: boolean;
}

export function computeDevicePerfProfile(hints: DeviceHints): DevicePerfProfile {
  const dpr = Number.isFinite(hints.devicePixelRatio) && hints.devicePixelRatio > 0
    ? hints.devicePixelRatio
    : 1;
  const isNarrow = hints.viewportWidth > 0 && hints.viewportWidth < 900;
  const lowCores =
    typeof hints.hardwareConcurrency === 'number' &&
    hints.hardwareConcurrency > 0 &&
    hints.hardwareConcurrency <= 4;
  const lowMemory =
    typeof hints.deviceMemoryGb === 'number' &&
    hints.deviceMemoryGb > 0 &&
    hints.deviceMemoryGb <= 4;

  const isLow = Boolean(isNarrow || lowCores || lowMemory || hints.reducedMotion);

  if (isLow) {
    return {
      tier: 'low',
      mapPixelRatio: Math.min(dpr, 1.25),
      antialias: false,
      maxTileCacheSize: 32,
      windParticleCount: 64,
      windTargetFps: 24,
      windDrawHalo: false,
      cursorThrottleMs: 160,
    };
  }

  return {
    tier: 'standard',
    mapPixelRatio: Math.min(dpr, 1.5),
    antialias: true,
    maxTileCacheSize: 56,
    windParticleCount: 108,
    windTargetFps: 30,
    windDrawHalo: true,
    cursorThrottleMs: 100,
  };
}

export function detectDevicePerfProfile(): DevicePerfProfile {
  if (typeof window === 'undefined') {
    return computeDevicePerfProfile({ viewportWidth: 1440, devicePixelRatio: 1 });
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const reducedMotion = Boolean(
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  return computeDevicePerfProfile({
    viewportWidth: window.innerWidth,
    devicePixelRatio: window.devicePixelRatio || 1,
    hardwareConcurrency: nav.hardwareConcurrency,
    deviceMemoryGb: nav.deviceMemory,
    reducedMotion,
  });
}
