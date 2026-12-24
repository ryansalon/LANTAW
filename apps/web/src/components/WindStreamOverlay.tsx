import { memo, useEffect, useRef } from 'react';
import { detectDevicePerfProfile } from '../lib/devicePerf';
import { classifyPagasaWind, interpolateWindAt } from '../lib/weatherVisuals';
import { useTwinStore } from '../state/useTwinStore';

interface WindParticle {
  lng: number;
  lat: number;
  age: number;
  maxAge: number;
}

const STATIC_SAMPLE_COUNT = 84;
const MIN_AGE = 42;
const AGE_VARIANCE = 64;
const OFFSCREEN_PAD_PX = 24;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function clampLat(lat: number): number {
  return Math.max(-85, Math.min(85, lat));
}

export const WindStreamOverlay = memo(function WindStreamOverlay() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { mapInstanceRef, telemetry, activeLayers } = useTwinStore();

  const windEnabled = activeLayers.has('weather_wind');
  const points =
    telemetry.weather && telemetry.weather.status !== 'unavailable'
      ? telemetry.weather.data.points
      : [];

  useEffect(() => {
    const canvas = canvasRef.current;
    const map = mapInstanceRef.current;
    if (!canvas || !map || !windEnabled) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const perf = detectDevicePerfProfile();
    const particleCount = perf.windParticleCount;
    const frameIntervalMs = Math.round(1000 / perf.windTargetFps);
    const drawHalo = perf.windDrawHalo;

    let width = 0;
    let height = 0;
    let rafId = 0;
    let lastDrawMs = 0;
    let isMapMoving = false;
    let particles: WindParticle[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      // Soft glowing streamlines look crisp at 1x CSS pixels while cutting
      // GPU/CPU fill-rate work by up to 4x on Retina / HiDPI screens.
      canvas.width = width;
      canvas.height = height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };

    const spawnParticle = (randomizeAge = false): WindParticle | null => {
      const sx = Math.random() * width;
      const sy = Math.random() * height;
      const ll = map.unproject([sx, sy]);
      if (!Number.isFinite(ll.lng) || !Number.isFinite(ll.lat)) return null;
      const maxAge = MIN_AGE + Math.floor(Math.random() * AGE_VARIANCE);
      return {
        lng: ll.lng,
        lat: clampLat(ll.lat),
        age: randomizeAge ? Math.floor(Math.random() * maxAge) : 0,
        maxAge,
      };
    };

    const resetParticles = () => {
      particles = [];
      for (let i = 0; i < particleCount; i += 1) {
        const p = spawnParticle(true);
        if (p) particles.push(p);
      }
    };

    const clearCanvas = () => {
      ctx.clearRect(0, 0, width, height);
    };

    const drawStaticField = () => {
      clearCanvas();
      if (points.length === 0) return;

      const cols = Math.max(6, Math.round(Math.sqrt(STATIC_SAMPLE_COUNT * (width / height))));
      const rows = Math.max(5, Math.round(STATIC_SAMPLE_COUNT / cols));
      const stepX = width / cols;
      const stepY = height / rows;
      const degPerPx = 360 / (512 * Math.pow(2, map.getZoom()));

      ctx.lineCap = 'round';

      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const sx = (c + 0.5) * stepX;
          const sy = (r + 0.5) * stepY;
          const ll = map.unproject([sx, sy]);
          if (!Number.isFinite(ll.lng) || !Number.isFinite(ll.lat)) continue;

          const wind = interpolateWindAt(ll.lat, ll.lng, points);
          if (wind.speedKmh < 0.2) continue;

          const lenPx = Math.min(34, 12 + wind.speedKmh * 0.45);
          const cosLat = Math.max(0.2, Math.cos((ll.lat * Math.PI) / 180));
          const ux = wind.u / wind.speedKmh;
          const vy = wind.v / wind.speedKmh;
          const dLng = ux * lenPx * degPerPx;
          const dLat = vy * lenPx * degPerPx * cosLat;
          const tip = map.project([ll.lng + dLng, clampLat(ll.lat + dLat)]);
          if (!Number.isFinite(tip.x) || !Number.isFinite(tip.y)) continue;

          const dx = tip.x - sx;
          const dy = tip.y - sy;
          const segLen = Math.hypot(dx, dy);
          if (segLen < 2) continue;

          const color = classifyPagasaWind(wind.speedKmh).color;
          ctx.strokeStyle = color;
          ctx.globalAlpha = 0.78;
          ctx.lineWidth = wind.speedKmh >= 39 ? 2.2 : 1.6;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(tip.x, tip.y);
          ctx.stroke();

          // Meteorological wind-barb feathers at tail for stronger winds (PAGASA synoptic style)
          const nx = dx / segLen;
          const ny = dy / segLen;
          if (wind.speedKmh >= 20) {
            const featherLen = wind.speedKmh >= 39 ? 6.5 : 4.5;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx - ny * featherLen - nx * 2, sy + nx * featherLen - ny * 2);
            ctx.stroke();
          }

          const head = 5.5;
          ctx.beginPath();
          ctx.moveTo(tip.x - nx * head - ny * 3.2, tip.y - ny * head + nx * 3.2);
          ctx.lineTo(tip.x, tip.y);
          ctx.lineTo(tip.x - nx * head + ny * 3.2, tip.y - ny * head - nx * 3.2);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      if (document.hidden || isMapMoving) {
        rafId = 0;
        return;
      }

      if (lastDrawMs > 0 && now - lastDrawMs < frameIntervalMs) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const dt = lastDrawMs > 0 ? Math.min(0.06, (now - lastDrawMs) / 1000) : 0.033;
      lastDrawMs = now;

      if (points.length === 0) {
        clearCanvas();
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      ctx.save();
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.90)';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      const zoom = map.getZoom();
      const degPerPx = 360 / (512 * Math.pow(2, zoom));

      ctx.lineCap = 'round';
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        const p0 = map.project([p.lng, p.lat]);
        if (
          p.age >= p.maxAge ||
          !Number.isFinite(p0.x) ||
          !Number.isFinite(p0.y) ||
          p0.x < -OFFSCREEN_PAD_PX ||
          p0.x > width + OFFSCREEN_PAD_PX ||
          p0.y < -OFFSCREEN_PAD_PX ||
          p0.y > height + OFFSCREEN_PAD_PX
        ) {
          const fresh = spawnParticle(false);
          if (fresh) particles[i] = fresh;
          continue;
        }

        const wind = interpolateWindAt(p.lat, p.lng, points);
        if (wind.speedKmh < 0.1) {
          p.age += 2;
          continue;
        }

        const targetPxPerSec = Math.min(132, 26 + wind.speedKmh * 1.9);
        const stepPx = targetPxPerSec * dt;
        const cosLat = Math.max(0.2, Math.cos((p.lat * Math.PI) / 180));
        const nextLng = p.lng + (wind.u / wind.speedKmh) * stepPx * degPerPx;
        const nextLat = clampLat(p.lat + (wind.v / wind.speedKmh) * stepPx * degPerPx * cosLat);
        const p1 = map.project([nextLng, nextLat]);

        if (Number.isFinite(p1.x) && Number.isFinite(p1.y)) {
          const segLen = Math.hypot(p1.x - p0.x, p1.y - p0.y);
          if (segLen > 0.2 && segLen < 56) {
            const life = p.age / p.maxAge;
            const alpha = Math.sin(life * Math.PI) * 0.9;
            const color = classifyPagasaWind(wind.speedKmh).color;

            ctx.strokeStyle = color;
            if (drawHalo) {
              ctx.globalAlpha = alpha * 0.26;
              ctx.lineWidth = wind.speedKmh >= 39 ? 4.8 : wind.speedKmh >= 20 ? 3.8 : 3.0;
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();
            }

            ctx.globalAlpha = alpha;
            ctx.lineWidth = wind.speedKmh >= 39 ? 2.3 : wind.speedKmh >= 20 ? 1.8 : 1.5;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
        }

        p.lng = nextLng;
        p.lat = nextLat;
        p.age += 1;
      }
      ctx.globalAlpha = 1;

      rafId = window.requestAnimationFrame(tick);
    };

    const startAnimation = () => {
      if (prefersReducedMotion()) {
        drawStaticField();
        return;
      }
      if (!document.hidden && !isMapMoving && rafId === 0) {
        lastDrawMs = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const stopAnimation = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onMoveStart = () => {
      isMapMoving = true;
      stopAnimation();
      clearCanvas();
    };

    const onMoveEnd = () => {
      isMapMoving = false;
      if (prefersReducedMotion()) {
        drawStaticField();
      } else {
        clearCanvas();
        resetParticles();
        startAnimation();
      }
    };

    const onResize = () => {
      resize();
      if (prefersReducedMotion()) {
        drawStaticField();
      } else {
        clearCanvas();
        resetParticles();
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopAnimation();
      } else {
        startAnimation();
      }
    };

    resize();
    resetParticles();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    resizeObserver?.observe(canvas);
    window.addEventListener('resize', onResize);
    map.on('movestart', onMoveStart);
    map.on('moveend', onMoveEnd);
    document.addEventListener('visibilitychange', onVisibilityChange);

    startAnimation();

    return () => {
      stopAnimation();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', onResize);
      map.off('movestart', onMoveStart);
      map.off('moveend', onMoveEnd);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearCanvas();
    };
  }, [mapInstanceRef, points, windEnabled]);

  if (!windEnabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[6] h-full w-full"
    />
  );
});
