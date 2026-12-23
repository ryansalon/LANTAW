import { ChevronDown, ChevronUp, Layers } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getUiCopy } from '../lib/uiCopy';
import { getActiveLegendEntries, type MapLegendEntry } from '../lib/uiPresets';
import { useTwinStore } from '../state/useTwinStore';

function legendLabel(
  key: MapLegendEntry['labelKey'],
  polishCopy: ReturnType<typeof getUiCopy>['polish'],
): string {
  switch (key) {
    case 'flood':
      return polishCopy.legendFlood;
    case 'landslide':
      return polishCopy.legendLandslide;
    case 'stormSurge':
      return polishCopy.legendStormSurge;
    case 'volcanic':
      return polishCopy.legendVolcanic;
    case 'facilities':
      return polishCopy.legendFacilities;
    case 'roads':
      return polishCopy.legendRoads;
    case 'history2001':
      return polishCopy.legendHistory2001;
    case 'history1951':
      return polishCopy.legendHistory1951;
    case 'history1871':
      return polishCopy.legendHistory1871;
  }
}

export function MapLegendStrip() {
  const { activeLayers, lang } = useTwinStore();
  const polishCopy = getUiCopy(lang).polish;
  const [expanded, setExpanded] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1120 : true,
  );

  const entries = useMemo(
    () => getActiveLegendEntries(activeLayers),
    [activeLayers],
  );

  if (entries.length === 0) {
    return null;
  }

  return (
    <aside
      aria-label="Active map color legend"
      className="lantaw-enter-up pointer-events-auto fixed bottom-[136px] left-3.5 z-20 max-w-[270px] max-md:hidden"
    >
      <div className="lantaw-glass rounded-lg px-2 py-1.5">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="font-mono-hud flex w-full cursor-pointer items-center justify-between gap-2 text-[8.5px] font-semibold tracking-[0.14em] text-[#f0d060] transition-colors hover:text-[#f5f0e0]"
        >
          <span className="inline-flex items-center gap-1.5">
            <Layers className="h-3 w-3 text-[#d4af37]" aria-hidden="true" />
            <span>
              {polishCopy.legendToggleLabel} ({entries.length})
            </span>
          </span>
          {expanded ? (
            <ChevronDown className="h-3 w-3 text-[#9b978e]" aria-hidden="true" />
          ) : (
            <ChevronUp className="h-3 w-3 text-[#9b978e]" aria-hidden="true" />
          )}
        </button>

        {expanded && (
          <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-1 border-t border-[rgba(212,175,55,0.16)] pt-1.5">
            {entries.map((entry) => (
              <span
                key={entry.id}
                className="inline-flex items-center gap-1.5 text-[10px] text-[#e8e6e0]/90"
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor: entry.swatch,
                    boxShadow: `0 0 6px ${entry.swatch}88`,
                  }}
                  aria-hidden="true"
                />
                <span>{legendLabel(entry.labelKey, polishCopy)}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
