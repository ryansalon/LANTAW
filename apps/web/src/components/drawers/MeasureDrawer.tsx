import {
  ArrowDownRight,
  ArrowUpRight,
  Compass,
  Mountain,
  Ruler,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useMemo } from 'react';
import {
  buildTerrainProfileSummary,
  CAMIGUIN_MEASURE_PRESETS,
  type ElevationSample,
  type MeasurePreset,
} from '../../lib/measureTerrain';
import { formatRouteDistance } from '../../lib/simulators';
import { getUiCopy } from '../../lib/uiCopy';
import { useTwinStore } from '../../state/useTwinStore';

function ElevationProfileChart({
  samples,
  minElevM,
  maxElevM,
  totalDistanceM,
}: {
  samples: readonly ElevationSample[];
  minElevM: number | null;
  maxElevM: number | null;
  totalDistanceM: number;
}) {
  const valid = samples.filter(
    (s): s is ElevationSample & { elevationM: number } =>
      s.elevationM !== null && Number.isFinite(s.elevationM),
  );
  if (valid.length < 2 || minElevM === null || maxElevM === null) {
    return null;
  }

  const width = 304;
  const height = 94;
  const padTop = 10;
  const padBottom = 18;
  const plotH = height - padTop - padBottom;
  const yFloor = Math.max(0, Math.floor(minElevM / 50) * 50);
  const yCeil = Math.max(yFloor + 50, Math.ceil((maxElevM + 20) / 50) * 50);
  const yRange = Math.max(1, yCeil - yFloor);
  const xSpan = Math.max(1, totalDistanceM);

  const coords = valid.map((pt) => {
    const x = (pt.distanceM / xSpan) * width;
    const y = padTop + plotH - ((pt.elevationM - yFloor) / yRange) * plotH;
    return { x, y, elev: pt.elevationM };
  });

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const peak = coords.reduce((best, cur) => (cur.elev > best.elev ? cur : best), coords[0]);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-[98px] w-full overflow-visible"
      role="img"
      aria-label="Terrain elevation cross-section profile"
    >
      <defs>
        <linearGradient id="lantawElevFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d4af37" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#00e5ff" stopOpacity="0.06" />
        </linearGradient>
      </defs>

      {/* Grid lines */}
      <line
        x1={0}
        x2={width}
        y1={padTop}
        y2={padTop}
        stroke="rgba(245, 240, 224, 0.1)"
        strokeDasharray="2.5 2.5"
      />
      <line
        x1={0}
        x2={width}
        y1={padTop + plotH}
        y2={padTop + plotH}
        stroke="rgba(245, 240, 224, 0.18)"
      />

      {/* Elevation area + stroke */}
      <path d={areaPath} fill="url(#lantawElevFill)" />
      <path d={linePath} fill="none" stroke="#f0d060" strokeWidth="1.8" strokeLinejoin="round" />

      {/* Peak dot */}
      <circle cx={peak.x} cy={peak.y} r="3" fill="#00e5ff" stroke="#04040a" strokeWidth="1" />

      {/* Labels */}
      <text x={2} y={padTop - 2} fill="#f0d060" fontSize="7.5" fontFamily="monospace">
        {yCeil}m
      </text>
      <text x={width - 2} y={padTop - 2} textAnchor="end" fill="#80f2ff" fontSize="7.5" fontFamily="monospace">
        PEAK {Math.round(peak.elev)}m
      </text>
      <text x={2} y={height - 4} fill="#9b978e" fontSize="7.5" fontFamily="monospace">
        0 m
      </text>
      <text x={width - 2} y={height - 4} textAnchor="end" fill="#9b978e" fontSize="7.5" fontFamily="monospace">
        {formatRouteDistance(totalDistanceM)}
      </text>
    </svg>
  );
}

