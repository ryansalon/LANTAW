import { describe, expect, it } from 'vitest';
import { computeDevicePerfProfile } from '../src/lib/devicePerf';

describe('computeDevicePerfProfile', () => {
  it('caps Retina/HiDPI pixelRatio and throttles hover polling on standard desktops', () => {
    const profile = computeDevicePerfProfile({
      viewportWidth: 1920,
      devicePixelRatio: 2.5,
      hardwareConcurrency: 8,
      deviceMemoryGb: 16,
      reducedMotion: false,
    });
    expect(profile.tier).toBe('standard');
    expect(profile.mapPixelRatio).toBe(1.5);
    expect(profile.antialias).toBe(true);
    expect(profile.windTargetFps).toBe(30);
    expect(profile.cursorThrottleMs).toBeGreaterThanOrEqual(80);
  });

  it('drops into low-power profile on mobile viewports or constrained CPUs/RAM', () => {
    const mobile = computeDevicePerfProfile({
      viewportWidth: 390,
      devicePixelRatio: 3,
      hardwareConcurrency: 6,
    });
    expect(mobile.tier).toBe('low');
    expect(mobile.mapPixelRatio).toBe(1.25);
    expect(mobile.antialias).toBe(false);
    expect(mobile.windParticleCount).toBeLessThan(80);
    expect(mobile.windDrawHalo).toBe(false);
    expect(mobile.cursorThrottleMs).toBeGreaterThanOrEqual(150);

    const lowCoreLaptop = computeDevicePerfProfile({
      viewportWidth: 1366,
      devicePixelRatio: 2,
      hardwareConcurrency: 4,
      deviceMemoryGb: 4,
    });
    expect(lowCoreLaptop.tier).toBe('low');
    expect(lowCoreLaptop.antialias).toBe(false);
    expect(lowCoreLaptop.mapPixelRatio).toBe(1.25);
  });
});
