import {
  AGENCY_LINKS,
  evaluateAreaRisk,
  evaluatePointRisk,
  getDisclaimer,
  getSeverityLabel,
  translateSlopeSteepness,
  type FacilityDistance,
  type HazardCategory,
  type HazardCategoryAssessment,
  type HazardSeverityLevel,
  type SupportedLanguage,
} from '@lantaw/core';
import {
  AlertTriangle,
  BookmarkPlus,
  Camera,
  Check,
  CheckCircle2,
  Compass,
  Download,
  ExternalLink,
  Flame,
  Hospital,
  Link2,
  MapPin,
  Mountain,
  Printer,
  Route,
  Search,
  ShieldAlert,
  Star,
  Trash2,
  Waves,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PlacePhotoCard } from '../PlacePhotoCard';
import { findNearestNamedPlaceOrStreet } from '../../lib/placeLabels';
import { matchCamiguinLandmark } from '../../lib/placePhotos';
import { mergeLiveNoahHazards } from '../../lib/noahLive';
import {
  buildRiskCardSummaryModel,
  exportRiskCardPng,
  printRiskCard,
} from '../../lib/riskCardExport';
import {
  findSavedPlaceNear,
  MAX_SAVED_PLACE_LABEL_LENGTH,
  MAX_SAVED_PLACES,
} from '../../lib/savedPlaces';
import { buildGoogleStreetViewExternalUrl } from '../../lib/streetView';
import { getUiCopy, type UiCopy } from '../../lib/uiCopy';
import { serializeUrlState } from '../../lib/urlState';
import { useTwinStore } from '../../state/useTwinStore';

const CATEGORY_META: Record<HazardCategory, { icon: LucideIcon; accent: string }> = {
  volcanic: { icon: Flame, accent: '#ff3d3d' },
  landslide: { icon: Mountain, accent: '#ff9500' },
  flood: { icon: Waves, accent: '#00b8d4' },
  storm_surge: { icon: ShieldAlert, accent: '#e040fb' },
};

const SEVERITY_BADGE: Record<HazardSeverityLevel, string> = {
  1: 'border-[rgba(240,208,96,0.4)] bg-[rgba(240,208,96,0.12)] text-[#f0d060]',
  2: 'border-[rgba(255,149,0,0.44)] bg-[rgba(255,149,0,0.14)] text-[#ffb347]',
  3: 'border-[rgba(255,107,53,0.5)] bg-[rgba(255,107,53,0.16)] text-[#ff8a5b]',
  4: 'border-[rgba(255,61,61,0.58)] bg-[rgba(255,61,61,0.18)] text-[#ff6b6b]',
};

