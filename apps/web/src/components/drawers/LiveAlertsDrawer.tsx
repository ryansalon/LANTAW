import { DEFAULT_DISCLAIMER } from '@lantaw/core';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CloudRain,
  ExternalLink,
  Flame,
  RefreshCw,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  triggerTelemetryRefresh,
  useFocusedQuakeId,
} from '../../hooks/useTelemetryFeeds';
import {
  buildAlertFeedItems,
  buildQuietIslandStatus,
  describeEmptyTabStatus,
  formatPhtTimestamp,
  formatVolcanoBadge,
  type AlertFeedItem,
  type AlertFilterTab,
} from '../../lib/telemetryFormat';
import { useTwinStore } from '../../state/useTwinStore';

const TABS: readonly { id: AlertFilterTab; label: string }[] = [
  { id: 'all', label: 'ALL' },
  { id: 'quake', label: 'QUAKE' },
  { id: 'weather', label: 'WEATHER' },
  { id: 'fire', label: 'FIRE' },
];

const SEVERITY_ACCENT: Record<AlertFeedItem['severity'], string> = {
  nominal: 'border-[rgba(0,230,118,0.28)] bg-[rgba(0,230,118,0.05)]',
  info: 'border-[rgba(0,229,255,0.24)] bg-[rgba(4,4,10,0.52)]',
  advisory: 'border-[rgba(255,149,0,0.34)] bg-[rgba(255,149,0,0.07)]',
  alert: 'border-[rgba(255,61,61,0.44)] bg-[rgba(255,61,61,0.09)]',
  unavailable: 'border-[rgba(255,149,0,0.28)] bg-[rgba(255,149,0,0.05)]',
};

const BADGE_CLASS: Record<AlertFeedItem['statusBadge'], string> = {
  LIVE: 'border-[rgba(0,230,118,0.34)] bg-[rgba(0,230,118,0.1)] text-[#00e676]',
  FALLBACK: 'border-[rgba(0,229,255,0.34)] bg-[rgba(0,229,255,0.1)] text-[#00e5ff]',
  STALE: 'border-[rgba(240,208,96,0.38)] bg-[rgba(240,208,96,0.12)] text-[#f0d060]',
  UNAVAILABLE:
    'border-[rgba(255,149,0,0.38)] bg-[rgba(255,149,0,0.12)] text-[#ffb347]',
};

function CategoryIcon({ category }: { category: AlertFeedItem['category'] }) {
  if (category === 'quake') {
    return <Activity className="h-3.5 w-3.5 shrink-0 text-[#f0d060]" strokeWidth={1.85} />;
  }
  if (category === 'weather') {
    return <CloudRain className="h-3.5 w-3.5 shrink-0 text-[#00e5ff]" strokeWidth={1.85} />;
  }
  if (category === 'fire') {
    return <Flame className="h-3.5 w-3.5 shrink-0 text-[#ff6d00]" strokeWidth={1.85} />;
  }
  return (
    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#ff9500]" strokeWidth={1.85} />
  );
}

