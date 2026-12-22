import { AGENCY_LINKS, getDisclaimer } from '@lantaw/core';
import {
  AlertTriangle,
  Database,
  ExternalLink,
  Languages,
  ShieldAlert,
} from 'lucide-react';
import {
  formatPhtTimestamp,
  sanitizeExternalUrl,
} from '../../lib/telemetryFormat';
import { getUiCopy, type UiCopy } from '../../lib/uiCopy';
import { useTwinStore } from '../../state/useTwinStore';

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

export function InfoDrawer() {
  const { datasets, lang } = useTwinStore();
  const copy = getUiCopy(lang);
  const manifest = datasets?.manifest ?? null;
  const generatedLabel = formatPhtTimestamp(manifest?.generatedAt);

  return (
    <div className="space-y-3">
      {/* Mission summary */}
      <div className="rounded-lg border border-[rgba(212,175,55,0.28)] bg-[rgba(4,4,10,0.54)] p-3">
        <div className="font-mono-hud text-[9.5px] font-semibold tracking-[0.18em] text-[#f0d060]">
          {copy.info.missionTitle}
        </div>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#e8e6e0]/90">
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
  );
}
