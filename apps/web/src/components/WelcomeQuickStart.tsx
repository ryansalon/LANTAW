import { CloudRain, Route, Search, X } from 'lucide-react';
import { useState } from 'react';
import { getUiCopy } from '../lib/uiCopy';
import {
  readWelcomeDismissed,
  writeWelcomeDismissed,
} from '../lib/uiPresets';
import { useTwinStore } from '../state/useTwinStore';

export function WelcomeQuickStart() {
  const {
    activeDrawer,
    setActiveDrawer,
    selectedPin,
    selectedBoundaryId,
    lang,
  } = useTwinStore();
  const [dismissed, setDismissed] = useState<boolean>(() => readWelcomeDismissed());
  const copy = getUiCopy(lang).polish;

  if (dismissed || activeDrawer !== null || selectedPin !== null || selectedBoundaryId !== null) {
    return null;
  }

  const handleDismiss = () => {
    writeWelcomeDismissed(true);
    setDismissed(true);
  };

  const handleStart = (drawer: 'search' | 'route' | 'rain') => {
    writeWelcomeDismissed(true);
    setDismissed(true);
    setActiveDrawer(drawer);
  };

  return (
    <aside
      aria-label={copy.welcomeTitle}
      className="lantaw-glass-elevated lantaw-enter-up pointer-events-auto fixed bottom-[106px] left-1/2 z-25 w-[min(460px,calc(100vw-24px))] -translate-x-1/2 rounded-xl p-3.5 max-md:bottom-[104px]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold tracking-[0.02em] text-[#f5f0e0]">
            {copy.welcomeTitle}
          </h2>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#e8e6e0]/84">
            {copy.welcomeBody}
          </p>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label={copy.welcomeDismiss}
          className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-[#9b978e] transition-colors hover:bg-[rgba(245,240,224,0.08)] hover:text-[#f5f0e0]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-1.5 max-sm:grid-cols-1">
        <button
          type="button"
          onClick={() => handleStart('search')}
          className="font-mono-hud inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#d4af37] bg-[rgba(212,175,55,0.16)] px-2 py-2 text-[9px] font-semibold tracking-[0.08em] text-[#f0d060] transition-colors hover:bg-[rgba(212,175,55,0.28)]"
        >
          <Search className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{copy.welcomeCheckBarangay}</span>
        </button>
        <button
          type="button"
          onClick={() => handleStart('route')}
          className="font-mono-hud inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[rgba(0,229,255,0.38)] bg-[rgba(0,229,255,0.1)] px-2 py-2 text-[9px] font-semibold tracking-[0.08em] text-[#80f2ff] transition-colors hover:bg-[rgba(0,229,255,0.2)]"
        >
          <Route className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{copy.welcomePlanRoute}</span>
        </button>
        <button
          type="button"
          onClick={() => handleStart('rain')}
          className="font-mono-hud inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[rgba(245,240,224,0.2)] bg-[rgba(4,4,10,0.55)] px-2 py-2 text-[9px] font-semibold tracking-[0.08em] text-[#e8e6e0] transition-colors hover:border-[#d4af37] hover:text-[#f0d060]"
        >
          <CloudRain className="h-3 w-3 shrink-0 text-[#00e5ff]" aria-hidden="true" />
          <span className="truncate">{copy.welcomeRainStatus}</span>
        </button>
      </div>
    </aside>
  );
}