export function LiveAlertsDrawer() {
  const { telemetry, mapControllerRef } = useTwinStore();
  const focusedQuakeId = useFocusedQuakeId();
  const [activeTab, setActiveTab] = useState<AlertFilterTab>('all');
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const lastScrolledQuakeRef = useRef<string | null>(null);

  const volcanoBadge = useMemo(
    () => formatVolcanoBadge(telemetry.volcano),
    [telemetry.volcano],
  );
  const quietStatus = useMemo(() => buildQuietIslandStatus(telemetry), [telemetry]);
  const emptyTabStatus = useMemo(
    () => describeEmptyTabStatus(activeTab, telemetry),
    [activeTab, telemetry],
  );
  const allItems = useMemo(() => buildAlertFeedItems(telemetry), [telemetry]);

  const filteredItems = useMemo(() => {
    if (activeTab === 'all') return allItems;
    return allItems.filter((item) => item.category === activeTab);
  }, [activeTab, allItems]);

  const uniqueWarnings = useMemo(() => {
    const set = new Set<string>();
    for (const env of [
      telemetry.quakes,
      telemetry.weather,
      telemetry.thermal,
      telemetry.volcano,
    ]) {
      if (env?.warning) {
        set.add(env.warning);
      }
    }
    return [...set];
  }, [telemetry]);

  useEffect(() => {
    if (!focusedQuakeId) {
      lastScrolledQuakeRef.current = null;
      return;
    }
    setActiveTab((prev) => (prev === 'all' || prev === 'quake' ? prev : 'all'));
  }, [focusedQuakeId]);

  useEffect(() => {
    if (!focusedQuakeId || lastScrolledQuakeRef.current === focusedQuakeId) return;
    const node = cardRefs.current.get(`quake-${focusedQuakeId}`);
    if (!node) return;
    lastScrolledQuakeRef.current = focusedQuakeId;
    if (typeof node.scrollIntoView === 'function') {
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      node.scrollIntoView({
        block: 'nearest',
        behavior: reduced ? 'auto' : 'smooth',
      });
    }
  }, [focusedQuakeId, activeTab, allItems]);

  const handleFlyToItem = (item: AlertFeedItem) => {
    if (item.lat === undefined || item.lng === undefined) return;
    if (item.category === 'quake') {
      mapControllerRef.current?.flyToRegional(item.lat, item.lng, 10.6);
      return;
    }
    const zoom = item.category === 'fire' ? 13.0 : 11.4;
    mapControllerRef.current?.flyTo({
      lat: item.lat,
      lng: item.lng,
      zoom,
    });
  };

  const quakesDisplay =
    telemetry.quakes && telemetry.quakes.status !== 'unavailable'
      ? String(telemetry.quakes.data.length)
      : 'UNAV';
  const rainDisplay =
    telemetry.weather &&
    telemetry.weather.status !== 'unavailable' &&
    telemetry.weather.data.points.length > 0
      ? telemetry.weather.data.islandSummary.rainMmH.toFixed(1)
      : '—';
  const thermalDisplay =
    telemetry.thermal && telemetry.thermal.status !== 'unavailable'
      ? String(telemetry.thermal.data.length)
      : 'UNAV';
  const volcanoDisplay =
    volcanoBadge.tone === 'unavailable'
      ? 'UNAV'
      : `AL ${telemetry.volcano?.data.alertLevel ?? '?'}`;

  const volcanoTileClass =
    volcanoBadge.tone === 'nominal'
      ? 'text-[#00e676]'
      : volcanoBadge.tone === 'advisory'
        ? 'text-[#f0d060]'
        : volcanoBadge.tone === 'alert'
          ? 'text-[#ff3d3d]'
          : 'text-[#ff9500]';

  return (
    <div className="space-y-3">
      {/* KPI strip */}
      <div className="grid grid-cols-4 gap-1.5">
        <div className="rounded-lg border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.58)] px-1.5 py-2 text-center">
          <div className="font-mono-hud text-[7.5px] tracking-[0.12em] text-[#9b978e]">
            QUAKES
          </div>
          <div className="font-mono-hud mt-0.5 text-[12px] font-semibold text-[#f0d060]">
            {quakesDisplay}
          </div>
        </div>
        <div className="rounded-lg border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.58)] px-1.5 py-2 text-center">
          <div className="font-mono-hud text-[7.5px] tracking-[0.12em] text-[#9b978e]">
            RAIN mm/h
          </div>
          <div className="font-mono-hud mt-0.5 text-[12px] font-semibold text-[#00e5ff]">
            {rainDisplay}
          </div>
        </div>
        <div className="rounded-lg border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.58)] px-1.5 py-2 text-center">
          <div className="font-mono-hud text-[7.5px] tracking-[0.12em] text-[#9b978e]">
            THERMAL
          </div>
          <div className="font-mono-hud mt-0.5 text-[12px] font-semibold text-[#ff6d00]">
            {thermalDisplay}
          </div>
        </div>
        <div className="rounded-lg border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.58)] px-1.5 py-2 text-center">
          <div className="font-mono-hud text-[7.5px] tracking-[0.12em] text-[#9b978e]">
            VOLCANO
          </div>
          <div className={`font-mono-hud mt-0.5 text-[12px] font-semibold ${volcanoTileClass}`}>
            {volcanoDisplay}
          </div>
        </div>
      </div>

      {/* Explicit Hibok-Hibok verification banner when unavailable or stale */}
      <div
        className={`rounded-lg border p-2.5 ${
          volcanoBadge.tone === 'unavailable'
            ? 'border-[rgba(255,149,0,0.38)] bg-[rgba(255,149,0,0.08)]'
            : volcanoBadge.tone === 'alert'
              ? 'border-[rgba(255,61,61,0.44)] bg-[rgba(255,61,61,0.1)]'
              : volcanoBadge.tone === 'advisory'
                ? 'border-[rgba(240,208,96,0.4)] bg-[rgba(240,208,96,0.08)]'
                : 'border-[rgba(0,230,118,0.28)] bg-[rgba(0,230,118,0.06)]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className={`font-mono-hud text-[9.5px] font-semibold tracking-[0.12em] ${volcanoTileClass}`}>
            MT. HIBOK-HIBOK: {volcanoBadge.text}
          </span>
          <a
            href={volcanoBadge.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono-hud inline-flex shrink-0 items-center gap-1 rounded border border-[rgba(212,175,55,0.32)] px-1.5 py-0.5 text-[8.5px] text-[#f0d060] transition-colors hover:border-[#f0d060] hover:bg-[rgba(212,175,55,0.12)]"
          >
            <span>PHIVOLCS</span>
            <ExternalLink className="h-2.5 w-2.5" />
          </a>
        </div>
      </div>

      {/* Deduped feed warning banners */}
      {uniqueWarnings.length > 0 && (
        <div className="space-y-1.5">
          {uniqueWarnings.map((warning) => (
            <div
              key={warning}
              className="flex items-start gap-2 rounded-lg border border-[rgba(255,149,0,0.32)] bg-[rgba(255,149,0,0.07)] px-2.5 py-2 text-[10.5px] leading-snug text-[#ffb347]"
            >
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
              <span>{warning}</span>
            </div>
          ))}
        </div>
      )}

      {/* Quiet-island baseline card (ALL tab only; partial coverage stays amber, never green) */}
      {activeTab === 'all' &&
        (quietStatus.tone === 'clear' || quietStatus.tone === 'partial') && (
          <div
            className={`rounded-lg border p-3 ${
              quietStatus.tone === 'clear'
                ? 'border-[rgba(0,230,118,0.32)] bg-[rgba(0,230,118,0.07)]'
                : 'border-[rgba(255,149,0,0.38)] bg-[rgba(255,149,0,0.08)]'
            }`}
          >
            <div
              className={`flex items-center gap-2 ${
                quietStatus.tone === 'clear' ? 'text-[#00e676]' : 'text-[#ffb347]'
              }`}
            >
              {quietStatus.tone === 'clear' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span className="font-mono-hud text-[10px] font-semibold tracking-[0.12em]">
                {quietStatus.headline}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#e8e6e0]/86">
              {quietStatus.detail}
            </p>
          </div>
        )}

      {/* Category tabs + refresh button */}
      <div className="flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Alert categories"
          className="flex flex-1 items-center gap-1 rounded-lg border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.55)] p-0.5"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            const count =
              tab.id === 'all'
                ? allItems.length
                : allItems.filter((item) => item.category === tab.id).length;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`font-mono-hud flex-1 cursor-pointer rounded-md px-1.5 py-1 text-[8.5px] font-semibold tracking-[0.09em] transition-colors ${
                  active
                    ? 'bg-[rgba(212,175,55,0.18)] text-[#f0d060]'
                    : 'text-[#9b978e] hover:text-[#f5f0e0]'
                }`}
              >
                {tab.label}
                <span className="ml-1 opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={triggerTelemetryRefresh}
          aria-label="Refresh telemetry feeds"
          title="Refresh telemetry feeds"
          className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[rgba(212,175,55,0.28)] bg-[rgba(4,4,10,0.55)] text-[#d4af37] transition-colors hover:border-[#f0d060] hover:text-[#f0d060]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Feed list */}
      <div className="space-y-2">
        {filteredItems.length === 0 ? (
          <div className="rounded-lg border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.45)] p-3.5 text-center">
            <div
              className={`font-mono-hud text-[10px] font-semibold tracking-[0.14em] ${
                emptyTabStatus.tone === 'clear'
                  ? 'text-[#00e676]'
                  : emptyTabStatus.tone === 'unavailable'
                    ? 'text-[#ffb347]'
                    : 'text-[#00e5ff]'
              }`}
            >
              {emptyTabStatus.heading}
            </div>
            <p className="mt-1 text-[11px] text-[#9b978e]">
              {emptyTabStatus.message}
            </p>
            {quietStatus.lastSyncedAt && (
              <div className="font-mono-hud mt-1.5 text-[9px] text-[#9b978e]">
                Last checked: {quietStatus.lastSyncedAt}
              </div>
            )}
          </div>
        ) : (
          filteredItems.map((item) => {
            const isHighlighted =
              focusedQuakeId !== null && item.quakeId === focusedQuakeId;
            const formattedTime = formatPhtTimestamp(item.timestamp);
            const clickable = item.lat !== undefined && item.lng !== undefined;

            return (
              <div
                key={item.id}
                ref={(el) => {
                  if (el) {
                    cardRefs.current.set(item.id, el);
                  } else {
                    cardRefs.current.delete(item.id);
                  }
                }}
                className={`rounded-lg border p-2.5 transition-colors ${
                  isHighlighted
                    ? 'border-[#d4af37] bg-[rgba(212,175,55,0.12)] shadow-[0_0_14px_rgba(212,175,55,0.22)]'
                    : SEVERITY_ACCENT[item.severity]
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    disabled={!clickable}
                    onClick={() => handleFlyToItem(item)}
                    className={`flex min-w-0 flex-1 items-start gap-2 text-left ${
                      clickable ? 'cursor-pointer hover:opacity-90' : 'cursor-default'
                    }`}
                  >
                    <CategoryIcon category={item.category} />
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-medium leading-snug text-[#f5f0e0]">
                        {item.title}
                      </div>
                      <div className="mt-0.5 text-[10.5px] leading-snug text-[#9b978e]">
                        {item.detail}
                      </div>
                    </div>
                  </button>
                  <span
                    className={`font-mono-hud shrink-0 rounded border px-1 py-0.5 text-[7.5px] font-semibold tracking-[0.08em] ${BADGE_CLASS[item.statusBadge]}`}
                  >
                    {item.statusBadge}
                  </span>
                </div>

                <div className="font-mono-hud mt-2 flex items-center justify-between gap-2 border-t border-[rgba(245,240,224,0.06)] pt-1.5 text-[8.5px] text-[#9b978e]">
                  <span>
                    {item.source}
                    {formattedTime ? ` · ${formattedTime}` : ''}
                  </span>
                  {item.sourceUrl && (
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 text-[#d4af37] transition-colors hover:text-[#f0d060]"
                    >
                      <span>SOURCE</span>
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="rounded-lg border border-[rgba(245,240,224,0.08)] bg-[rgba(4,4,10,0.42)] p-2.5 text-[10px] leading-relaxed text-[#9b978e]">
        {DEFAULT_DISCLAIMER}
      </div>
    </div>
  );
}
