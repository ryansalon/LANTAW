import { AGENCY_LINKS, getDisclaimer } from '@lantaw/core';
import {
  AlertTriangle,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Database,
  ExternalLink,
  HardDriveDownload,
  Languages,
  Phone,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Square,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  getOfflineCacheStatus,
  LANTAW_DATA_FILENAMES,
  precacheIslandData,
  usePwaInstallPrompt,
  type OfflineCacheStatus,
} from '../../lib/pwa';
import {
  formatPhtTimestamp,
  sanitizeExternalUrl,
} from '../../lib/telemetryFormat';
import { getUiCopy, type UiCopy } from '../../lib/uiCopy';
import {
  EMERGENCY_DIRECTORY,
  GO_BAG_CHECKLIST,
  PHIVOLCS_ALERT_LEVELS,
  PHIVOLCS_ATTRIBUTION_URL,
  type EmergencyDirectoryEntry,
  type GoBagItem,
} from '../../lib/volcanoGuide';
import { useTwinStore } from '../../state/useTwinStore';

type InfoTabId = 'sources' | 'alerts' | 'emergency';

interface AgencyEntry {
  name: string;
  roleKey: keyof Pick<
    UiCopy['info'],
    | 'rolePhivolcs'
    | 'roleUpNoah'
    | 'roleMgb'
    | 'roleUsgs'
    | 'roleOpenMeteo'
    | 'roleNasaFirms'
    | 'roleOsm'
    | 'roleMapterhorn'
    | 'roleProtomaps'
  >;
  rawUrl: string;
}

const UPSTREAM_AGENCIES: readonly AgencyEntry[] = [
  { name: 'DOST-PHIVOLCS', roleKey: 'rolePhivolcs', rawUrl: AGENCY_LINKS.PHIVOLCS },
  { name: 'UP NOAH', roleKey: 'roleUpNoah', rawUrl: AGENCY_LINKS.UP_NOAH },
  { name: 'MGB', roleKey: 'roleMgb', rawUrl: AGENCY_LINKS.MGB },
  { name: 'USGS', roleKey: 'roleUsgs', rawUrl: AGENCY_LINKS.USGS },
  { name: 'Open-Meteo', roleKey: 'roleOpenMeteo', rawUrl: AGENCY_LINKS.OPEN_METEO },
  { name: 'NASA FIRMS', roleKey: 'roleNasaFirms', rawUrl: AGENCY_LINKS.NASA_FIRMS },
  { name: 'OpenStreetMap', roleKey: 'roleOsm', rawUrl: AGENCY_LINKS.OSM },
  { name: 'Mapterhorn', roleKey: 'roleMapterhorn', rawUrl: 'https://mapterhorn.com/' },
  { name: 'Protomaps', roleKey: 'roleProtomaps', rawUrl: 'https://protomaps.com/' },
];

function getManifestCategoryLabel(key: string, copy: UiCopy): string {
  switch (key) {
    case 'volcanic':
      return copy.categories.volcanic;
    case 'landslide':
      return copy.categories.landslide;
    case 'flood':
      return copy.categories.flood;
    case 'storm_surge':
      return copy.categories.storm_surge;
    default:
      return key.replace(/_/g, ' ');
  }
}

function getScopeLabel(
  scope: EmergencyDirectoryEntry['scope'],
  copy: UiCopy,
): string {
  switch (scope) {
    case 'national':
      return copy.info.guide.scopeNational;
    case 'provincial':
      return copy.info.guide.scopeProvincial;
    case 'municipal':
      return copy.info.guide.scopeMunicipal;
  }
}

function getGoBagCategoryLabel(
  category: GoBagItem['category'],
  copy: UiCopy,
): string {
  switch (category) {
    case 'essentials':
      return copy.info.guide.goBagCategoryEssentials;
    case 'health':
      return copy.info.guide.goBagCategoryHealth;
    case 'documents':
      return copy.info.guide.goBagCategoryDocuments;
    case 'comms':
      return copy.info.guide.goBagCategoryComms;
  }
}

