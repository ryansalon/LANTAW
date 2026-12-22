import { getDisclaimer } from '@lantaw/core';
import { AlertTriangle, Layers, Waves } from 'lucide-react';
import {
  clampSurgeMeters,
  SURGE_ADVISORY_BANDS,
  SURGE_MAX_METERS,
  SURGE_MIN_METERS,
  SURGE_PRESET_METERS,
  SURGE_STEP_METERS,
  type SurgeAdvisoryBand,
} from '../../lib/simulators';
import { getUiCopy, type UiCopy } from '../../lib/uiCopy';
import { useTwinStore } from '../../state/useTwinStore';

function getLocalizedBand(code: SurgeAdvisoryBand['code'], copy: UiCopy) {
  switch (code) {
    case 'SSA 1':
      return {
        label: copy.surge.ssa1Label,
        summaryLabel: copy.surge.ssa1Summary,
        range: copy.surge.ssa1Range,
        detail: copy.surge.ssa1Detail,
      };
    case 'SSA 2':
      return {
        label: copy.surge.ssa2Label,
        summaryLabel: copy.surge.ssa2Summary,
        range: copy.surge.ssa2Range,
        detail: copy.surge.ssa2Detail,
      };
    case 'SSA 3':
      return {
        label: copy.surge.ssa3Label,
        summaryLabel: copy.surge.ssa3Summary,
        range: copy.surge.ssa3Range,
        detail: copy.surge.ssa3Detail,
      };
    case 'SSA 4':
      return {
        label: copy.surge.ssa4Label,
        summaryLabel: copy.surge.ssa4Summary,
        range: copy.surge.ssa4Range,
        detail: copy.surge.ssa4Detail,
      };
  }
}

