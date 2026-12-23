import { useEffect, useRef } from 'react';
import { interpolateWindAt, windSpeedColor } from '../lib/weatherVisuals';
import { useTwinStore } from '../state/useTwinStore';

interface WindParticle {
  lng: number;
  lat: number;
  age: number;
  maxAge: number;
}

const PARTICLE_COUNT = 160;
const STATIC_SAMPLE_COUNT = 96;
const MIN_AGE = 42;
const AGE_VARIANCE = 68;
const OFFSCREEN_PAD_PX = 24;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function clampLat(lat: number): number {
  return Math.max(-85, Math.min(85, lat));
}

export function WindStreamOverlay() {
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

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let rafId = 0;
    let lastMs = 0;
    let particles: WindParticle[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
      for (let i = 0; i < PARTICLE_COUNT; i += 1) {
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

          const color = windSpeedColor(wind.speedKmh);
          ctx.strokeStyle = color;
          ctx.globalAlpha = 0.72;
          ctx.lineWidth = wind.speedKmh > 25 ? 2 : 1.5;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(tip.x, tip.y);
          ctx.stroke();

          // Small chevron head indicating downwind flow
          const nx = dx / segLen;
          const ny = dy / segLen;
          const head = 5;
          ctx.beginPath();
          ctx.moveTo(tip.x - nx * head - ny * 3, tip.y - ny * head + nx * 3);
          ctx.lineTo(tip.x, tip.y);
          ctx.lineTo(tip.x - nx * head + ny * 3, tip.y - ny * head - nx * 3);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }

      if (points.length === 0) {
        clearCanvas();
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const dt = lastMs > 0 ? Math.min(0.05, (now - lastMs) / 1000) : 0.016;
      lastMs = now;

      // Fade existing streamline trails toward transparent so basemap stays crisp.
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
          if (segLen > 0.2 && segLen < 48) {
            const life = p.age / p.maxAge;
            const alpha = Math.sin(life * Math.PI) * 0.85;
            const color = windSpeedColor(wind.speedKmh);

            // Soft outer halo stroke (zero shadowBlur overhead)
            ctx.strokeStyle = color;
            ctx.globalAlpha = alpha * 0.24;
            ctx.lineWidth = wind.speedKmh >= 25 ? 4.2 : 3.2;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();

            // Crisp luminous core streamline
            ctx.globalAlpha = alpha;
            ctx.lineWidth = wind.speedKmh >= 25 ? 1.9 : 1.4;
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
      if (!document.hidden && rafId === 0) {
        lastMs = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const stopAnimation = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onMove = () => {
      clearCanvas();
    };

    const onMoveEnd = () => {
      if (prefersReducedMotion()) {
        drawStaticField();
      } else {
        clearCanvas();
        resetParticles();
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
    map.on('move', onMove);
    map.on('moveend', onMoveEnd);
    document.addEventListener('visibilitychange', onVisibilityChange);

    startAnimation();

    return () => {
      stopAnimation();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', onResize);
      map.off('move', onMove);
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
}