export function InfoDrawer() {
  const { datasets, lang } = useTwinStore();
  const copy = getUiCopy(lang);
  const manifest = datasets?.manifest ?? null;
  const generatedLabel = formatPhtTimestamp(manifest?.generatedAt);
  const { canInstall, isInstalled, triggerInstall } = usePwaInstallPrompt();
  const [activeTab, setActiveTab] = useState<InfoTabId>('sources');
  const [expandedAlertLevel, setExpandedAlertLevel] = useState<number | null>(0);
  const [checkedGoBagIds, setCheckedGoBagIds] = useState<Set<string>>(() => new Set());
  const [cacheStatus, setCacheStatus] = useState<OfflineCacheStatus>({
    supported: false,
    registered: false,
    cachedDataFiles: 0,
    totalDataFiles: LANTAW_DATA_FILENAMES.length,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  });
  const [precaching, setPrecaching] = useState(false);
  const [precacheNote, setPrecacheNote] = useState<{
    tone: 'ok' | 'warn';
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const refreshStatus = () => {
      void getOfflineCacheStatus().then((status) => {
        if (active) setCacheStatus(status);
      });
    };
    refreshStatus();
    window.addEventListener('online', refreshStatus);
    window.addEventListener('offline', refreshStatus);
    return () => {
      active = false;
      window.removeEventListener('online', refreshStatus);
      window.removeEventListener('offline', refreshStatus);
    };
  }, []);

  const handlePrecacheData = async () => {
    setPrecaching(true);
    setPrecacheNote(null);
    try {
      const result = await precacheIslandData();
      const updated = await getOfflineCacheStatus();
      setCacheStatus(updated);
      if (result.failedUrls.length === 0 && result.cachedCount === result.totalCount) {
        setPrecacheNote({ tone: 'ok', text: copy.info.precacheComplete });
      } else {
        setPrecacheNote({ tone: 'warn', text: copy.info.precachePartial });
      }
    } finally {
      setPrecaching(false);
    }
  };

  const toggleGoBagItem = (id: string) => {
    setCheckedGoBagIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const tabs: readonly { id: InfoTabId; label: string }[] = [
    { id: 'sources', label: copy.info.tabs.sources },
    { id: 'alerts', label: copy.info.tabs.alertLevels },
    { id: 'emergency', label: copy.info.tabs.emergency },
  ];

  const safePhivolcsUrl = sanitizeExternalUrl(PHIVOLCS_ATTRIBUTION_URL);

  return (
    <div className="space-y-3">
      {/* Sub-navigation tabs */}
      <div
        role="tablist"
        aria-label="Info sections"
        className="grid grid-cols-3 gap-1 rounded-lg border border-[rgba(212,175,55,0.22)] bg-[rgba(4,4,10,0.62)] p-1"
      >
        {tabs.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={`font-mono-hud cursor-pointer rounded px-1.5 py-1.5 text-[8.5px] font-semibold leading-tight tracking-[0.04em] transition-colors ${
                isSelected
                  ? 'border border-[rgba(212,175,55,0.52)] bg-[rgba(212,175,55,0.18)] text-[#f0d060]'
                  : 'border border-transparent text-[#9b978e] hover:bg-[rgba(245,240,224,0.05)] hover:text-[#e8e6e0]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'sources' && (
        <div role="tabpanel" className="space-y-3">
          {/* Mission summary */}
      <div className="rounded-lg border border-[rgba(212,175,55,0.28)] bg-[rgba(4,4,10,0.54)] p-3">
        <div className="font-mono-hud text-[9.5px] font-semibold tracking-[0.18em] text-[#f0d060]">
          {copy.info.missionTitle}
        </div>
        <div className="mt-1 text-[11px] font-semibold text-[#e8e6e0]">
          {copy.info.missionAcronym}
        </div>
        <div className="mt-0.5 text-[10.5px] italic text-[#d4af37]/85">
          {copy.info.missionRoot}
        </div>
        <p className="mt-2 text-[11.5px] leading-relaxed text-[#e8e6e0]/90">
          {copy.info.missionBody}
        </p>
      </div>

      {/* Persistent official verification disclaimer */}
      <div className="flex items-start gap-2 rounded-lg border border-[rgba(255,149,0,0.44)] bg-[rgba(255,149,0,0.09)] p-3 text-[11px] leading-relaxed text-[#ffc978]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#ff9500]" />
        <span>{getDisclaimer(lang)}</span>
      </div>

      {/* Cebuano community-assisted translation notice */}
      {lang === 'ceb' && (
        <div className="flex items-start gap-2 rounded-lg border border-[rgba(0,229,255,0.34)] bg-[rgba(0,229,255,0.08)] p-3 text-[11px] leading-relaxed text-[#b8f6ff]">
          <Languages className="mt-0.5 h-4 w-4 shrink-0 text-[#00e5ff]" />
          <span>{copy.info.translationNote}</span>
        </div>
      )}

      {/* Offline Resilience / PWA Cache Status */}
      <div className="space-y-2 rounded-lg border border-[rgba(0,229,255,0.28)] bg-[rgba(4,4,10,0.52)] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {cacheStatus.isOnline ? (
              <Wifi className="h-3.5 w-3.5 text-[#00e676]" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-[#ff9500]" />
            )}
            <span className="font-mono-hud text-[9.5px] font-semibold tracking-[0.14em] text-[#f5f0e0]">
              {copy.info.offlineTitle}
            </span>
          </div>
          <span
            className={`font-mono-hud rounded border px-1.5 py-0.5 text-[8px] font-semibold tracking-[0.1em] ${
              cacheStatus.isOnline
                ? 'border-[rgba(0,230,118,0.4)] bg-[rgba(0,230,118,0.12)] text-[#00e676]'
                : 'border-[rgba(255,149,0,0.44)] bg-[rgba(255,149,0,0.12)] text-[#ffb347]'
            }`}
          >
            {cacheStatus.isOnline ? copy.info.onlineBadge : copy.info.offlineBadge}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 rounded border border-[rgba(245,240,224,0.08)] bg-[rgba(8,10,20,0.62)] px-2.5 py-2">
          <div>
            <div className="font-mono-hud text-[8.5px] tracking-[0.1em] text-[#9b978e]">
              {copy.info.cachedFilesLabel}
            </div>
            <div className="font-mono-hud mt-0.5 text-[12px] font-semibold text-[#00e5ff]">
              {cacheStatus.cachedDataFiles} / {cacheStatus.totalDataFiles}
            </div>
          </div>
          <span
            className={`font-mono-hud rounded border px-1.5 py-0.5 text-[8px] font-semibold tracking-[0.1em] ${
              cacheStatus.registered
                ? 'border-[rgba(0,229,255,0.4)] bg-[rgba(0,229,255,0.1)] text-[#00e5ff]'
                : 'border-[rgba(245,240,224,0.16)] bg-[rgba(245,240,224,0.05)] text-[#9b978e]'
            }`}
          >
            {!cacheStatus.supported
              ? copy.info.swUnsupportedBadge
              : cacheStatus.registered
                ? copy.info.swActiveBadge
                : copy.info.swPendingBadge}
          </span>
        </div>

        <p className="text-[10.5px] leading-relaxed text-[#9b978e]">
          {copy.info.offlineHint}
        </p>

        <button
          type="button"
          disabled={precaching || !cacheStatus.supported}
          onClick={() => void handlePrecacheData()}
          className="font-mono-hud inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#d4af37] bg-[rgba(212,175,55,0.14)] px-3 py-2 text-[10px] font-semibold tracking-[0.1em] text-[#f0d060] transition-colors hover:bg-[rgba(212,175,55,0.24)] disabled:cursor-not-allowed disabled:border-[rgba(245,240,224,0.16)] disabled:bg-[rgba(4,4,10,0.45)] disabled:text-[#9b978e]"
        >
          <HardDriveDownload className="h-3.5 w-3.5" />
          <span>
            {precaching ? copy.info.precachingButton : copy.info.precacheButton}
          </span>
        </button>

        {/* Native PWA Install App button or guidance */}
        {isInstalled ? (
          <div className="font-mono-hud flex items-center justify-center gap-1.5 rounded-lg border border-[rgba(0,230,118,0.36)] bg-[rgba(0,230,118,0.1)] px-3 py-1.5 text-[9.5px] font-semibold tracking-[0.12em] text-[#00e676]">
            <Smartphone className="h-3.5 w-3.5" />
            <span>{copy.pwaInstall.installedBadge}</span>
          </div>
        ) : canInstall ? (
          <button
            type="button"
            onClick={() => void triggerInstall()}
            className="font-mono-hud inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#00e5ff] bg-[rgba(0,229,255,0.14)] px-3 py-2 text-[10px] font-semibold tracking-[0.12em] text-[#80f2ff] transition-colors hover:bg-[rgba(0,229,255,0.24)]"
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>{copy.pwaInstall.installButton}</span>
          </button>
        ) : (
          <p className="text-[10px] leading-snug text-[#9b978e]/90">
            {copy.pwaInstall.manualHint}
          </p>
        )}

        {precacheNote && (
          <div
            role="status"
            className={`rounded border px-2.5 py-1.5 text-[10.5px] leading-snug ${
              precacheNote.tone === 'ok'
                ? 'border-[rgba(0,230,118,0.34)] bg-[rgba(0,230,118,0.08)] text-[#8ef5c0]'
                : 'border-[rgba(255,149,0,0.4)] bg-[rgba(255,149,0,0.1)] text-[#ffc978]'
            }`}
          >
            {precacheNote.text}
          </div>
        )}
      </div>

      {/* Live dataset-manifest.json availability table */}
      <div className="space-y-2 rounded-lg border border-[rgba(212,175,55,0.22)] bg-[rgba(4,4,10,0.5)] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Database className="h-3.5 w-3.5 text-[#00e5ff]" />
            <span className="font-mono-hud text-[9.5px] font-semibold tracking-[0.14em] text-[#f5f0e0]">
              {copy.info.manifestTitle}
            </span>
          </div>
          {manifest ? (
            <span
              className={`font-mono-hud rounded border px-1.5 py-0.5 text-[8px] font-semibold tracking-[0.1em] ${
                manifest.datasetMode === 'official_extract'
                  ? 'border-[rgba(0,230,118,0.4)] bg-[rgba(0,230,118,0.12)] text-[#00e676]'
                  : 'border-[rgba(255,149,0,0.42)] bg-[rgba(255,149,0,0.12)] text-[#ffb347]'
              }`}
            >
              {manifest.datasetMode === 'official_extract'
                ? copy.info.officialExtract
                : copy.info.devFixture}
            </span>
          ) : (
            <span className="font-mono-hud text-[8.5px] text-[#9b978e]">{copy.info.loading}</span>
          )}
        </div>

        {generatedLabel && (
          <div className="font-mono-hud text-[8.5px] text-[#9b978e]">
            {copy.info.generatedPrefix} {generatedLabel}
          </div>
        )}

        {manifest ? (
          <div className="divide-y divide-[rgba(245,240,224,0.08)] rounded border border-[rgba(245,240,224,0.08)] bg-[rgba(8,10,20,0.62)]">
            {Object.entries(manifest.categories).map(([key, cat]) => (
              <div key={key} className="space-y-0.5 px-2.5 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-hud text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#f5f0e0]">
                    {getManifestCategoryLabel(key, copy)}
                  </span>
                  <span
                    className={`font-mono-hud inline-flex items-center gap-1 rounded border px-1 py-px text-[7.5px] font-semibold tracking-[0.1em] ${
                      cat.status === 'available'
                        ? 'border-[rgba(0,230,118,0.34)] bg-[rgba(0,230,118,0.08)] text-[#00e676]'
                        : 'border-[rgba(255,149,0,0.38)] bg-[rgba(255,149,0,0.1)] text-[#ffb347]'
                    }`}
                  >
                    {cat.status === 'unavailable' && <AlertTriangle className="h-2.5 w-2.5" />}
                    {cat.status === 'available' ? copy.info.available : copy.info.unavailable}
                  </span>
                </div>
                <div className="font-mono-hud flex items-center justify-between gap-2 text-[8.5px] text-[#d4af37]">
                  <span className="truncate">
                    {cat.agencies.length > 0 ? cat.agencies.join(' · ') : copy.info.noAgencySource}
                  </span>
                  {cat.referenceYear !== undefined && (
                    <span className="shrink-0 text-[#9b978e]">
                      {copy.info.refPrefix} {cat.referenceYear}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-[#9b978e]">
            {copy.info.manifestReadingPrefix}{' '}
            <code className="font-mono-hud text-[#e8e6e0]">dataset-manifest.json</code>{' '}
            {copy.info.manifestReadingSuffix}
          </p>
        )}
      </div>

      {/* Sanitized agency credits */}
      <div className="space-y-2 rounded-lg border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.48)] p-3">
        <div className="font-mono-hud text-[9.5px] font-semibold tracking-[0.14em] text-[#d4af37]">
          {copy.info.sourcesTitle}
        </div>
        <ul className="space-y-1.5">
          {UPSTREAM_AGENCIES.map((agency) => {
            const safeUrl = sanitizeExternalUrl(agency.rawUrl);
            return (
              <li
                key={agency.name}
                className="flex items-center justify-between gap-2 rounded border border-[rgba(245,240,224,0.07)] bg-[rgba(8,10,20,0.52)] px-2.5 py-1.5"
              >
                <div className="min-w-0">
                  <div className="text-[11.5px] font-medium text-[#f5f0e0]">
                    {agency.name}
                  </div>
                  <div className="truncate text-[9.5px] text-[#9b978e]">
                    {copy.info[agency.roleKey]}
                  </div>
                </div>
                {safeUrl && (
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${copy.info.visitPrefix} ${agency.name}`}
                    className="font-mono-hud inline-flex shrink-0 items-center gap-1 rounded border border-[rgba(212,175,55,0.28)] px-1.5 py-0.5 text-[8.5px] text-[#f0d060] transition-colors hover:border-[#f0d060] hover:bg-[rgba(212,175,55,0.14)]"
                  >
                    <span>{copy.info.openLabel}</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      </div>
        </div>
      )}

      {activeTab === 'alerts' && (
        <div role="tabpanel" className="space-y-2.5">
          <div className="rounded-lg border border-[rgba(212,175,55,0.28)] bg-[rgba(4,4,10,0.54)] p-3">
            <p className="text-[11px] leading-relaxed text-[#e8e6e0]/90">
              {copy.info.guide.alertIntro}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px] text-[#9b978e]">
              <span>{copy.info.guide.alertAttributionPrefix}</span>
              {safePhivolcsUrl ? (
                <a
                  href={safePhivolcsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono-hud inline-flex items-center gap-1 text-[#00e5ff] hover:underline"
                >
                  <span>{copy.info.guide.alertAttributionLink}</span>
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              ) : (
                <span className="font-mono-hud text-[#f0d060]">
                  {copy.info.guide.alertAttributionLink}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            {PHIVOLCS_ALERT_LEVELS.map((entry) => {
              const isOpen = expandedAlertLevel === entry.level;
              return (
                <div
                  key={entry.level}
                  className="overflow-hidden rounded-lg border bg-[rgba(4,4,10,0.52)]"
                  style={{ borderColor: isOpen ? `${entry.color}88` : `${entry.color}40` }}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setExpandedAlertLevel(isOpen ? null : entry.level)
                    }
                    className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-[rgba(245,240,224,0.03)]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="font-mono-hud shrink-0 rounded border px-1.5 py-0.5 text-[8.5px] font-semibold tracking-[0.08em]"
                        style={{
                          color: entry.color,
                          borderColor: `${entry.color}66`,
                          backgroundColor: `${entry.color}18`,
                        }}
                      >
                        {entry.badge}
                      </span>
                      <span className="truncate text-[11.5px] font-medium text-[#f5f0e0]">
                        {entry.title[lang]}
                      </span>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="h-3.5 w-3.5 shrink-0 text-[#9b978e]" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#9b978e]" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="space-y-2 border-t border-[rgba(245,240,224,0.08)] bg-[rgba(8,10,20,0.56)] px-3 py-2.5">
                      <p className="text-[11px] leading-relaxed text-[#e8e6e0]/90">
                        {entry.meaning[lang]}
                      </p>
                      <div>
                        <div className="font-mono-hud mb-1 text-[8.5px] font-semibold tracking-[0.12em] text-[#d4af37]">
                          {copy.info.guide.actionStepsHeading}
                        </div>
                        <ul className="space-y-1 pl-3.5 text-[10.5px] leading-relaxed text-[#e8e6e0]/82">
                          {entry.actions[lang].map((step) => (
                            <li key={step} className="list-disc">
                              {step}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'emergency' && (
        <div role="tabpanel" className="space-y-3">
          {/* Community reference safety notice */}
          <div className="flex items-start gap-2 rounded-lg border border-[rgba(255,149,0,0.44)] bg-[rgba(255,149,0,0.09)] p-3 text-[11px] leading-relaxed text-[#ffc978]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff9500]" />
            <span>{copy.info.guide.directoryNotice}</span>
          </div>

          {/* Emergency Directory */}
          <div className="space-y-2 rounded-lg border border-[rgba(212,175,55,0.22)] bg-[rgba(4,4,10,0.5)] p-3">
            <div className="flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-[#00e5ff]" />
              <span className="font-mono-hud text-[9.5px] font-semibold tracking-[0.14em] text-[#f5f0e0]">
                {copy.info.guide.directoryHeading}
              </span>
            </div>

            <div className="space-y-1.5">
              {EMERGENCY_DIRECTORY.map((entry) => {
                const safeUrl = entry.sourceUrl
                  ? sanitizeExternalUrl(entry.sourceUrl)
                  : null;
                return (
                  <div
                    key={entry.id}
                    className="rounded border border-[rgba(245,240,224,0.08)] bg-[rgba(8,10,20,0.62)] px-2.5 py-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11.5px] font-semibold text-[#f5f0e0]">
                            {entry.name}
                          </span>
                          <span className="font-mono-hud rounded border border-[rgba(212,175,55,0.3)] bg-[rgba(212,175,55,0.1)] px-1 py-px text-[7.5px] font-semibold tracking-[0.08em] text-[#f0d060]">
                            {getScopeLabel(entry.scope, copy)}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#9b978e]">
                          {entry.role[lang]}
                        </div>
                      </div>
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${copy.info.visitPrefix} ${entry.name}`}
                          className="font-mono-hud inline-flex shrink-0 items-center gap-0.5 rounded border border-[rgba(212,175,55,0.28)] px-1.5 py-0.5 text-[8px] text-[#f0d060] hover:border-[#f0d060]"
                        >
                          <span>{copy.info.openLabel}</span>
                          <ExternalLink className="h-2 w-2" />
                        </a>
                      )}
                    </div>
                    <div className="font-mono-hud mt-1.5 text-[10px] font-medium text-[#00e5ff]">
                      {entry.referenceContact}
                    </div>
                    {entry.referenceNote && (
                      <div className="mt-0.5 text-[9.5px] leading-snug text-[#9b978e]">
                        {entry.referenceNote[lang]}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Go-Bag Checklist */}
          <div className="space-y-2 rounded-lg border border-[rgba(0,229,255,0.24)] bg-[rgba(4,4,10,0.5)] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-hud text-[9.5px] font-semibold tracking-[0.14em] text-[#f5f0e0]">
                {copy.info.guide.goBagHeading}
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono-hud rounded border border-[rgba(0,229,255,0.34)] bg-[rgba(0,229,255,0.1)] px-1.5 py-0.5 text-[8.5px] font-semibold text-[#00e5ff]">
                  {checkedGoBagIds.size} / {GO_BAG_CHECKLIST.length}
                </span>
                {checkedGoBagIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setCheckedGoBagIds(new Set())}
                    className="font-mono-hud inline-flex cursor-pointer items-center gap-1 rounded border border-[rgba(245,240,224,0.16)] px-1.5 py-0.5 text-[8px] text-[#9b978e] hover:text-[#f5f0e0]"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                    <span>{copy.info.guide.goBagReset}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              {GO_BAG_CHECKLIST.map((item) => {
                const checked = checkedGoBagIds.has(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleGoBagItem(item.id)}
                    aria-pressed={checked}
                    className={`flex w-full cursor-pointer items-start gap-2 rounded border px-2.5 py-2 text-left transition-colors ${
                      checked
                        ? 'border-[rgba(0,230,118,0.32)] bg-[rgba(0,230,118,0.06)]'
                        : 'border-[rgba(245,240,224,0.08)] bg-[rgba(8,10,20,0.58)] hover:border-[rgba(212,175,55,0.34)]'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00e676]" />
                    ) : (
                      <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9b978e]" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span
                          className={`text-[11px] font-medium ${
                            checked ? 'text-[#8ef5c0] line-through' : 'text-[#f5f0e0]'
                          }`}
                        >
                          {item.label[lang]}
                        </span>
                        <span className="font-mono-hud text-[7.5px] tracking-[0.08em] text-[#d4af37]/85">
                          {getGoBagCategoryLabel(item.category, copy)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10px] leading-snug text-[#9b978e]">
                        {item.detail[lang]}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
