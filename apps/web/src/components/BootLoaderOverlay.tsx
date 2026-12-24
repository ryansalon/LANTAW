import { Crosshair, FastForward } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTwinStore } from '../state/useTwinStore';

interface BootStep {
  id: string;
  label: string;
  detail: string;
}

const BOOT_STEPS: readonly BootStep[] = [
  {
    id: 'globe',
    label: 'ORBITAL 3D GLOBE & TERRAIN ENGINE',
    detail: 'MapLibre WebGL · Mapterhorn DEM',
  },
  {
    id: 'gis',
    label: 'CAMIGUIN 3D HAZARD MAP',
    detail: '58 PSA Barangays · 13,864 OSM Structures',
  },
  {
    id: 'hazards',
    label: 'HAZARD & WARNING CALIBRATION',
    detail: 'UP NOAH · DOST-PHIVOLCS · PAGASA Scale',
  },
  {
    id: 'telemetry',
    label: 'LIVE OSINT TELEMETRY UPLINK',
    detail: 'Open-Meteo 48h Rain · RainViewer · Seismic',
  },
];

function BootOrbitalEmblem() {
  return (
    <div className="relative flex h-28 w-28 items-center justify-center">
      {/* Outer rotating azimuth ring */}
      <svg
        viewBox="0 0 120 120"
        className="lantaw-orbit-cw absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <circle
          cx="60"
          cy="60"
          r="54"
          fill="none"
          stroke="rgba(212, 175, 55, 0.34)"
          strokeWidth="1"
          strokeDasharray="6 8"
        />
        <circle cx="60" cy="6" r="2.2" fill="#00e5ff" />
        <circle cx="114" cy="60" r="1.6" fill="#f0d060" />
      </svg>

      {/* Inner counter-rotating ring */}
      <svg
        viewBox="0 0 120 120"
        className="lantaw-orbit-ccw absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <circle
          cx="60"
          cy="60"
          r="42"
          fill="none"
          stroke="rgba(0, 229, 255, 0.28)"
          strokeWidth="1"
          strokeDasharray="24 14 4 14"
        />
      </svg>

      {/* LANTAW core volcano crest */}
      <svg
        width="54"
        height="54"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <circle cx="18" cy="18" r="16" stroke="#d4af37" strokeOpacity="0.55" strokeWidth="1" />
        <path
          d="M5.5 22.5C9.5 17 13.5 14 18 14C22.5 14 26.5 17 30.5 22.5"
          stroke="#f0d060"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M9.5 23.5L15.2 14.8L18 11L20.8 14.8L26.5 23.5H9.5Z"
          stroke="#d4af37"
          strokeWidth="1.3"
          strokeLinejoin="round"
          fill="rgba(212, 175, 55, 0.16)"
        />
        <line
          x1="15.2"
          y1="14.8"
          x2="20.8"
          y2="14.8"
          stroke="#f0d060"
          strokeWidth="0.9"
        />
        <circle cx="18" cy="9.2" r="1.8" fill="#00e5ff" />
        <line
          x1="7"
          y1="26"
          x2="29"
          y2="26"
          stroke="#d4af37"
          strokeOpacity="0.4"
          strokeWidth="0.9"
        />
      </svg>
    </div>
  );
}