export function SurgeDrawer() {
  const { surgeMeters, setSurgeMeters, activeLayers, toggleLayer, lang } = useTwinStore();
  const copy = getUiCopy(lang);
  const clamped = clampSurgeMeters(surgeMeters);

  const matchedBand =
    clamped > 0
      ? (SURGE_ADVISORY_BANDS.find((entry) => clamped <= entry.maxMeters) ??
        SURGE_ADVISORY_BANDS[SURGE_ADVISORY_BANDS.length - 1])
      : null;

  const advisory = matchedBand
    ? {
        ...getLocalizedBand(matchedBand.code, copy),
        tone: matchedBand.tone,
      }
    : {
        summaryLabel: copy.surge.baselineLabel,
        detail: copy.surge.baselineDetail,
        tone: 'nominal' as const,
      };

  const surgeOverlayOn = activeLayers.has('storm_surge');

  const toneClass =
    advisory.tone === 'alert'
      ? 'border-[rgba(255,61,61,0.4)] bg-[rgba(255,61,61,0.1)] text-[#ff7b7b]'
      : advisory.tone === 'advisory'
        ? 'border-[rgba(0,229,255,0.34)] bg-[rgba(0,229,255,0.08)] text-[#00e5ff]'
        : 'border-[rgba(0,230,118,0.28)] bg-[rgba(0,230,118,0.06)] text-[#00e676]';

  return (
    <div className="space-y-3">
      {/* Persistent prominent 30m-DEM disclaimer */}
      <div
        role="note"
        className="flex items-start gap-2 rounded-lg border border-[rgba(255,149,0,0.48)] bg-[rgba(255,149,0,0.11)] p-3 text-[11px] leading-snug text-[#ffc978]"
      >
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff9500]" />
        <span>{copy.surge.accuracyDisclaimer}</span>
      </div>

      {/* Numeric readout & slider */}
      <div className="space-y-3 rounded-lg border border-[rgba(212,175,55,0.26)] bg-[rgba(4,4,10,0.56)] p-3">
        <div className="flex items-end justify-between gap-2">
          <div>
            <div className="font-mono-hud text-[9px] tracking-[0.16em] text-[#9b978e]">
              {copy.surge.waterLevelHeading}
            </div>
            <div className="font-mono-hud mt-0.5 text-[24px] font-semibold leading-none text-[#00e5ff]">
              +{clamped.toFixed(1)}
              <span className="ml-1 text-[12px] font-medium text-[#e8e6e0]/75">m</span>
            </div>
          </div>
          <Waves className="h-5 w-5 text-[#00b8d4]" strokeWidth={1.75} />
        </div>

        <div>
          <input
            type="range"
            min={SURGE_MIN_METERS}
            max={SURGE_MAX_METERS}
            step={SURGE_STEP_METERS}
            value={clamped}
            aria-label={copy.surge.sliderAriaLabel}
            onChange={(event) => setSurgeMeters(clampSurgeMeters(Number(event.target.value)))}
            className="lantaw-slider"
          />
          <div className="font-mono-hud mt-1.5 flex justify-between text-[8.5px] text-[#9b978e]">
            <span>0.0 m</span>
            <span>3.0 m</span>
            <span>6.0 m</span>
          </div>
        </div>

        {/* Preset chips */}
        <div className="grid grid-cols-5 gap-1.5" role="group" aria-label={copy.surge.presetsAriaLabel}>
          {SURGE_PRESET_METERS.map((preset) => {
            const active = clamped === preset;
            return (
              <button
                key={preset}
                type="button"
                aria-pressed={active}
                onClick={() => setSurgeMeters(clampSurgeMeters(preset))}
                className={`font-mono-hud cursor-pointer rounded-md border py-1.5 text-[10px] font-semibold transition-colors ${
                  active
                    ? 'border-[#d4af37] bg-[rgba(212,175,55,0.2)] text-[#f0d060]'
                    : 'border-[rgba(245,240,224,0.14)] bg-[rgba(8,10,20,0.65)] text-[#e8e6e0] hover:border-[rgba(0,229,255,0.45)] hover:text-[#00e5ff]'
                }`}
              >
                {preset}m
              </button>
            );
          })}
        </div>
      </div>

      {/* Illustrative band summary */}
      <div className={`rounded-lg border p-2.5 ${toneClass}`}>
        <div className="font-mono-hud text-[9.5px] font-semibold tracking-[0.14em]">
          {advisory.summaryLabel}
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-[#e8e6e0]/90">
          {advisory.detail}
        </p>
      </div>

      {/* 1-click official UP NOAH polygon overlay toggle */}
      <button
        type="button"
        aria-pressed={surgeOverlayOn}
        onClick={() => toggleLayer('storm_surge')}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border p-2.5 text-left transition-colors ${
          surgeOverlayOn
            ? 'border-[rgba(224,64,251,0.52)] bg-[rgba(224,64,251,0.14)]'
            : 'border-[rgba(245,240,224,0.16)] bg-[rgba(4,4,10,0.5)] hover:border-[rgba(224,64,251,0.4)]'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Layers
            className={`h-4 w-4 shrink-0 ${surgeOverlayOn ? 'text-[#ea80fc]' : 'text-[#9b978e]'}`}
          />
          <div className="min-w-0">
            <div className="text-[11.5px] font-medium text-[#f5f0e0]">
              {copy.surge.upNoahToggleTitle}
            </div>
            <div className="text-[10px] text-[#9b978e]">
              {surgeOverlayOn ? copy.surge.upNoahToggleOn : copy.surge.upNoahToggleOff}
            </div>
          </div>
        </div>
        <span
          className={`font-mono-hud shrink-0 rounded border px-1.5 py-0.5 text-[8.5px] font-semibold tracking-[0.1em] ${
            surgeOverlayOn
              ? 'border-[#e040fb] bg-[rgba(224,64,251,0.22)] text-[#f3b3ff]'
              : 'border-[rgba(245,240,224,0.18)] text-[#9b978e]'
          }`}
        >
          {surgeOverlayOn ? copy.surge.onLabel : copy.surge.offLabel}
        </span>
      </button>

      {/* Advisory reference legend */}
      <div className="rounded-lg border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.44)] p-2.5">
        <div className="font-mono-hud mb-2 text-[8.5px] tracking-[0.14em] text-[#d4af37]">
          {copy.surge.advisoryReferenceHeading}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {SURGE_ADVISORY_BANDS.map((item) => {
            const bandCopy = getLocalizedBand(item.code, copy);
            return (
              <div
                key={item.code}
                className="flex items-center gap-2 rounded border border-[rgba(245,240,224,0.08)] bg-[rgba(8,10,20,0.55)] px-2 py-1"
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                  aria-hidden="true"
                />
                <div className="min-w-0 leading-tight">
                  <div className="font-mono-hud text-[9px] font-semibold text-[#f5f0e0]">
                    {item.code} · {bandCopy.label}
                  </div>
                  <div className="font-mono-hud text-[8px] text-[#9b978e]">{bandCopy.range}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-lg border border-[rgba(245,240,224,0.08)] bg-[rgba(4,4,10,0.42)] p-2.5 text-[10px] leading-relaxed text-[#9b978e]">
        {getDisclaimer(lang)}
      </div>
    </div>
  );
}