export function MeasureDrawer() {
  const {
    measurePoints,
    undoMeasurePoint,
    clearMeasurePoints,
    setMeasurePoints,
    mapControllerRef,
    lang,
  } = useTwinStore();

  const copy = getUiCopy(lang).measure;

  const summary = useMemo(() => {
    const queryElevation = (lat: number, lng: number) =>
      mapControllerRef.current?.queryElevation(lat, lng) ?? null;
    return buildTerrainProfileSummary(measurePoints, queryElevation, 36);
  }, [measurePoints, mapControllerRef]);

  const handleLoadPreset = (preset: MeasurePreset) => {
    setMeasurePoints([...preset.points]);
    const mid = preset.points[Math.floor(preset.points.length / 2)];
    mapControllerRef.current?.flyTo({
      lat: mid.lat,
      lng: mid.lng,
      zoom: 12.6,
      pitch: 56,
      bearing: preset.id === 'hubangon-valley' ? -105 : -25,
    });
  };

  return (
    <div className="space-y-3">
      {/* Interaction cue */}
      <div className="rounded-lg border border-[rgba(212,175,55,0.24)] bg-[rgba(4,4,10,0.48)] px-2.5 py-2 text-[10.5px] leading-snug text-[#e8e6e0]/86">
        {copy.hint}
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono-hud text-[9px] font-semibold tracking-[0.14em] text-[#f0d060]">
          POINTS ({measurePoints.length})
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={measurePoints.length === 0}
            onClick={undoMeasurePoint}
            className="font-mono-hud inline-flex cursor-pointer items-center gap-1 rounded border border-[rgba(245,240,224,0.18)] bg-[rgba(4,4,10,0.5)] px-2 py-1 text-[8.5px] font-semibold text-[#e8e6e0] transition-colors hover:border-[#d4af37] hover:text-[#f0d060] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Undo2 className="h-3 w-3" />
            <span>{copy.undoLabel}</span>
          </button>
          <button
            type="button"
            disabled={measurePoints.length === 0}
            onClick={clearMeasurePoints}
            className="font-mono-hud inline-flex cursor-pointer items-center gap-1 rounded border border-[rgba(255,61,61,0.38)] bg-[rgba(255,61,61,0.1)] px-2 py-1 text-[8.5px] font-semibold text-[#ff7b7b] transition-colors hover:bg-[rgba(255,61,61,0.2)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Trash2 className="h-3 w-3" />
            <span>{copy.clearLabel}</span>
          </button>
        </div>
      </div>

      {measurePoints.length < 2 ? (
        <div className="rounded-lg border border-[rgba(212,175,55,0.22)] bg-[rgba(4,4,10,0.5)] p-4 text-center">
          <Ruler className="mx-auto h-6 w-6 text-[#d4af37]/85" strokeWidth={1.65} />
          <div className="font-mono-hud mt-2 text-[10px] font-semibold tracking-[0.14em] text-[#f5f0e0]">
            {copy.emptyTitle}
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[#9b978e]">
            {copy.emptyBody}
          </p>
        </div>
      ) : (
        <>
          {/* KPI grid */}
          <div className="grid grid-cols-3 gap-1.5">
            <div className="rounded-lg border border-[rgba(212,175,55,0.3)] bg-[rgba(4,4,10,0.58)] px-2 py-2 text-center">
              <div className="font-mono-hud text-[7.5px] tracking-[0.12em] text-[#9b978e]">
                {copy.distanceLabel}
              </div>
              <div className="font-mono-hud mt-0.5 text-[12px] font-semibold text-[#f0d060]">
                {formatRouteDistance(summary.totalDistanceM)}
              </div>
            </div>
            <div className="rounded-lg border border-[rgba(245,240,224,0.12)] bg-[rgba(4,4,10,0.58)] px-2 py-2 text-center">
              <div className="font-mono-hud inline-flex items-center justify-center gap-0.5 text-[7.5px] tracking-[0.12em] text-[#9b978e]">
                <Compass className="h-2.5 w-2.5 text-[#00e5ff]" />
                <span>{copy.bearingLabel}</span>
              </div>
              <div className="font-mono-hud mt-0.5 text-[12px] font-semibold text-[#80f2ff]">
                {summary.bearingDeg !== null
                  ? `${summary.bearingDeg}° ${summary.bearingCompass}`
                  : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-[rgba(245,240,224,0.12)] bg-[rgba(4,4,10,0.58)] px-2 py-2 text-center">
              <div className="font-mono-hud inline-flex items-center justify-center gap-0.5 text-[7.5px] tracking-[0.12em] text-[#9b978e]">
                <Mountain className="h-2.5 w-2.5 text-[#ff9500]" />
                <span>{copy.maxElevLabel}</span>
              </div>
              <div className="font-mono-hud mt-0.5 text-[12px] font-semibold text-[#f5f0e0]">
                {summary.maxElevM !== null ? `${summary.maxElevM}m` : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-[rgba(0,230,118,0.2)] bg-[rgba(4,4,10,0.54)] px-2 py-1.5 text-center">
              <div className="font-mono-hud inline-flex items-center justify-center gap-0.5 text-[7px] text-[#9b978e]">
                <ArrowUpRight className="h-2.5 w-2.5 text-[#00e676]" />
                <span>{copy.ascentLabel}</span>
              </div>
              <div className="font-mono-hud mt-0.5 text-[11px] font-semibold text-[#00e676]">
                +{summary.totalAscentM}m
              </div>
            </div>
            <div className="rounded-lg border border-[rgba(0,229,255,0.2)] bg-[rgba(4,4,10,0.54)] px-2 py-1.5 text-center">
              <div className="font-mono-hud inline-flex items-center justify-center gap-0.5 text-[7px] text-[#9b978e]">
                <ArrowDownRight className="h-2.5 w-2.5 text-[#00e5ff]" />
                <span>{copy.descentLabel}</span>
              </div>
              <div className="font-mono-hud mt-0.5 text-[11px] font-semibold text-[#80f2ff]">
                -{summary.totalDescentM}m
              </div>
            </div>
            <div className="rounded-lg border border-[rgba(255,149,0,0.26)] bg-[rgba(4,4,10,0.54)] px-2 py-1.5 text-center">
              <div className="font-mono-hud text-[7px] text-[#9b978e]">
                {copy.maxSlopeLabel}
              </div>
              <div className="font-mono-hud mt-0.5 text-[11px] font-semibold text-[#ffb347]">
                {summary.maxSlopeDeg !== null ? `${summary.maxSlopeDeg}°` : '—'}
              </div>
            </div>
          </div>

          {/* Elevation cross-section SVG chart */}
          <section className="space-y-2 rounded-lg border border-[rgba(212,175,55,0.22)] bg-[rgba(4,4,10,0.52)] p-3">
            <div className="font-mono-hud text-[9px] font-semibold tracking-[0.14em] text-[#f0d060]">
              {copy.profileHeading}
            </div>
            <ElevationProfileChart
              samples={summary.samples}
              minElevM={summary.minElevM}
              maxElevM={summary.maxElevM}
              totalDistanceM={summary.totalDistanceM}
            />
          </section>
        </>
      )}

      {/* Curated Camiguin valley & volcano profile presets */}
      <section className="space-y-1.5 rounded-lg border border-[rgba(212,175,55,0.2)] bg-[rgba(4,4,10,0.48)] p-3">
        <div className="font-mono-hud text-[9px] font-semibold tracking-[0.14em] text-[#f0d060]">
          {copy.presetsHeading}
        </div>
        <div className="space-y-1.5">
          {CAMIGUIN_MEASURE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleLoadPreset(preset)}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.62)] px-2.5 py-2 text-left transition-colors hover:border-[rgba(212,175,55,0.46)] hover:bg-[rgba(212,175,55,0.08)]"
            >
              <div className="min-w-0">
                <div className="truncate text-[11.5px] font-semibold text-[#f5f0e0]">
                  {preset.label}
                </div>
                <div className="truncate text-[9.5px] text-[#9b978e]">
                  {preset.subtitle}
                </div>
              </div>
              <span className="font-mono-hud shrink-0 rounded border border-[rgba(212,175,55,0.34)] px-1.5 py-0.5 text-[8px] font-semibold text-[#f0d060]">
                LOAD
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
