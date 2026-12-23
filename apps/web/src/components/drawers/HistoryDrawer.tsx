import {
  AGENCY_LINKS,
  FLY_TO_PRESETS,
  getDisclaimer,
} from '@lantaw/core';
import { AlertTriangle, Clock, ExternalLink, History } from 'lucide-react';
import { useMemo } from 'react';
import {
  getHistoricalEraZones,
  type HistoricalEraSelection,
} from '../../lib/simulators';
import { getUiCopy } from '../../lib/uiCopy';
import { useTwinStore } from '../../state/useTwinStore';

export function HistoryDrawer() {
  const {
    datasets,
    historicalEra,
    setHistoricalEra,
    activeLayers,
    setLayerGroup,
    mapControllerRef,
    lang,
  } = useTwinStore();

  const copy = getUiCopy(lang);

  const eraOptions: readonly { id: HistoricalEraSelection; label: string }[] = [
    { id: 'present', label: copy.history.eraPresent },
    { id: '2001', label: copy.history.era2001 },
    { id: '1951', label: copy.history.era1951 },
    { id: '1871', label: copy.history.era1871 },
  ];

  const activeZones = useMemo(
    () => getHistoricalEraZones(historicalEra, datasets?.history ?? null),
    [historicalEra, datasets],
  );

  const railOverlayLabels = useMemo(() => {
    const labels: string[] = [];
    if (activeLayers.has('history_2001')) labels.push(copy.history.overlay2001Label);
    if (activeLayers.has('history_1951')) labels.push(copy.history.overlay1951Label);
    if (activeLayers.has('history_1871')) labels.push(copy.history.overlay1871Label);
    return labels;
  }, [
    activeLayers,
    copy.history.overlay2001Label,
    copy.history.overlay1871Label,
    copy.history.overlay1951Label,
  ]);

  const handleSelectEra = (era: HistoricalEraSelection) => {
    setHistoricalEra(era);

    if (era === '2001') {
      setLayerGroup(['history_2001'], true);
      setLayerGroup(['history_1951', 'history_1871'], false);
      // Frame Barangay Hubangon and the eastern Mahinog river basin up toward the slopes.
      mapControllerRef.current?.flyTo({
        lat: 9.168,
        lng: 124.768,
        zoom: 13.4,
        pitch: 56,
        bearing: -112,
      });
      return;
    }

    if (era === '1951') {
      setLayerGroup(['history_1951'], true);
      setLayerGroup(['history_2001', 'history_1871'], false);
      const hibok = FLY_TO_PRESETS.find((preset) => preset.id === 'hibok-hibok');
      // Frame the Mt. Hibok-Hibok summit and NE flank impact zone together.
      mapControllerRef.current?.flyTo({
        lat: hibok ? hibok.lat + 0.015 : 9.218,
        lng: hibok ? hibok.lng + 0.019 : 124.692,
        zoom: 12.6,
        pitch: 58,
        bearing: -28,
      });
      return;
    }

    if (era === '1871') {
      setLayerGroup(['history_1871'], true);
      setLayerGroup(['history_2001', 'history_1951'], false);
      const sunken = FLY_TO_PRESETS.find((preset) => preset.id === 'sunken-cemetery');
      mapControllerRef.current?.flyTo({
        lat: sunken?.lat ?? 9.1938,
        lng: sunken?.lng ?? 124.6335,
        zoom: 13.2,
        pitch: sunken?.pitch ?? 55,
        bearing: sunken?.bearing ?? 50,
      });
      return;
    }

    setLayerGroup(['history_2001', 'history_1951', 'history_1871'], false);
    mapControllerRef.current?.resetIslandView();
  };

  return (
    <div className="space-y-3">
      {/* Segmented OSIRIS gold scrubber */}
      <div
        role="group"
        aria-label={copy.history.selectorAriaLabel}
        className="grid grid-cols-2 gap-1 rounded-lg border border-[rgba(212,175,55,0.28)] bg-[rgba(4,4,10,0.6)] p-1"
      >
        {eraOptions.map((option) => {
          const active = historicalEra === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={active}
              onClick={() => handleSelectEra(option.id)}
              className={`font-mono-hud cursor-pointer rounded-md border px-1.5 py-2 text-[8.5px] font-semibold leading-tight tracking-[0.06em] transition-colors ${
                active
                  ? 'border-[#d4af37] bg-[rgba(212,175,55,0.2)] text-[#f0d060] shadow-[0_0_10px_rgba(212,175,55,0.16)]'
                  : 'border-transparent text-[#9b978e] hover:bg-[rgba(245,240,224,0.06)] hover:text-[#f5f0e0]'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {/* Prominent illustrative disclaimer banner */}
      <div className="flex items-start gap-2 rounded-lg border border-[rgba(255,149,0,0.44)] bg-[rgba(255,149,0,0.1)] p-2.5 text-[10.5px] leading-snug text-[#ffc978]">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#ff9500]" />
        <span className="font-mono-hud text-[9.5px] font-semibold tracking-[0.06em]">
          {copy.history.illustrativeDisclaimer}
        </span>
      </div>

      {historicalEra === 'present' ? (
        <div className="space-y-2.5 rounded-lg border border-[rgba(212,175,55,0.2)] bg-[rgba(4,4,10,0.48)] p-3.5">
          <div className="flex items-center gap-2 text-[#f0d060]">
            <Clock className="h-4 w-4 shrink-0" />
            <span className="font-mono-hud text-[10px] font-semibold tracking-[0.14em]">
              {copy.history.presentBaselineTitle}
            </span>
          </div>
          <p className="text-[11.5px] leading-relaxed text-[#e8e6e0]/86">
            {copy.history.presentBaselineBody}
          </p>
          {railOverlayLabels.length > 0 && (
            <div className="rounded border border-[rgba(0,229,255,0.28)] bg-[rgba(0,229,255,0.07)] px-2.5 py-1.5 text-[10.5px] text-[#80f2ff]">
              {copy.history.activeOverlayPrefix} {railOverlayLabels.join(' · ')}
            </div>
          )}
        </div>
      ) : activeZones.length === 0 ? (
        <div className="rounded-lg border border-[rgba(245,240,224,0.12)] bg-[rgba(4,4,10,0.48)] p-3 text-[11px] text-[#9b978e]">
          {copy.history.emptyEraPrefix} {historicalEra}.
        </div>
      ) : (
        <div className="space-y-2.5">
          {activeZones.map((zone) => {
            const era = zone.properties.era;
            const is2001 = era === '2001';
            const is1951 = era === '1951';
            const cardTone = is2001
              ? 'border-[rgba(0,229,255,0.48)] bg-[rgba(0,184,212,0.09)]'
              : is1951
                ? 'border-[rgba(255,87,34,0.48)] bg-[rgba(255,87,34,0.08)]'
                : 'border-[rgba(179,136,255,0.48)] bg-[rgba(179,136,255,0.08)]';
            const iconTone = is2001
              ? 'text-[#00e5ff]'
              : is1951
                ? 'text-[#ff7043]'
                : 'text-[#b388ff]';
            const badgeTone = is2001
              ? 'text-[#80f2ff]'
              : is1951
                ? 'text-[#ff8a65]'
                : 'text-[#d1c4e9]';
            const sourceLink = is2001 ? AGENCY_LINKS.UP_NOAH : AGENCY_LINKS.PHIVOLCS;
            const sourceLinkLabel = is2001 ? 'UP NOAH' : 'DOST-PHIVOLCS';
            return (
              <article
                key={zone.properties.id}
                className={`space-y-2.5 rounded-lg border p-3.5 ${cardTone}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <History className={`h-3.5 w-3.5 shrink-0 ${iconTone}`} />
                    <span
                      className={`font-mono-hud text-[9.5px] font-semibold tracking-[0.14em] ${badgeTone}`}
                    >
                      {copy.history.eraBadgePrefix} {zone.properties.year}
                    </span>
                  </div>
                  <span className="font-mono-hud rounded border border-[rgba(255,149,0,0.38)] bg-[rgba(255,149,0,0.12)] px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-[0.08em] text-[#ffb347]">
                    {copy.history.illustrativeBadge}
                  </span>
                </div>

                <h3 className="text-[13px] font-semibold leading-snug text-[#f5f0e0]">
                  {zone.properties.title}
                </h3>

                <p className="text-[11.5px] leading-relaxed text-[#e8e6e0]/90">
                  {zone.properties.summary}
                </p>

                <div className="rounded-md border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.48)] p-2.5">
                  <div className="font-mono-hud text-[8.5px] tracking-[0.14em] text-[#f0d060]">
                    {copy.history.impactNotesHeading}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#e8e6e0]/84">
                    {zone.properties.impact_notes}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(245,240,224,0.08)] pt-2 text-[10px] text-[#9b978e]">
                  <span>{zone.properties.source}</span>
                  <a
                    href={sourceLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono-hud inline-flex shrink-0 items-center gap-1 rounded border border-[rgba(212,175,55,0.34)] px-1.5 py-0.5 text-[8.5px] text-[#f0d060] transition-colors hover:border-[#f0d060] hover:bg-[rgba(212,175,55,0.12)]"
                  >
                    <span>{sourceLinkLabel}</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="rounded-lg border border-[rgba(245,240,224,0.08)] bg-[rgba(4,4,10,0.42)] p-2.5 text-[10px] leading-relaxed text-[#9b978e]">
        {getDisclaimer(lang)}
      </div>
    </div>
  );
}