function formatSubType(raw: string): string {
  return raw.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function overallBannerClass(categories: readonly HazardCategoryAssessment[]): string {
  let maxSeverity: HazardSeverityLevel | null = null;
  let hasUnavailable = false;

  for (const item of categories) {
    if (item.status === 'present' && item.highestSeverityLevel !== null) {
      if (maxSeverity === null || item.highestSeverityLevel > maxSeverity) {
        maxSeverity = item.highestSeverityLevel;
      }
    } else if (item.status === 'unavailable') {
      hasUnavailable = true;
    }
  }

  if (maxSeverity !== null && maxSeverity >= 3) {
    return 'border-[rgba(255,61,61,0.42)] bg-[rgba(255,61,61,0.1)] text-[#f5f0e0]';
  }
  if (maxSeverity !== null) {
    return 'border-[rgba(255,149,0,0.42)] bg-[rgba(255,149,0,0.1)] text-[#f5f0e0]';
  }
  if (hasUnavailable) {
    return 'border-[rgba(255,149,0,0.34)] bg-[rgba(255,149,0,0.08)] text-[#f5f0e0]';
  }
  return 'border-[rgba(0,230,118,0.35)] bg-[rgba(0,230,118,0.08)] text-[#f5f0e0]';
}

function SeverityMeterBars({
  assessment,
  accent,
}: {
  assessment: HazardCategoryAssessment;
  accent: string;
}) {
  const filledCount =
    assessment.status === 'present'
      ? Math.max(1, Math.min(4, assessment.highestSeverityLevel ?? 2))
      : 0;
  const barColor =
    assessment.status === 'clear'
      ? '#00e676'
      : assessment.status === 'unavailable'
        ? '#ff9500'
        : accent;

  return (
    <div
      className="flex items-center gap-1"
      aria-hidden="true"
    >
      {[1, 2, 3, 4].map((step) => {
        const active = step <= filledCount;
        return (
          <span
            key={step}
            className="h-1.5 flex-1 rounded-full transition-colors"
            style={{
              backgroundColor: active
                ? barColor
                : assessment.status === 'clear'
                  ? 'rgba(0, 230, 118, 0.22)'
                  : 'rgba(245, 240, 224, 0.12)',
            }}
          />
        );
      })}
    </div>
  );
}

function RiskSummaryMatrix({
  categories,
  copy,
}: {
  categories: readonly HazardCategoryAssessment[];
  copy: UiCopy;
}) {
  const statusShortLabel = (item: HazardCategoryAssessment): string => {
    if (item.status === 'clear') return copy.polish.severityBarClear;
    if (item.status === 'unavailable') return copy.polish.severityBarUnavailable;
    switch (item.highestSeverityLevel) {
      case 1:
        return copy.polish.severityBarLow;
      case 2:
        return copy.polish.severityBarModerate;
      case 3:
        return copy.polish.severityBarHigh;
      case 4:
        return copy.polish.severityBarVeryHigh;
      default:
        return copy.risk.mappedBadge;
    }
  };

  const categoryShort = (cat: HazardCategory): string => {
    switch (cat) {
      case 'flood':
        return copy.categories.floodShort;
      case 'landslide':
        return copy.categories.landslideShort;
      case 'storm_surge':
        return copy.categories.stormSurgeShort;
      case 'volcanic':
        return copy.categories.volcanicShort;
    }
  };

  return (
    <div className="grid grid-cols-2 gap-1.5">
      {categories.map((item) => {
        const meta = CATEGORY_META[item.category];
        const Icon = meta.icon;
        const label = statusShortLabel(item);
        const valueColor =
          item.status === 'clear'
            ? 'text-[#00e676]'
            : item.status === 'unavailable'
              ? 'text-[#ffb347]'
              : item.highestSeverityLevel !== null && item.highestSeverityLevel >= 3
                ? 'text-[#ff8a5b]'
                : 'text-[#f0d060]';

        return (
          <div
            key={item.category}
            className="rounded-lg border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.56)] px-2.5 py-2"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex min-w-0 items-center gap-1 text-[10.5px] font-medium text-[#e8e6e0]">
                <Icon
                  className="h-3 w-3 shrink-0"
                  style={{ color: item.status === 'clear' ? '#00e676' : meta.accent }}
                  strokeWidth={1.85}
                />
                <span className="truncate">{categoryShort(item.category)}</span>
              </span>
              <span className={`font-mono-hud shrink-0 text-[8.5px] font-semibold uppercase tracking-[0.06em] ${valueColor}`}>
                {label}
              </span>
            </div>
            <div className="mt-1.5">
              <SeverityMeterBars assessment={item} accent={meta.accent} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function HazardCard({
  assessment,
  copy,
  lang,
}: {
  assessment: HazardCategoryAssessment;
  copy: UiCopy;
  lang: SupportedLanguage;
}) {
  const meta = CATEGORY_META[assessment.category];
  const categoryLabel = copy.categories[assessment.category];
  const Icon = meta.icon;

  if (assessment.status === 'unavailable') {
    return (
      <div className="rounded-lg border border-[rgba(255,149,0,0.28)] bg-[rgba(255,149,0,0.06)] p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon className="h-3.5 w-3.5 shrink-0 text-[#ff9500]" strokeWidth={1.85} />
            <span className="text-[12px] font-medium text-[#f5f0e0]">{categoryLabel}</span>
          </div>
          <span className="font-mono-hud inline-flex shrink-0 items-center gap-1 rounded border border-[rgba(255,149,0,0.38)] bg-[rgba(255,149,0,0.12)] px-1.5 py-0.5 text-[8.5px] font-semibold tracking-[0.08em] text-[#ffb347]">
            <AlertTriangle className="h-2.5 w-2.5" />
            {copy.risk.unavailableBadge}
          </span>
        </div>
        <div className="font-mono-hud mt-1.5 text-[9.5px] tracking-[0.06em] text-[#ffb347]">
          {copy.risk.unavailableNotice}
        </div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-[#e8e6e0]/82">
          {assessment.guidance}
        </p>
      </div>
    );
  }

  if (assessment.status === 'clear') {
    return (
      <div className="rounded-lg border border-[rgba(0,230,118,0.22)] bg-[rgba(0,230,118,0.05)] p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon className="h-3.5 w-3.5 shrink-0 text-[#00e676]" strokeWidth={1.85} />
            <span className="text-[12px] font-medium text-[#f5f0e0]">{categoryLabel}</span>
          </div>
          <span className="font-mono-hud inline-flex shrink-0 items-center gap-1 rounded border border-[rgba(0,230,118,0.35)] bg-[rgba(0,230,118,0.1)] px-1.5 py-0.5 text-[8.5px] font-semibold tracking-[0.08em] text-[#00e676]">
            <CheckCircle2 className="h-2.5 w-2.5" />
            {copy.risk.clearBadge}
          </span>
        </div>
        <div className="mt-1.5 text-[11.5px] font-medium text-[#00e676]/95">
          {assessment.headline}
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-[#9b978e]">
          {assessment.guidance}
        </p>
      </div>
    );
  }

  const level = assessment.highestSeverityLevel ?? 2;
  const severityBadgeText =
    assessment.highestSeverityLevel !== null
      ? getSeverityLabel(assessment.highestSeverityLevel, lang)
      : copy.risk.mappedBadge;

  return (
    <div
      className="rounded-lg border bg-[rgba(4,4,10,0.52)] p-3"
      style={{ borderColor: `${meta.accent}52` }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: meta.accent }} strokeWidth={1.85} />
          <span className="text-[12px] font-medium text-[#f5f0e0]">{categoryLabel}</span>
        </div>
        <span
          className={`font-mono-hud shrink-0 rounded border px-1.5 py-0.5 text-[8.5px] font-semibold uppercase tracking-[0.1em] ${SEVERITY_BADGE[level]}`}
        >
          {severityBadgeText}
        </span>
      </div>

      <div className="mt-1.5 text-[12px] font-medium text-[#f5f0e0]">
        {assessment.headline}
      </div>
      <div className="mt-1.5 max-w-[110px]">
        <SeverityMeterBars assessment={assessment} accent={meta.accent} />
      </div>
      <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#e8e6e0]/85">
        {assessment.guidance}
      </p>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {assessment.subTypes.map((sub) => (
          <span
            key={sub}
            className="font-mono-hud rounded border border-[rgba(245,240,224,0.12)] bg-[rgba(245,240,224,0.04)] px-1.5 py-0.5 text-[8.5px] text-[#e8e6e0]/85"
          >
            {formatSubType(sub)}
          </span>
        ))}
        {assessment.agencies.length > 0 && (
          <span className="font-mono-hud ml-auto text-[8.5px] tracking-[0.06em] text-[#d4af37]">
            {assessment.agencies.join(' · ')}
            {assessment.referenceYears.length > 0
              ? ` (${assessment.referenceYears.join(', ')})`
              : ''}
          </span>
        )}
      </div>
    </div>
  );
}

function FacilityCard({
  label,
  facility,
  icon: Icon,
  osmDisclaimer,
  onFocus,
}: {
  label: string;
  facility: FacilityDistance;
  icon: LucideIcon;
  osmDisclaimer: string;
  onFocus: (facility: FacilityDistance) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onFocus(facility)}
      className="w-full cursor-pointer rounded-lg border border-[rgba(245,240,224,0.12)] bg-[rgba(4,4,10,0.48)] p-3 text-left transition-colors hover:border-[rgba(212,175,55,0.4)] hover:bg-[rgba(212,175,55,0.05)]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Icon className="h-3.5 w-3.5 shrink-0 text-[#00e5ff]" strokeWidth={1.85} />
          <div className="min-w-0">
            <div className="font-mono-hud text-[8.5px] tracking-[0.14em] text-[#9b978e]">
              {label}
            </div>
            <div className="truncate text-[12px] font-medium text-[#f5f0e0]">
              {facility.name}
            </div>
          </div>
        </div>
        <span className="font-mono-hud shrink-0 rounded border border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.08)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#00e5ff]">
          {facility.distanceKm.toFixed(1)} km
        </span>
      </div>
      <div className="mt-1 text-[10.5px] text-[#9b978e]">
        {facility.barangay}, {facility.municipality}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
        <div className="font-mono-hud inline-block rounded border border-[rgba(255,149,0,0.28)] bg-[rgba(255,149,0,0.07)] px-1.5 py-0.5 text-[8.5px] leading-snug text-[#ffb347]">
          {osmDisclaimer}
        </div>
        <a
          href={buildGoogleStreetViewExternalUrl(facility.lat, facility.lng)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => event.stopPropagation()}
          className="font-mono-hud inline-flex items-center gap-1 rounded border border-[rgba(0,229,255,0.34)] bg-[rgba(0,229,255,0.08)] px-1.5 py-0.5 text-[8px] font-semibold text-[#80f2ff] transition-colors hover:border-[#00e5ff] hover:bg-[rgba(0,229,255,0.18)]"
        >
          <Camera className="h-2.5 w-2.5" aria-hidden="true" />
          <span>Street View</span>
          <ExternalLink className="h-2 w-2" aria-hidden="true" />
        </a>
      </div>
    </button>
  );
}

function OfficialSourceCredits({
  heading,
  disclaimer,
}: {
  heading: string;
  disclaimer: string;
}) {
  return (
    <div className="space-y-2 rounded-lg border border-[rgba(245,240,224,0.08)] bg-[rgba(4,4,10,0.44)] p-3">
      <div className="font-mono-hud text-[9px] tracking-[0.16em] text-[#d4af37]">
        {heading}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['DOST-PHIVOLCS', AGENCY_LINKS.PHIVOLCS],
            ['UP NOAH', AGENCY_LINKS.UP_NOAH],
            ['MGB', AGENCY_LINKS.MGB],
            ['OpenStreetMap', AGENCY_LINKS.OSM],
          ] as const
        ).map(([name, href]) => (
          <a
            key={name}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono-hud inline-flex items-center gap-1 rounded border border-[rgba(212,175,55,0.24)] px-1.5 py-0.5 text-[9px] text-[#e8e6e0] transition-colors hover:border-[#d4af37] hover:text-[#f0d060]"
          >
            <span>{name}</span>
            <ExternalLink className="h-2.5 w-2.5 opacity-70" />
          </a>
        ))}
      </div>
      <p className="text-[10.5px] leading-relaxed text-[#9b978e]">{disclaimer}</p>
    </div>
  );
}

export function RiskInspectorDrawer() {
  const {
    datasets,
    datasetsError,
    selectedPin,
    selectedBoundaryId,
    activeLayers,
    basemap,
    viewMode,
    lang,
    liveNoahEnabled,
    liveNoahStatus,
    noahDataVersion,
    setActiveDrawer,
    mapControllerRef,
    savedPlaces,
    addSavedPlace,
    deleteSavedPlace,
  } = useTwinStore();

  const copy = getUiCopy(lang);
  const localizedDisclaimer = getDisclaimer(lang);
  const [copied, setCopied] = useState(false);
  const [pngState, setPngState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [exportError, setExportError] = useState<string | null>(null);
  const [savingPlaceOpen, setSavingPlaceOpen] = useState(false);
  const [placeLabelInput, setPlaceLabelInput] = useState('');

  useEffect(() => {
    setExportError(null);
    setPngState('idle');
    setSavingPlaceOpen(false);
    setPlaceLabelInput('');
  }, [selectedPin?.lat, selectedPin?.lng, selectedBoundaryId, lang]);

  const pointReport = useMemo(() => {
    if (!selectedPin || !datasets) return null;
    const replacedCategories = new Set<HazardCategory>();
    if (liveNoahEnabled && liveNoahStatus === 'live') {
      for (const category of ['flood', 'landslide', 'storm_surge'] as const) {
        if (activeLayers.has(category)) {
          replacedCategories.add(category);
        }
      }
    }
    const liveFeatures =
      replacedCategories.size > 0
        ? (
            mapControllerRef.current?.queryNoahHazardsAtPoint(selectedPin.lat, selectedPin.lng) ??
            []
          ).filter((feature) => replacedCategories.has(feature.properties.hazard_category))
        : [];
    const hazards =
      replacedCategories.size > 0
        ? mergeLiveNoahHazards(datasets.hazards, liveFeatures, replacedCategories)
        : datasets.hazards;
    return evaluatePointRisk(
      {
        lat: selectedPin.lat,
        lng: selectedPin.lng,
        elevationM: selectedPin.elevationM,
        slopeDeg: selectedPin.slopeDeg,
      },
      {
        ...datasets,
        hazards,
      },
      lang,
    );
  }, [
    selectedPin,
    datasets,
    lang,
    activeLayers,
    liveNoahEnabled,
    liveNoahStatus,
    noahDataVersion,
    mapControllerRef,
  ]);

  const areaReport = useMemo(() => {
    if (selectedPin || !selectedBoundaryId || !datasets) return null;
    return evaluateAreaRisk(selectedBoundaryId, datasets, lang);
  }, [selectedPin, selectedBoundaryId, datasets, lang]);

  const handleCopyShareLink = async () => {
    let url = typeof window !== 'undefined' ? window.location.href : '';
    if (typeof window !== 'undefined' && (selectedPin || selectedBoundaryId)) {
      const query = serializeUrlState({
        pin: selectedPin ? { lat: selectedPin.lat, lng: selectedPin.lng } : null,
        boundaryId: selectedPin ? null : selectedBoundaryId,
        layers: [...activeLayers],
        basemap,
        viewMode,
        lang,
      });
      url = `${window.location.origin}${window.location.pathname}${query}${window.location.hash}`;
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
      } finally {
        document.body.removeChild(textarea);
      }
    }

    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleFocusFacility = (facility: FacilityDistance) => {
    mapControllerRef.current?.flyTo({
      lat: facility.lat,
      lng: facility.lng,
      zoom: 14.8,
    });
  };

  const buildCurrentCardModel = () => {
    if (selectedPin && pointReport) {
      return buildRiskCardSummaryModel(
        { mode: 'point', report: pointReport },
        lang,
      );
    }
    if (areaReport) {
      return buildRiskCardSummaryModel(
        { mode: 'area', report: areaReport },
        lang,
      );
    }
    return null;
  };

  const handleSavePng = async () => {
    const model = buildCurrentCardModel();
    if (!model) return;
    setExportError(null);
    setPngState('saving');
    try {
      await exportRiskCardPng(model);
      setPngState('saved');
      window.setTimeout(() => setPngState('idle'), 2200);
    } catch {
      setPngState('idle');
      setExportError(copy.risk.exportError);
    }
  };

  const handlePrintBrief = () => {
    const model = buildCurrentCardModel();
    if (!model) return;
    setExportError(null);
    try {
      printRiskCard(model);
    } catch {
      setExportError(copy.risk.exportError);
    }
  };

  if (!datasets && datasetsError) {
    return (
      <div className="space-y-3">
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[rgba(255,61,61,0.48)] bg-[rgba(255,61,61,0.12)] p-3 text-[11.5px] leading-relaxed text-[#ffb3b3]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff6b6b]" />
          <div>
            <div className="font-mono-hud text-[10px] font-semibold tracking-[0.16em] text-[#ff6b6b]">
              {copy.risk.datasetLoadError}
            </div>
            <p className="mt-1 text-[11px] text-[#f5f0e0]/88">{datasetsError}</p>
            {selectedPin && (
              <div className="font-mono-hud mt-1.5 text-[11px] text-[#e8e6e0]">
                {selectedPin.lat.toFixed(4)}° N, {selectedPin.lng.toFixed(4)}° E
              </div>
            )}
          </div>
        </div>
        <OfficialSourceCredits
          heading={copy.risk.officialSourceCredits}
          disclaimer={localizedDisclaimer}
        />
      </div>
    );
  }

  if (!datasets && (selectedPin || selectedBoundaryId)) {
    return (
      <div className="space-y-3">
        <div className="rounded-lg border border-[rgba(212,175,55,0.24)] bg-[rgba(4,4,10,0.5)] p-3">
          <div className="font-mono-hud text-[10px] tracking-[0.16em] text-[#f0d060]">
            {copy.risk.loadingDatasets}
          </div>
          {selectedPin && (
            <div className="font-mono-hud mt-1.5 text-[11.5px] text-[#e8e6e0]">
              {selectedPin.lat.toFixed(4)}° N, {selectedPin.lng.toFixed(4)}° E
            </div>
          )}
        </div>
      </div>
    );
  }

  // Point Mode
  if (selectedPin && pointReport) {
    const isOnIsland = pointReport.locationStatus === 'on_island';
    const isOffshore = pointReport.locationStatus === 'offshore';
    const isOutOfBounds = pointReport.locationStatus === 'out_of_bounds';
    const slopeInfo = translateSlopeSteepness(pointReport.slopeDeg, lang);
    const matchedSavedPlace = isOnIsland
      ? findSavedPlaceNear(selectedPin.lat, selectedPin.lng, savedPlaces)
      : null;
    const atSavedLimit = savedPlaces.length >= MAX_SAVED_PLACES && !matchedSavedPlace;

    const handleConfirmSavePlace = () => {
      const label = placeLabelInput.trim() || copy.savedPlaces.defaultLabel;
      addSavedPlace({
        label,
        lat: selectedPin.lat,
        lng: selectedPin.lng,
        barangay: pointReport.barangay,
        municipality: pointReport.municipality,
      });
      setSavingPlaceOpen(false);
      setPlaceLabelInput('');
    };

    const title = isOutOfBounds
      ? copy.risk.outOfBoundsTitle
      : isOffshore
        ? copy.risk.offshoreTitle
        : pointReport.barangay && pointReport.municipality
          ? `${pointReport.barangay.toUpperCase()}, ${pointReport.municipality.toUpperCase()}`
          : (pointReport.municipality?.toUpperCase() ?? copy.risk.camiguinFallbackTitle);
    const matchedLandmark = matchCamiguinLandmark(pointReport.lat, pointReport.lng);
    const nearbyOsmPlace = !matchedLandmark
      ? findNearestNamedPlaceOrStreet(pointReport.lat, pointReport.lng, datasets?.places)
      : null;
    const primaryHeaderTitle = matchedLandmark
      ? matchedLandmark.name.toUpperCase()
      : nearbyOsmPlace
        ? nearbyOsmPlace.name.toUpperCase()
        : title;
    const hasSpecificPlaceTitle = Boolean(matchedLandmark || nearbyOsmPlace);

    return (
      <div className="space-y-3">
        {/* Location header */}
        <div className="rounded-lg border border-[rgba(212,175,55,0.3)] bg-[rgba(4,4,10,0.58)] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-hud rounded border border-[rgba(0,229,255,0.35)] bg-[rgba(0,229,255,0.1)] px-1.5 py-0.5 text-[8.5px] font-semibold tracking-[0.14em] text-[#00e5ff]">
              {isOutOfBounds
                ? copy.risk.outOfBoundsBadge
                : isOffshore
                  ? copy.risk.offshoreBadge
                  : copy.risk.pointInspectBadge}
            </span>
            <span className="font-mono-hud text-[9.5px] text-[#9b978e]">
              {pointReport.lat.toFixed(4)}°N, {pointReport.lng.toFixed(4)}°E
            </span>
          </div>
          <h3 className="font-mono-hud mt-2 text-[13px] font-semibold tracking-[0.06em] text-[#f5f0e0]">
            {primaryHeaderTitle}
          </h3>
          {hasSpecificPlaceTitle && (
            <div className="font-mono-hud mt-0.5 text-[9.5px] tracking-[0.08em] text-[#00e5ff]">
              {title}
            </div>
          )}

          <div className="mt-2.5 grid grid-cols-3 gap-1.5">
            <div className="rounded border border-[rgba(245,240,224,0.08)] bg-[rgba(8,10,20,0.7)] px-2 py-1.5">
              <div className="font-mono-hud text-[8px] tracking-[0.14em] text-[#9b978e]">
                {copy.risk.elevLabel}
              </div>
              <div className="font-mono-hud mt-0.5 text-[11.5px] font-medium text-[#f5f0e0]">
                {pointReport.elevationM !== null
                  ? `${pointReport.elevationM}m`
                  : lang === 'ceb'
                    ? 'Walay datos'
                    : 'N/A'}
              </div>
            </div>
            <div className="rounded border border-[rgba(245,240,224,0.08)] bg-[rgba(8,10,20,0.7)] px-2 py-1.5">
              <div className="font-mono-hud text-[8px] tracking-[0.14em] text-[#9b978e]">
                {copy.risk.slopeLabel}
              </div>
              <div className="font-mono-hud mt-0.5 text-[11.5px] font-medium text-[#f5f0e0]">
                {pointReport.slopeDeg !== null
                  ? `${pointReport.slopeDeg.toFixed(1)}°`
                  : slopeInfo.label}
              </div>
              {pointReport.slopeDeg !== null && (
                <span
                  className={`font-mono-hud mt-1 inline-block rounded border px-1 py-0.5 text-[7.5px] font-semibold leading-tight tracking-[0.06em] ${
                    slopeInfo.band === 'very_steep'
                      ? 'border-[rgba(255,61,61,0.5)] bg-[rgba(255,61,61,0.16)] text-[#ff6b6b]'
                      : slopeInfo.band === 'steep'
                        ? 'border-[rgba(255,149,0,0.45)] bg-[rgba(255,149,0,0.14)] text-[#ffb347]'
                        : slopeInfo.band === 'moderate'
                          ? 'border-[rgba(240,208,96,0.4)] bg-[rgba(240,208,96,0.12)] text-[#f0d060]'
                          : 'border-[rgba(0,230,118,0.34)] bg-[rgba(0,230,118,0.1)] text-[#00e676]'
                  }`}
                >
                  {slopeInfo.label}
                </span>
              )}
            </div>
            <div className="rounded border border-[rgba(245,240,224,0.08)] bg-[rgba(8,10,20,0.7)] px-2 py-1.5">
              <div className="font-mono-hud text-[8px] tracking-[0.14em] text-[#9b978e]">
                {copy.risk.hibokLabel}
              </div>
              <div className="font-mono-hud mt-0.5 text-[11.5px] font-medium text-[#f0d060]">
                {pointReport.distanceToHibokHibokKm !== null
                  ? `${pointReport.distanceToHibokHibokKm.toFixed(1)} km`
                  : lang === 'ceb'
                    ? 'Walay datos'
                    : 'N/A'}
              </div>
            </div>
          </div>
        </div>

        {/* Place photo preview (landmark / nearby Commons / municipality fallback) */}
        {!isOutOfBounds && (
          <PlacePhotoCard
            lat={pointReport.lat}
            lng={pointReport.lng}
            municipality={pointReport.municipality ?? matchedLandmark?.municipality ?? null}
            barangay={pointReport.barangay}
          />
        )}

        {/* Save Place / Home Watch bookmarking (on-island only) */}
        {isOnIsland && (
          <div className="rounded-lg border border-[rgba(212,175,55,0.28)] bg-[rgba(4,4,10,0.52)] p-2.5">
            {matchedSavedPlace ? (
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="inline-flex shrink-0 items-center gap-1 rounded border border-[rgba(212,175,55,0.5)] bg-[rgba(212,175,55,0.16)] px-1.5 py-0.5 font-mono-hud text-[9px] font-semibold tracking-[0.08em] text-[#f0d060]">
                    <Star className="h-2.5 w-2.5 fill-current" />
                    <span>{copy.savedPlaces.savedBadge}</span>
                  </span>
                  <span className="truncate text-[12px] font-medium text-[#f5f0e0]">
                    {matchedSavedPlace.label}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => deleteSavedPlace(matchedSavedPlace.id)}
                  aria-label={`${copy.savedPlaces.removeAriaPrefix} ${matchedSavedPlace.label}`}
                  className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded border border-[rgba(245,240,224,0.14)] text-[#9b978e] transition-colors hover:border-[rgba(255,61,61,0.5)] hover:text-[#ff6b6b]"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ) : savingPlaceOpen ? (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    maxLength={MAX_SAVED_PLACE_LABEL_LENGTH}
                    value={placeLabelInput}
                    onChange={(event) => setPlaceLabelInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        handleConfirmSavePlace();
                      } else if (event.key === 'Escape') {
                        event.preventDefault();
                        event.stopPropagation();
                        setSavingPlaceOpen(false);
                        setPlaceLabelInput('');
                      }
                    }}
                    placeholder={copy.savedPlaces.inputPlaceholder}
                    aria-label={copy.savedPlaces.inputPlaceholder}
                    className="font-mono-hud min-w-0 flex-1 rounded border border-[rgba(212,175,55,0.4)] bg-[rgba(8,10,20,0.9)] px-2 py-1.5 text-[11px] text-[#f5f0e0] placeholder:text-[#9b978e]/70 focus:border-[#f0d060] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleConfirmSavePlace}
                    className="font-mono-hud shrink-0 cursor-pointer rounded border border-[#d4af37] bg-[rgba(212,175,55,0.2)] px-2.5 py-1.5 text-[9.5px] font-semibold tracking-[0.08em] text-[#f0d060] transition-colors hover:bg-[rgba(212,175,55,0.34)]"
                  >
                    {copy.savedPlaces.confirmSave}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSavingPlaceOpen(false);
                      setPlaceLabelInput('');
                    }}
                    aria-label={copy.savedPlaces.cancel}
                    className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded border border-[rgba(245,240,224,0.16)] text-[#9b978e] transition-colors hover:text-[#f5f0e0]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      copy.savedPlaces.presetHome,
                      copy.savedPlaces.presetFamily,
                      copy.savedPlaces.presetWork,
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setPlaceLabelInput(preset)}
                      className="font-mono-hud cursor-pointer rounded border border-[rgba(245,240,224,0.14)] bg-[rgba(8,10,20,0.7)] px-1.5 py-0.5 text-[8.5px] text-[#e8e6e0]/85 transition-colors hover:border-[rgba(212,175,55,0.45)] hover:text-[#f0d060]"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <div className="font-mono-hud text-[8.5px] text-[#9b978e]">
                  {copy.savedPlaces.localOnlyHint}
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                <button
                  type="button"
                  disabled={atSavedLimit}
                  onClick={() => {
                    setPlaceLabelInput(copy.savedPlaces.defaultLabel);
                    setSavingPlaceOpen(true);
                  }}
                  className="font-mono-hud inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded border border-[rgba(212,175,55,0.45)] bg-[rgba(212,175,55,0.08)] px-2.5 py-1.5 text-[10px] font-semibold tracking-[0.1em] text-[#f0d060] transition-colors hover:border-[#f0d060] hover:bg-[rgba(212,175,55,0.18)] disabled:cursor-not-allowed disabled:border-[rgba(245,240,224,0.14)] disabled:bg-transparent disabled:text-[#9b978e]"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  <span>{copy.savedPlaces.saveButton}</span>
                </button>
                {atSavedLimit && (
                  <p className="text-[10px] leading-snug text-[#ffb347]">
                    {copy.savedPlaces.limitReachedNote}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Action buttons */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!isOnIsland}
            onClick={() => setActiveDrawer('route')}
            className="font-mono-hud inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#d4af37] bg-[rgba(212,175,55,0.16)] px-2.5 py-2 text-[10px] font-semibold tracking-[0.1em] text-[#f0d060] transition-colors hover:bg-[rgba(212,175,55,0.28)] disabled:cursor-not-allowed disabled:border-[rgba(245,240,224,0.14)] disabled:bg-[rgba(4,4,10,0.45)] disabled:text-[#9b978e]"
          >
            <Route className="h-3.5 w-3.5" />
            <span>{copy.risk.findSafeRoute}</span>
          </button>
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="font-mono-hud inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[rgba(245,240,224,0.2)] bg-[rgba(4,4,10,0.55)] px-2.5 py-2 text-[10px] font-medium tracking-[0.1em] text-[#e8e6e0] transition-colors hover:border-[#00e5ff] hover:text-[#00e5ff]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#00e676]" />
                <span className="text-[#00e676]">{copy.risk.copiedLink}</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5" />
                <span>{copy.risk.copyShareLink}</span>
              </>
            )}
          </button>
          <button
            type="button"
            disabled={pngState === 'saving'}
            onClick={() => void handleSavePng()}
            className="font-mono-hud inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[rgba(212,175,55,0.4)] bg-[rgba(4,4,10,0.55)] px-2.5 py-2 text-[10px] font-medium tracking-[0.1em] text-[#f0d060] transition-colors hover:border-[#f0d060] hover:bg-[rgba(212,175,55,0.14)] disabled:cursor-wait disabled:opacity-70"
          >
            {pngState === 'saved' ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#00e676]" />
                <span className="text-[#00e676]">{copy.risk.savedPng}</span>
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                <span>{pngState === 'saving' ? copy.risk.savingPng : copy.risk.savePng}</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handlePrintBrief}
            className="font-mono-hud inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[rgba(245,240,224,0.2)] bg-[rgba(4,4,10,0.55)] px-2.5 py-2 text-[10px] font-medium tracking-[0.1em] text-[#e8e6e0] transition-colors hover:border-[#00e5ff] hover:text-[#00e5ff]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{copy.risk.printBrief}</span>
          </button>
          <button
            type="button"
            disabled={!isOnIsland}
            onClick={() => setActiveDrawer('street')}
            className="font-mono-hud col-span-2 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[rgba(0,229,255,0.42)] bg-[rgba(0,229,255,0.1)] px-2.5 py-2 text-[10px] font-semibold tracking-[0.12em] text-[#80f2ff] transition-colors hover:border-[#00e5ff] hover:bg-[rgba(0,229,255,0.2)] disabled:cursor-not-allowed disabled:border-[rgba(245,240,224,0.14)] disabled:bg-[rgba(4,4,10,0.45)] disabled:text-[#9b978e]"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>{copy.streetView.riskInspectorButton}</span>
          </button>
        </div>

        {exportError && (
          <div
            role="alert"
            className="rounded-lg border border-[rgba(255,61,61,0.4)] bg-[rgba(255,61,61,0.1)] px-2.5 py-2 text-[10.5px] text-[#ffb3b3]"
          >
            {exportError}
          </div>
        )}

        {/* Out-of-bounds or Offshore clean cards */}
        {isOutOfBounds && (
          <div className="space-y-2 rounded-lg border border-[rgba(255,149,0,0.34)] bg-[rgba(255,149,0,0.08)] p-3.5">
            <div className="flex items-center gap-2 text-[12px] font-semibold text-[#ffb347]">
              <Compass className="h-4 w-4 shrink-0" />
              <span>{copy.risk.outOfBoundsHeading}</span>
            </div>
            <p className="text-[11.5px] leading-relaxed text-[#e8e6e0]/88">
              {copy.risk.outOfBoundsBody}
            </p>
            <button
              type="button"
              onClick={() => setActiveDrawer('search')}
              className="font-mono-hud mt-1 inline-flex cursor-pointer items-center gap-1.5 rounded border border-[rgba(212,175,55,0.4)] px-2.5 py-1 text-[9.5px] tracking-[0.1em] text-[#f0d060] hover:bg-[rgba(212,175,55,0.14)]"
            >
              <Search className="h-3 w-3" />
              <span>{copy.risk.searchCamiguin}</span>
            </button>
          </div>
        )}

        {isOffshore && (
          <div className="space-y-2 rounded-lg border border-[rgba(0,229,255,0.34)] bg-[rgba(0,229,255,0.08)] p-3.5">
            <div className="flex items-center gap-2 text-[12px] font-semibold text-[#00e5ff]">
              <Waves className="h-4 w-4 shrink-0" />
              <span>{copy.risk.offshoreHeading}</span>
            </div>
            <p className="text-[11.5px] leading-relaxed text-[#e8e6e0]/88">
              {copy.risk.offshoreBody}
            </p>
          </div>
        )}

        {/* On-island headline & 4 hazard cards */}
        {isOnIsland && (
          <>
            <div
              className={`rounded-lg border p-3 text-[12px] font-medium leading-snug ${overallBannerClass(pointReport.categories)}`}
            >
              {pointReport.overallHeadline}
            </div>

            <RiskSummaryMatrix categories={pointReport.categories} copy={copy} />

            <div className="space-y-2">
              <div className="font-mono-hud text-[9.5px] tracking-[0.16em] text-[#d4af37]">
                {copy.risk.mappedHazardLayers}
              </div>
              {pointReport.categories.map((assessment) => (
                <HazardCard
                  key={assessment.category}
                  assessment={assessment}
                  copy={copy}
                  lang={lang}
                />
              ))}
            </div>
          </>
        )}

        {/* Nearest Hospital & Refuge */}
        {(pointReport.nearestHospital || pointReport.nearestRefuge) && (
          <div className="space-y-2">
            <div className="font-mono-hud text-[9.5px] tracking-[0.16em] text-[#d4af37]">
              {copy.risk.nearestFacilitiesHeading}
            </div>
            {pointReport.nearestHospital && (
              <FacilityCard
                label={copy.risk.nearestHospitalLabel}
                facility={pointReport.nearestHospital}
                icon={Hospital}
                osmDisclaimer={copy.risk.osmDisclaimer}
                onFocus={handleFocusFacility}
              />
            )}
            {pointReport.nearestRefuge && (
              <FacilityCard
                label={copy.risk.nearestRefugeLabel}
                facility={pointReport.nearestRefuge}
                icon={MapPin}
                osmDisclaimer={copy.risk.osmDisclaimer}
                onFocus={handleFocusFacility}
              />
            )}
          </div>
        )}

        <OfficialSourceCredits
          heading={copy.risk.officialSourceCredits}
          disclaimer={pointReport.disclaimer}
        />
      </div>
    );
  }

  // Area Overview Mode
  if (areaReport) {
    return (
      <div className="space-y-3">
        <div className="rounded-lg border border-[rgba(212,175,55,0.4)] bg-[rgba(212,175,55,0.08)] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-hud rounded border border-[rgba(212,175,55,0.5)] bg-[rgba(212,175,55,0.16)] px-1.5 py-0.5 text-[8.5px] font-semibold uppercase tracking-[0.14em] text-[#f0d060]">
              {areaReport.locationType === 'municipality'
                ? copy.risk.municipalityOverviewBadge
                : copy.risk.barangayOverviewBadge}
            </span>
            <span className="font-mono-hud text-[9.5px] text-[#9b978e]">
              {areaReport.center[1].toFixed(4)}°N, {areaReport.center[0].toFixed(4)}°E
            </span>
          </div>
          <h3 className="font-mono-hud mt-2 text-[14px] font-semibold tracking-[0.06em] text-[#f5f0e0]">
            {areaReport.name.toUpperCase()}
          </h3>
          {areaReport.locationType === 'barangay' && (
            <div className="mt-0.5 text-[11.5px] text-[#e8e6e0]/82">
              {copy.risk.municipalityPrefix} {areaReport.municipality}
            </div>
          )}
        </div>

        {/* Place photo preview for selected barangay or municipality */}
        <PlacePhotoCard
          lat={areaReport.center[1]}
          lng={areaReport.center[0]}
          municipality={areaReport.municipality}
          barangay={areaReport.locationType === 'barangay' ? areaReport.name : null}
          isAreaOverview
        />

        {/* Full-boundary callout */}
        <div className="rounded-lg border border-[rgba(0,229,255,0.34)] bg-[rgba(0,229,255,0.08)] p-3 text-[11.5px] leading-relaxed text-[#e8e6e0]">
          {copy.risk.areaOverviewCallout}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="font-mono-hud col-span-2 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[rgba(245,240,224,0.2)] bg-[rgba(4,4,10,0.55)] px-3 py-2 text-[10px] font-medium tracking-[0.1em] text-[#e8e6e0] transition-colors hover:border-[#00e5ff] hover:text-[#00e5ff]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#00e676]" />
                <span className="text-[#00e676]">{copy.risk.copiedShareLink}</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5" />
                <span>{copy.risk.copyShareLink}</span>
              </>
            )}
          </button>
          <button
            type="button"
            disabled={pngState === 'saving'}
            onClick={() => void handleSavePng()}
            className="font-mono-hud inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[rgba(212,175,55,0.4)] bg-[rgba(4,4,10,0.55)] px-2.5 py-2 text-[10px] font-medium tracking-[0.1em] text-[#f0d060] transition-colors hover:border-[#f0d060] hover:bg-[rgba(212,175,55,0.14)] disabled:cursor-wait disabled:opacity-70"
          >
            {pngState === 'saved' ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#00e676]" />
                <span className="text-[#00e676]">{copy.risk.savedPng}</span>
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                <span>{pngState === 'saving' ? copy.risk.savingPng : copy.risk.savePng}</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handlePrintBrief}
            className="font-mono-hud inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[rgba(245,240,224,0.2)] bg-[rgba(4,4,10,0.55)] px-2.5 py-2 text-[10px] font-medium tracking-[0.1em] text-[#e8e6e0] transition-colors hover:border-[#00e5ff] hover:text-[#00e5ff]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{copy.risk.printBrief}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveDrawer('street')}
            className="font-mono-hud col-span-2 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[rgba(0,229,255,0.42)] bg-[rgba(0,229,255,0.1)] px-2.5 py-2 text-[10px] font-semibold tracking-[0.12em] text-[#80f2ff] transition-colors hover:border-[#00e5ff] hover:bg-[rgba(0,229,255,0.2)]"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>{copy.streetView.riskInspectorButton}</span>
          </button>
        </div>

        {exportError && (
          <div
            role="alert"
            className="rounded-lg border border-[rgba(255,61,61,0.4)] bg-[rgba(255,61,61,0.1)] px-2.5 py-2 text-[10.5px] text-[#ffb3b3]"
          >
            {exportError}
          </div>
        )}

        <div
          className={`rounded-lg border p-3 text-[12px] font-medium leading-snug ${overallBannerClass(areaReport.categories)}`}
        >
          {areaReport.overallHeadline}
        </div>

        <RiskSummaryMatrix categories={areaReport.categories} copy={copy} />

        <div className="space-y-2">
          <div className="font-mono-hud text-[9.5px] tracking-[0.16em] text-[#d4af37]">
            {copy.risk.fullBoundaryHeading}
          </div>
          {areaReport.categories.map((assessment) => (
            <HazardCard
              key={assessment.category}
              assessment={assessment}
              copy={copy}
              lang={lang}
            />
          ))}
        </div>

        <OfficialSourceCredits
          heading={copy.risk.officialSourceCredits}
          disclaimer={areaReport.disclaimer}
        />
      </div>
    );
  }

  // Empty state
  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-[rgba(212,175,55,0.2)] bg-[rgba(4,4,10,0.48)] p-4 text-center">
        <MapPin className="mx-auto h-6 w-6 text-[#d4af37]/85" strokeWidth={1.6} />
        <div className="font-mono-hud mt-2 text-[11px] font-semibold tracking-[0.16em] text-[#f5f0e0]">
          {copy.risk.emptyTitle}
        </div>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#9b978e]">
          {copy.risk.emptyBody}
        </p>
        <button
          type="button"
          onClick={() => setActiveDrawer('search')}
          className="font-mono-hud mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#d4af37] bg-[rgba(212,175,55,0.14)] px-3 py-1.5 text-[10px] font-semibold tracking-[0.12em] text-[#f0d060] transition-colors hover:bg-[rgba(212,175,55,0.24)]"
        >
          <Search className="h-3.5 w-3.5" />
          <span>{copy.risk.openSearchShortcut}</span>
        </button>
      </div>
      <OfficialSourceCredits
        heading={copy.risk.officialSourceCredits}
        disclaimer={localizedDisclaimer}
      />
    </div>
  );
}