export function BootLoaderOverlay() {
  const {
    introPhase,
    requestSkipIntro,
    datasetsLoading,
  } = useTwinStore();

  const [bootProgress, setBootProgress] = useState(14);
  const [curtainMounted, setCurtainMounted] = useState(true);

  useEffect(() => {
    if (introPhase !== 'booting') {
      setBootProgress(100);
      const timer = window.setTimeout(() => setCurtainMounted(false), 520);
      return () => window.clearTimeout(timer);
    }

    setCurtainMounted(true);
    const interval = window.setInterval(() => {
      setBootProgress((prev) => {
        const cap = datasetsLoading ? 86 : 96;
        if (prev >= cap) return prev;
        return Math.min(cap, prev + 7);
      });
    }, 110);
    return () => window.clearInterval(interval);
  }, [introPhase, datasetsLoading]);

  // Allow Esc or Space to immediately skip the intro choreography.
  useEffect(() => {
    if (introPhase === 'complete') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === ' ') {
        event.preventDefault();
        requestSkipIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [introPhase, requestSkipIntro]);

  if (introPhase === 'complete') {
    return null;
  }

  const isBooting = introPhase === 'booting';
  const completedStepCount =
    bootProgress >= 92 ? 4 : bootProgress >= 68 ? 3 : bootProgress >= 42 ? 2 : 1;

  const orbitalHeadline =
    introPhase === 'globe'
      ? 'ORBITAL SCAN · ACQUIRING PHILIPPINE ARCHIPELAGO'
      : introPhase === 'locking'
        ? 'TARGET LOCKED · CAMIGUIN ISLAND · 9.1700°N 124.7200°E'
        : 'DESCENDING TO 3D VOLCANIC TERRAIN · NORTHERN MINDANAO';

  return (
    <>
      {/* Phase 1: Full-screen OSIRIS-style tactical boot curtain */}
      {curtainMounted && (
        <div
          role="status"
          aria-live="polite"
          aria-label="Initializing LANTAW Camiguin 3D Hazard Map"
          className={`lantaw-boot-grid fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#04040a] px-6 transition-opacity duration-500 ${
            isBooting ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          <div className="flex w-full max-w-[440px] flex-col items-center text-center">
            <BootOrbitalEmblem />

            <h1 className="font-mono-hud mt-5 text-[28px] font-semibold tracking-[0.42em] text-[#f5f0e0] max-sm:text-[22px] max-sm:tracking-[0.32em]">
              LANTAW
            </h1>
            <p className="font-mono-hud mt-1.5 text-[10px] font-medium tracking-[0.26em] text-[#d4af37]">
              CAMIGUIN 3D HAZARD MAP
            </p>
            <p className="font-mono-hud mt-1 text-[8.5px] tracking-[0.14em] text-[#e8e6e0]/80">
              LOCAL ALERT, NAVIGATION, TERRAIN &amp; AWARENESS WATCH
            </p>
            <p className="mt-0.5 text-[10px] italic text-[#9b978e]">
              Bisaya: &ldquo;to look out and watch over&rdquo;
            </p>

            {/* Progress bar */}
            <div className="mt-7 w-full">
              <div className="font-mono-hud mb-1.5 flex items-center justify-between text-[9px] tracking-[0.16em] text-[#9b978e]">
                <span>INITIALIZING ORBITAL VIEW</span>
                <span className="text-[#f0d060]">{bootProgress}%</span>
              </div>
              <div className="h-[3px] w-full overflow-hidden rounded-full bg-[rgba(245,240,224,0.12)]">
                <div
                  className="h-full rounded-full bg-[#d4af37] shadow-[0_0_12px_rgba(240,208,96,0.75)] transition-[width] duration-200 ease-out"
                  style={{ width: `${bootProgress}%` }}
                />
              </div>
            </div>

            {/* System initialization checklist */}
            <div className="mt-5 w-full space-y-1.5 rounded-xl border border-[rgba(212,175,55,0.2)] bg-[rgba(8,10,20,0.78)] p-3 text-left">
              {BOOT_STEPS.map((step, index) => {
                const ready = index < completedStepCount;
                return (
                  <div
                    key={step.id}
                    className="flex items-center justify-between gap-2 text-[10px]"
                  >
                    <div className="min-w-0">
                      <div
                        className={`font-mono-hud truncate text-[9px] font-semibold tracking-[0.12em] transition-colors ${
                          ready ? 'text-[#f5f0e0]' : 'text-[#9b978e]/70'
                        }`}
                      >
                        {step.label}
                      </div>
                      <div className="truncate text-[9.5px] text-[#9b978e]">
                        {step.detail}
                      </div>
                    </div>
                    <span
                      className={`font-mono-hud shrink-0 rounded border px-1.5 py-0.5 text-[8px] font-semibold tracking-[0.12em] ${
                        ready
                          ? 'border-[rgba(0,230,118,0.4)] bg-[rgba(0,230,118,0.12)] text-[#00e676]'
                          : 'border-[rgba(212,175,55,0.24)] bg-[rgba(212,175,55,0.08)] text-[#d4af37]'
                      }`}
                    >
                      {ready ? 'READY' : 'SYNC'}
                    </span>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={requestSkipIntro}
              className="font-mono-hud mt-6 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[rgba(212,175,55,0.34)] bg-[rgba(8,10,20,0.7)] px-3.5 py-1.5 text-[9.5px] font-semibold tracking-[0.16em] text-[#e8e6e0] transition-colors hover:border-[#f0d060] hover:text-[#f0d060]"
            >
              <FastForward className="h-3 w-3 text-[#d4af37]" aria-hidden="true" />
              <span>SKIP INTRO</span>
            </button>
          </div>
        </div>
      )}

      {/* Phase 2–3: Minimal Orbital Acquisition HUD during Earth → Camiguin descent */}
      {!isBooting && (
        <div className="pointer-events-none fixed inset-0 z-40 flex flex-col items-center justify-between p-5">
          {/* Top-center orbital telemetry status pill */}
          <div className="lantaw-glass lantaw-enter-up inline-flex items-center gap-2 rounded-full border-[rgba(212,175,55,0.42)] px-4 py-1.5">
            <Crosshair
              className={`h-3.5 w-3.5 shrink-0 ${
                introPhase === 'locking' || introPhase === 'zooming'
                  ? 'text-[#00e5ff]'
                  : 'text-[#f0d060]'
              }`}
              aria-hidden="true"
            />
            <span className="font-mono-hud text-[10px] font-semibold tracking-[0.16em] text-[#f5f0e0] max-sm:text-[8.5px]">
              {orbitalHeadline}
            </span>
          </div>

          {/* Center target acquisition brackets during locking/zooming */}
          {(introPhase === 'locking' || introPhase === 'zooming') && (
            <div
              className={`relative h-28 w-28 transition-all duration-500 ${
                introPhase === 'zooming' ? 'scale-75 opacity-60' : 'scale-100 opacity-95'
              }`}
              aria-hidden="true"
            >
              <span className="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-[#f0d060]" />
              <span className="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-[#f0d060]" />
              <span className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-[#f0d060]" />
              <span className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-[#f0d060]" />
            </div>
          )}

          {/* Bottom-center skip pill */}
          <button
            type="button"
            onClick={requestSkipIntro}
            className="lantaw-glass font-mono-hud pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 rounded-full border-[rgba(212,175,55,0.42)] px-3.5 py-1.5 text-[9.5px] font-semibold tracking-[0.16em] text-[#f0d060] transition-colors hover:border-[#f0d060] hover:bg-[rgba(212,175,55,0.16)]"
          >
            <FastForward className="h-3 w-3" aria-hidden="true" />
            <span>SKIP INTRO · ESC</span>
          </button>
        </div>
      )}
    </>
  );
}
