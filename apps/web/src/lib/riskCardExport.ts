import {
  BRAND_TAGLINE,
  getDisclaimer,
  getSeverityLabel,
  translateSlopeSteepness,
  type AreaRiskReport,
  type HazardCategory,
  type HazardCategoryAssessment,
  type HazardSeverityLevel,
  type PointRiskReport,
  type SupportedLanguage,
} from '@lantaw/core';
import { formatPhtTimestamp } from './telemetryFormat';
import { getUiCopy } from './uiCopy';

export type RiskCardMode = 'point' | 'area';

export interface RiskCardMetricItem {
  label: string;
  value: string;
  badge?: string;
  tone?: 'neutral' | 'gentle' | 'moderate' | 'steep' | 'very_steep';
}

export interface RiskCardHazardRow {
  category: HazardCategory;
  label: string;
  status: 'present' | 'clear' | 'unavailable';
  statusBadge: string;
  severityLevel: HazardSeverityLevel | null;
  headline: string;
  guidance: string;
  agencyText: string;
}

export interface RiskCardFacilityRow {
  label: string;
  name: string;
  location: string;
  distanceText: string;
  osmDisclaimer: string;
}

export interface RiskCardSummaryModel {
  brandTitle: string;
  cardHeading: string;
  mode: RiskCardMode;
  modeBadge: string;
  lang: SupportedLanguage;
  locationTitle: string;
  locationSubtitle: string | null;
  coordinates: string;
  generatedAtIso: string;
  timestampPht: string;
  overallHeadline: string;
  areaCallout: string | null;
  metrics: RiskCardMetricItem[];
  hazards: RiskCardHazardRow[];
  nearestRefuge: RiskCardFacilityRow | null;
  nearestHospital: RiskCardFacilityRow | null;
  noRefugeText: string;
  agencyCredits: string[];
  osmDisclaimer: string;
  disclaimer: string;
}

export type RiskCardInput =
  | {
      mode: 'point';
      report: PointRiskReport;
      generatedAt?: Date | string;
    }
  | {
      mode: 'area';
      report: AreaRiskReport;
      generatedAt?: Date | string;
    };

const OFFICIAL_AGENCY_CREDITS = [
  'DOST-PHIVOLCS',
  'UP NOAH',
  'MGB',
  'OpenStreetMap',
] as const;

const ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(raw: string): string {
  return String(raw).replace(/[&<>"']/g, (ch) => ESCAPE_MAP[ch] ?? ch);
}

function normalizeGeneratedAt(raw?: Date | string): string {
  if (raw instanceof Date && Number.isFinite(raw.getTime())) {
    return raw.toISOString();
  }
  if (typeof raw === 'string' && Number.isFinite(Date.parse(raw))) {
    return new Date(Date.parse(raw)).toISOString();
  }
  return new Date().toISOString();
}

function formatHazardRow(
  assessment: HazardCategoryAssessment,
  lang: SupportedLanguage,
): RiskCardHazardRow {
  const copy = getUiCopy(lang);
  const label = copy.categories[assessment.category];

  let statusBadge: string;
  if (assessment.status === 'unavailable') {
    statusBadge = copy.risk.unavailableBadge;
  } else if (assessment.status === 'clear') {
    statusBadge = copy.risk.clearBadge;
  } else if (assessment.highestSeverityLevel !== null) {
    statusBadge = getSeverityLabel(assessment.highestSeverityLevel, lang).toUpperCase();
  } else {
    statusBadge = copy.risk.mappedBadge.toUpperCase();
  }

  const agencyText =
    assessment.status === 'unavailable'
      ? copy.risk.unavailableNotice
      : assessment.agencies.length > 0
        ? `${assessment.agencies.join(' · ')}${
            assessment.referenceYears.length > 0
              ? ` (${assessment.referenceYears.join(', ')})`
              : ''
          }`
        : '';

  return {
    category: assessment.category,
    label,
    status: assessment.status,
    statusBadge,
    severityLevel: assessment.highestSeverityLevel,
    headline: assessment.headline,
    guidance: assessment.guidance,
    agencyText,
  };
}

function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(4)}°N, ${lng.toFixed(4)}°E`;
}

export function buildRiskCardSummaryModel(
  input: RiskCardInput,
  lang: SupportedLanguage = 'en',
): RiskCardSummaryModel {
  const copy = getUiCopy(lang);
  const generatedAtIso = normalizeGeneratedAt(input.generatedAt);
  const timestampPht = formatPhtTimestamp(generatedAtIso) ?? generatedAtIso;
  const disclaimer =
    input.report.disclaimer?.trim() || getDisclaimer(lang);
  const osmDisclaimer = copy.risk.osmDisclaimer;

  if (input.mode === 'point') {
    const r = input.report;
    const isOutOfBounds = r.locationStatus === 'out_of_bounds';
    const isOffshore = r.locationStatus === 'offshore';
    const slopeInfo = translateSlopeSteepness(r.slopeDeg, lang);

    const locationTitle = isOutOfBounds
      ? copy.risk.outOfBoundsTitle
      : isOffshore
        ? copy.risk.offshoreTitle
        : r.barangay && r.municipality
          ? `${r.barangay.toUpperCase()}, ${r.municipality.toUpperCase()}`
          : (r.municipality?.toUpperCase() ?? copy.risk.camiguinFallbackTitle);

    const locationSubtitle =
      !isOutOfBounds && !isOffshore && r.barangay && r.municipality
        ? `${copy.risk.municipalityPrefix} ${r.municipality}`
        : null;

    const modeBadge = isOutOfBounds
      ? copy.risk.outOfBoundsBadge
      : isOffshore
        ? copy.risk.offshoreBadge
        : copy.risk.cardModePoint;

    const metrics: RiskCardMetricItem[] = [
      {
        label: copy.risk.elevLabel,
        value:
          r.elevationM !== null
            ? `${r.elevationM}m`
            : lang === 'ceb'
              ? 'Walay datos'
              : 'N/A',
        tone: 'neutral',
      },
      {
        label: copy.risk.slopeLabel,
        value: r.slopeDeg !== null ? `${r.slopeDeg.toFixed(1)}°` : slopeInfo.label,
        badge: r.slopeDeg !== null ? slopeInfo.label : undefined,
        tone:
          slopeInfo.band === 'unknown' ? 'neutral' : slopeInfo.band,
      },
      {
        label: copy.risk.hibokLabel,
        value:
          r.distanceToHibokHibokKm !== null
            ? `${r.distanceToHibokHibokKm.toFixed(1)} km`
            : lang === 'ceb'
              ? 'Walay datos'
              : 'N/A',
        tone: 'neutral',
      },
    ];

    const nearestRefuge: RiskCardFacilityRow | null = r.nearestRefuge
      ? {
          label: copy.risk.nearestRefugeLabel,
          name: r.nearestRefuge.name,
          location: `${r.nearestRefuge.barangay}, ${r.nearestRefuge.municipality}`,
          distanceText: `${r.nearestRefuge.distanceKm.toFixed(1)} km`,
          osmDisclaimer,
        }
      : null;

    const nearestHospital: RiskCardFacilityRow | null = r.nearestHospital
      ? {
          label: copy.risk.nearestHospitalLabel,
          name: r.nearestHospital.name,
          location: `${r.nearestHospital.barangay}, ${r.nearestHospital.municipality}`,
          distanceText: `${r.nearestHospital.distanceKm.toFixed(1)} km`,
          osmDisclaimer,
        }
      : null;

    return {
      brandTitle: BRAND_TAGLINE,
      cardHeading: copy.risk.cardHeading,
      mode: 'point',
      modeBadge,
      lang,
      locationTitle,
      locationSubtitle,
      coordinates: formatCoords(r.lat, r.lng),
      generatedAtIso,
      timestampPht,
      overallHeadline: r.overallHeadline,
      areaCallout: null,
      metrics,
      hazards: r.categories.map((cat) => formatHazardRow(cat, lang)),
      nearestRefuge,
      nearestHospital,
      noRefugeText: copy.risk.cardNoRefugeMapped,
      agencyCredits: [...OFFICIAL_AGENCY_CREDITS],
      osmDisclaimer,
      disclaimer,
    };
  }

  const r = input.report;
  const locationSubtitle =
    r.locationType === 'barangay'
      ? `${copy.risk.municipalityPrefix} ${r.municipality}`
      : null;

  return {
    brandTitle: BRAND_TAGLINE,
    cardHeading: copy.risk.cardHeading,
    mode: 'area',
    modeBadge:
      r.locationType === 'municipality'
        ? copy.risk.municipalityOverviewBadge
        : copy.risk.barangayOverviewBadge,
    lang,
    locationTitle: r.name.toUpperCase(),
    locationSubtitle,
    coordinates: formatCoords(r.center[1], r.center[0]),
    generatedAtIso,
    timestampPht,
    overallHeadline: r.overallHeadline,
    areaCallout: copy.risk.areaOverviewCallout,
    metrics: [
      {
        label: copy.risk.elevLabel,
        value: copy.risk.cardAreaElevSlope,
        tone: 'neutral',
      },
      {
        label: copy.risk.slopeLabel,
        value: copy.risk.cardAreaElevSlope,
        tone: 'neutral',
      },
      {
        label: copy.risk.hibokLabel,
        value: copy.risk.cardAreaDistance,
        tone: 'neutral',
      },
    ],
    hazards: r.categories.map((cat) => formatHazardRow(cat, lang)),
    nearestRefuge: null,
    nearestHospital: null,
    noRefugeText: copy.risk.cardNoRefugeMapped,
    agencyCredits: [...OFFICIAL_AGENCY_CREDITS],
    osmDisclaimer,
    disclaimer,
  };
}

export function buildRiskCardFilename(model: RiskCardSummaryModel): string {
  const slug = model.locationTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `lantaw-risk-card-${slug || 'camiguin'}.png`;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0] ?? '';

  for (let i = 1; i < words.length; i += 1) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i] ?? '';
    }
  }
  lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill?: string,
  stroke?: string,
  lineWidth = 1.5,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function drawEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.65, cy + radius * 0.25);
  ctx.quadraticCurveTo(cx, cy - radius * 0.45, cx + radius * 0.65, cy + radius * 0.25);
  ctx.strokeStyle = '#f0d060';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.46, cy + radius * 0.3);
  ctx.lineTo(cx, cy - radius * 0.38);
  ctx.lineTo(cx + radius * 0.46, cy + radius * 0.3);
  ctx.closePath();
  ctx.fillStyle = 'rgba(212, 175, 55, 0.18)';
  ctx.fill();
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy - radius * 0.52, radius * 0.11, 0, Math.PI * 2);
  ctx.fillStyle = '#00e5ff';
  ctx.fill();
  ctx.restore();
}

function getHazardPalette(row: RiskCardHazardRow): {
  border: string;
  bg: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
} {
  if (row.status === 'unavailable') {
    return {
      border: 'rgba(255, 149, 0, 0.45)',
      bg: 'rgba(255, 149, 0, 0.08)',
      badgeBg: 'rgba(255, 149, 0, 0.18)',
      badgeBorder: 'rgba(255, 149, 0, 0.6)',
      badgeText: '#ffb347',
    };
  }
  if (row.status === 'clear') {
    return {
      border: 'rgba(0, 230, 118, 0.3)',
      bg: 'rgba(0, 230, 118, 0.06)',
      badgeBg: 'rgba(0, 230, 118, 0.14)',
      badgeBorder: 'rgba(0, 230, 118, 0.45)',
      badgeText: '#00e676',
    };
  }
  if (row.severityLevel !== null && row.severityLevel >= 4) {
    return {
      border: 'rgba(255, 61, 61, 0.55)',
      bg: 'rgba(255, 61, 61, 0.09)',
      badgeBg: 'rgba(255, 61, 61, 0.2)',
      badgeBorder: 'rgba(255, 61, 61, 0.65)',
      badgeText: '#ff6b6b',
    };
  }
  if (row.severityLevel === 3) {
    return {
      border: 'rgba(255, 107, 53, 0.5)',
      bg: 'rgba(255, 107, 53, 0.08)',
      badgeBg: 'rgba(255, 107, 53, 0.18)',
      badgeBorder: 'rgba(255, 107, 53, 0.6)',
      badgeText: '#ff8a5b',
    };
  }
  return {
    border: 'rgba(240, 208, 96, 0.42)',
    bg: 'rgba(240, 208, 96, 0.07)',
    badgeBg: 'rgba(240, 208, 96, 0.15)',
    badgeBorder: 'rgba(240, 208, 96, 0.5)',
    badgeText: '#f0d060',
  };
}

export function renderRiskCardToCanvas(
  model: RiskCardSummaryModel,
  providedCanvas?: HTMLCanvasElement,
): HTMLCanvasElement {
  if (!providedCanvas && typeof document === 'undefined') {
    throw new Error('Canvas rendering requires a browser document or canvas element.');
  }
  const canvas = providedCanvas ?? document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas2D context unavailable.');
  }

  const copy = getUiCopy(model.lang);
  const WIDTH = 1080;
  const PAD = 56;
  const INNER_W = WIDTH - PAD * 2;
  const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  const SANS = '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif';

  // Ensure initial font measurement context matches final width.
  canvas.width = WIDTH;
  canvas.height = 1600;

  // Measure dynamic layout blocks first so nothing ever clips.
  ctx.font = `600 22px ${SANS}`;
  const overallLines = wrapText(ctx, model.overallHeadline, INNER_W - 44);

  ctx.font = `400 18px ${SANS}`;
  const areaCalloutLines = model.areaCallout
    ? wrapText(ctx, model.areaCallout, INNER_W - 44)
    : [];

  const measuredHazards = model.hazards.map((row) => {
    ctx.font = `600 19px ${SANS}`;
    const headlineLines = wrapText(ctx, row.headline, INNER_W - 44);
    ctx.font = `400 17px ${SANS}`;
    const guidanceLines = wrapText(ctx, row.guidance, INNER_W - 44);
    ctx.font = `500 14px ${MONO}`;
    const agencyLines = row.agencyText
      ? wrapText(ctx, row.agencyText, INNER_W - 44)
      : [];
    const height =
      52 +
      headlineLines.length * 25 +
      guidanceLines.length * 23 +
      (agencyLines.length > 0 ? 10 + agencyLines.length * 19 : 0) +
      18;
    return { row, headlineLines, guidanceLines, agencyLines, height };
  });

  ctx.font = `500 15px ${MONO}`;
  const osmLines = wrapText(ctx, model.osmDisclaimer, INNER_W - 40);
  ctx.font = `400 16px ${SANS}`;
  const disclaimerLines = wrapText(ctx, model.disclaimer, INNER_W - 40);
  ctx.font = `500 15px ${MONO}`;
  const creditLines = wrapText(
    ctx,
    model.agencyCredits.join('  ·  '),
    INNER_W - 40,
  );

  // Compute total height
  let totalH = PAD;
  totalH += 88; // Header band
  totalH += 20;
  totalH += model.locationSubtitle ? 132 : 104; // Location card
  totalH += 18;
  totalH += 94; // 3-col metrics grid
  totalH += 18;
  totalH += overallLines.length * 28 + 34; // Overall banner
  if (areaCalloutLines.length > 0) {
    totalH += 14 + areaCalloutLines.length * 24 + 28;
  }
  totalH += 28 + 30; // Hazards section heading
  for (const h of measuredHazards) {
    totalH += h.height + 12;
  }
  totalH += 16 + 30; // Facilities section heading
  if (model.nearestRefuge) totalH += 108;
  if (model.nearestHospital) totalH += 108;
  if (!model.nearestRefuge && !model.nearestHospital) totalH += 76;
  totalH += 18;
  totalH +=
    42 +
    creditLines.length * 21 +
    12 +
    osmLines.length * 21 +
    14 +
    disclaimerLines.length * 22 +
    26;
  totalH += PAD;

  canvas.width = WIDTH;
  canvas.height = Math.ceil(totalH);

  // Obsidian background with subtle vignette
  ctx.fillStyle = '#04040a';
  ctx.fillRect(0, 0, WIDTH, canvas.height);

  const grad = ctx.createRadialGradient(
    WIDTH * 0.5,
    180,
    80,
    WIDTH * 0.5,
    canvas.height * 0.4,
    WIDTH * 0.9,
  );
  grad.addColorStop(0, 'rgba(212, 175, 55, 0.08)');
  grad.addColorStop(0.5, 'rgba(8, 10, 20, 0.25)');
  grad.addColorStop(1, 'rgba(4, 4, 10, 0.9)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WIDTH, canvas.height);

  // Outer Imperial Gold border
  drawRoundedRect(
    ctx,
    24,
    24,
    WIDTH - 48,
    canvas.height - 48,
    18,
    undefined,
    'rgba(212, 175, 55, 0.38)',
    2,
  );

  let y = PAD;

  // Header brand + emblem
  drawEmblem(ctx, PAD + 30, y + 34, 28);
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#f0d060';
  ctx.font = `700 22px ${MONO}`;
  ctx.fillText(model.cardHeading, PAD + 74, y + 6);
  ctx.fillStyle = '#d4af37';
  ctx.font = `500 13px ${MONO}`;
  ctx.fillText(model.brandTitle, PAD + 74, y + 35);
  ctx.fillStyle = '#9b978e';
  ctx.font = `400 13px ${MONO}`;
  ctx.fillText(`${copy.risk.cardGeneratedPrefix}: ${model.timestampPht}`, PAD + 74, y + 55);

  // Mode badge top-right
  ctx.font = `700 13px ${MONO}`;
  const modeW = ctx.measureText(model.modeBadge).width + 24;
  drawRoundedRect(
    ctx,
    WIDTH - PAD - modeW,
    y + 10,
    modeW,
    30,
    6,
    'rgba(0, 229, 255, 0.12)',
    'rgba(0, 229, 255, 0.48)',
    1.5,
  );
  ctx.fillStyle = '#00e5ff';
  ctx.fillText(model.modeBadge, WIDTH - PAD - modeW + 12, y + 18);

  y += 88;
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(WIDTH - PAD, y);
  ctx.stroke();
  y += 20;

  // Location block
  const locH = model.locationSubtitle ? 132 : 104;
  drawRoundedRect(
    ctx,
    PAD,
    y,
    INNER_W,
    locH,
    12,
    'rgba(10, 13, 25, 0.92)',
    'rgba(212, 175, 55, 0.34)',
    1.5,
  );
  ctx.fillStyle = '#00e5ff';
  ctx.font = `600 14px ${MONO}`;
  ctx.fillText(model.coordinates, PAD + 22, y + 18);
  ctx.fillStyle = '#f5f0e0';
  ctx.font = `700 28px ${MONO}`;
  ctx.fillText(model.locationTitle, PAD + 22, y + 48, INNER_W - 44);
  if (model.locationSubtitle) {
    ctx.fillStyle = '#e8e6e0';
    ctx.font = `400 18px ${SANS}`;
    ctx.fillText(model.locationSubtitle, PAD + 22, y + 88, INNER_W - 44);
  }
  y += locH + 18;

  // Metrics 3-column grid
  const gap = 14;
  const cardW = (INNER_W - gap * 2) / 3;
  model.metrics.slice(0, 3).forEach((m, idx) => {
    const mx = PAD + idx * (cardW + gap);
    drawRoundedRect(
      ctx,
      mx,
      y,
      cardW,
      94,
      10,
      'rgba(8, 10, 20, 0.92)',
      'rgba(245, 240, 224, 0.14)',
      1.2,
    );
    ctx.fillStyle = '#9b978e';
    ctx.font = `600 12px ${MONO}`;
    ctx.fillText(m.label, mx + 18, y + 16);
    ctx.fillStyle = idx === 2 ? '#f0d060' : '#f5f0e0';
    const maxMetricTextW = cardW - 36;
    ctx.font = `700 21px ${MONO}`;
    if (ctx.measureText(m.value).width <= maxMetricTextW) {
      ctx.fillText(m.value, mx + 18, y + 38);
    } else {
      ctx.font = `600 14px ${SANS}`;
      const lines = wrapText(ctx, m.value, maxMetricTextW).slice(
        0,
        m.badge ? 1 : 2,
      );
      const startY = lines.length === 1 ? y + 43 : y + 38;
      lines.forEach((line, lineIdx) => {
        ctx.fillText(line, mx + 18, startY + lineIdx * 18, maxMetricTextW);
      });
    }
    if (m.badge) {
      const badgeColor =
        m.tone === 'very_steep'
          ? '#ff6b6b'
          : m.tone === 'steep'
            ? '#ffb347'
            : m.tone === 'moderate'
              ? '#f0d060'
              : '#00e676';
      ctx.fillStyle = badgeColor;
      ctx.font = `600 12px ${MONO}`;
      ctx.fillText(m.badge.toUpperCase(), mx + 18, y + 68, cardW - 36);
    }
  });
  y += 94 + 18;

  // Overall banner
  const hasUnavailable = model.hazards.some((h) => h.status === 'unavailable');
  const maxSev = model.hazards.reduce<number>(
    (max, h) =>
      h.status === 'present' && h.severityLevel !== null
        ? Math.max(max, h.severityLevel)
        : max,
    0,
  );
  const bannerStroke =
    maxSev >= 3
      ? 'rgba(255, 61, 61, 0.55)'
      : maxSev > 0 || hasUnavailable
        ? 'rgba(255, 149, 0, 0.52)'
        : 'rgba(0, 230, 118, 0.42)';
  const bannerBg =
    maxSev >= 3
      ? 'rgba(255, 61, 61, 0.12)'
      : maxSev > 0 || hasUnavailable
        ? 'rgba(255, 149, 0, 0.1)'
        : 'rgba(0, 230, 118, 0.08)';
  const bannerH = overallLines.length * 28 + 34;
  drawRoundedRect(ctx, PAD, y, INNER_W, bannerH, 10, bannerBg, bannerStroke, 1.5);
  ctx.fillStyle = '#f5f0e0';
  ctx.font = `600 22px ${SANS}`;
  overallLines.forEach((line, idx) => {
    ctx.fillText(line, PAD + 22, y + 17 + idx * 28);
  });
  y += bannerH;

  if (areaCalloutLines.length > 0) {
    y += 14;
    const calloutH = areaCalloutLines.length * 24 + 28;
    drawRoundedRect(
      ctx,
      PAD,
      y,
      INNER_W,
      calloutH,
      10,
      'rgba(0, 229, 255, 0.08)',
      'rgba(0, 229, 255, 0.36)',
      1.2,
    );
    ctx.fillStyle = '#e8e6e0';
    ctx.font = `400 18px ${SANS}`;
    areaCalloutLines.forEach((line, idx) => {
      ctx.fillText(line, PAD + 22, y + 14 + idx * 24);
    });
    y += calloutH;
  }

  // Hazards section
  y += 28;
  ctx.fillStyle = '#d4af37';
  ctx.font = `700 14px ${MONO}`;
  ctx.fillText(copy.risk.cardHazardsHeading, PAD, y);
  y += 30;

  for (const item of measuredHazards) {
    const pal = getHazardPalette(item.row);
    drawRoundedRect(ctx, PAD, y, INNER_W, item.height, 10, pal.bg, pal.border, 1.4);

    ctx.fillStyle = '#f5f0e0';
    ctx.font = `700 18px ${SANS}`;
    ctx.fillText(item.row.label, PAD + 22, y + 16);

    ctx.font = `700 13px ${MONO}`;
    const bw = ctx.measureText(item.row.statusBadge).width + 20;
    drawRoundedRect(
      ctx,
      WIDTH - PAD - 22 - bw,
      y + 12,
      bw,
      26,
      5,
      pal.badgeBg,
      pal.badgeBorder,
      1.2,
    );
    ctx.fillStyle = pal.badgeText;
    ctx.fillText(item.row.statusBadge, WIDTH - PAD - 22 - bw + 10, y + 18);

    let hy = y + 50;
    ctx.fillStyle =
      item.row.status === 'unavailable'
        ? '#ffb347'
        : item.row.status === 'clear'
          ? '#00e676'
          : '#f5f0e0';
    ctx.font = `600 19px ${SANS}`;
    for (const line of item.headlineLines) {
      ctx.fillText(line, PAD + 22, hy);
      hy += 25;
    }

    ctx.fillStyle = 'rgba(232, 230, 224, 0.88)';
    ctx.font = `400 17px ${SANS}`;
    for (const line of item.guidanceLines) {
      ctx.fillText(line, PAD + 22, hy);
      hy += 23;
    }

    if (item.agencyLines.length > 0) {
      hy += 8;
      ctx.fillStyle = item.row.status === 'unavailable' ? '#ffb347' : '#d4af37';
      ctx.font = `500 14px ${MONO}`;
      for (const line of item.agencyLines) {
        ctx.fillText(line, PAD + 22, hy);
        hy += 19;
      }
    }

    y += item.height + 12;
  }

  // Nearest Facilities section
  y += 16;
  ctx.fillStyle = '#d4af37';
  ctx.font = `700 14px ${MONO}`;
  ctx.fillText(copy.risk.cardFacilitiesHeading, PAD, y);
  y += 30;

  const facilities = [model.nearestRefuge, model.nearestHospital].filter(
    (f): f is RiskCardFacilityRow => f !== null,
  );
  if (facilities.length > 0) {
    for (const f of facilities) {
      drawRoundedRect(
        ctx,
        PAD,
        y,
        INNER_W,
        96,
        10,
        'rgba(8, 10, 20, 0.9)',
        'rgba(0, 229, 255, 0.3)',
        1.2,
      );
      ctx.fillStyle = '#9b978e';
      ctx.font = `600 12px ${MONO}`;
      ctx.fillText(f.label, PAD + 20, y + 14);
      ctx.fillStyle = '#f5f0e0';
      ctx.font = `700 20px ${SANS}`;
      ctx.fillText(f.name, PAD + 20, y + 34, INNER_W - 150);
      ctx.fillStyle = '#9b978e';
      ctx.font = `400 15px ${SANS}`;
      ctx.fillText(f.location, PAD + 20, y + 64, INNER_W - 40);

      ctx.font = `700 15px ${MONO}`;
      const dw = ctx.measureText(f.distanceText).width + 20;
      drawRoundedRect(
        ctx,
        WIDTH - PAD - 20 - dw,
        y + 18,
        dw,
        28,
        6,
        'rgba(0, 229, 255, 0.12)',
        'rgba(0, 229, 255, 0.4)',
        1.2,
      );
      ctx.fillStyle = '#00e5ff';
      ctx.fillText(f.distanceText, WIDTH - PAD - 20 - dw + 10, y + 24);
      y += 108;
    }
  } else {
    drawRoundedRect(
      ctx,
      PAD,
      y,
      INNER_W,
      64,
      10,
      'rgba(8, 10, 20, 0.85)',
      'rgba(245, 240, 224, 0.15)',
      1.2,
    );
    ctx.fillStyle = '#e8e6e0';
    ctx.font = `400 17px ${SANS}`;
    ctx.fillText(model.noRefugeText, PAD + 20, y + 22, INNER_W - 40);
    y += 76;
  }

  // Credits + OSM + Persistent PDRRMO/MDRRMO Disclaimer Footer
  y += 18;
  const footerH =
    42 +
    creditLines.length * 21 +
    12 +
    osmLines.length * 21 +
    14 +
    disclaimerLines.length * 22 +
    26;
  drawRoundedRect(
    ctx,
    PAD,
    y,
    INNER_W,
    footerH,
    12,
    'rgba(8, 10, 20, 0.96)',
    'rgba(212, 175, 55, 0.36)',
    1.5,
  );
  let fy = y + 18;
  ctx.fillStyle = '#d4af37';
  ctx.font = `700 13px ${MONO}`;
  ctx.fillText(copy.risk.cardCreditsHeading, PAD + 20, fy);
  fy += 24;

  ctx.fillStyle = '#f5f0e0';
  ctx.font = `500 15px ${MONO}`;
  for (const line of creditLines) {
    ctx.fillText(line, PAD + 20, fy);
    fy += 21;
  }

  fy += 12;
  ctx.fillStyle = '#ffb347';
  ctx.font = `500 15px ${MONO}`;
  for (const line of osmLines) {
    ctx.fillText(line, PAD + 20, fy);
    fy += 21;
  }

  fy += 14;
  ctx.fillStyle = '#e8e6e0';
  ctx.font = `400 16px ${SANS}`;
  for (const line of disclaimerLines) {
    ctx.fillText(line, PAD + 20, fy);
    fy += 22;
  }

  return canvas;
}

export async function exportRiskCardPng(
  model: RiskCardSummaryModel,
  filename?: string,
): Promise<string> {
  const canvas = renderRiskCardToCanvas(model);
  const resolvedFilename = filename ?? buildRiskCardFilename(model);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((result) => resolve(result), 'image/png');
  });

  const anchor = document.createElement('a');
  anchor.download = resolvedFilename;

  if (blob) {
    const objectUrl = URL.createObjectURL(blob);
    anchor.href = objectUrl;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
    return resolvedFilename;
  }

  anchor.href = canvas.toDataURL('image/png');
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  return resolvedFilename;
}

export function buildPrintableRiskHtml(model: RiskCardSummaryModel): string {
  const copy = getUiCopy(model.lang);
  const htmlLang = model.lang === 'ceb' ? 'ceb' : 'en';

  const metricsHtml = model.metrics
    .map(
      (m) => `
      <div class="metric">
        <div class="metric-label">${escapeHtml(m.label)}</div>
        <div class="metric-value">${escapeHtml(m.value)}</div>
        ${m.badge ? `<div class="metric-badge tone-${escapeHtml(m.tone ?? 'neutral')}">${escapeHtml(m.badge)}</div>` : ''}
      </div>`,
    )
    .join('');

  const hazardsHtml = model.hazards
    .map(
      (h) => `
      <div class="hazard hazard-${escapeHtml(h.status)} sev-${escapeHtml(String(h.severityLevel ?? 'none'))}">
        <div class="hazard-head">
          <span class="hazard-label">${escapeHtml(h.label)}</span>
          <span class="badge badge-${escapeHtml(h.status)}">${escapeHtml(h.statusBadge)}</span>
        </div>
        <div class="hazard-headline">${escapeHtml(h.headline)}</div>
        <p class="hazard-guidance">${escapeHtml(h.guidance)}</p>
        ${h.agencyText ? `<div class="hazard-agency">${escapeHtml(h.agencyText)}</div>` : ''}
      </div>`,
    )
    .join('');

  const facilityRows = [model.nearestRefuge, model.nearestHospital].filter(
    (f): f is RiskCardFacilityRow => f !== null,
  );
  const facilitiesHtml =
    facilityRows.length > 0
      ? facilityRows
          .map(
            (f) => `
        <div class="facility">
          <div class="facility-top">
            <div>
              <div class="facility-label">${escapeHtml(f.label)}</div>
              <div class="facility-name">${escapeHtml(f.name)}</div>
              <div class="facility-loc">${escapeHtml(f.location)}</div>
            </div>
            <div class="facility-dist">${escapeHtml(f.distanceText)}</div>
          </div>
          <div class="osm-note">${escapeHtml(f.osmDisclaimer)}</div>
        </div>`,
          )
          .join('')
      : `<div class="facility facility-empty">${escapeHtml(model.noRefugeText)}</div>`;

  return `<!doctype html>
<html lang="${escapeHtml(htmlLang)}">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(model.brandTitle)} — ${escapeHtml(model.locationTitle)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      background: #04040a;
      color: #f5f0e0;
      font-family: Inter, system-ui, -apple-system, "Segoe UI", sans-serif;
      line-height: 1.45;
    }
    .sheet {
      max-width: 780px;
      margin: 0 auto;
      padding: 28px;
      border: 1.5px solid rgba(212, 175, 55, 0.55);
      border-radius: 12px;
      background: #080a14;
    }
    .mono { font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace; }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      border-bottom: 1px solid rgba(212, 175, 55, 0.35);
      padding-bottom: 14px;
    }
    .heading { font-size: 19px; font-weight: 700; color: #f0d060; letter-spacing: 0.14em; }
    .brand { font-size: 11px; color: #d4af37; letter-spacing: 0.16em; margin-top: 3px; }
    .timestamp { font-size: 11px; color: #9b978e; margin-top: 4px; }
    .mode-pill {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.14em;
      color: #00e5ff;
      border: 1px solid rgba(0, 229, 255, 0.48);
      background: rgba(0, 229, 255, 0.1);
      padding: 4px 10px;
      border-radius: 6px;
      white-space: nowrap;
    }
    .location {
      margin-top: 16px;
      padding: 14px 16px;
      border: 1px solid rgba(212, 175, 55, 0.36);
      border-radius: 8px;
      background: #04040a;
    }
    .coords { font-size: 11px; color: #00e5ff; }
    .loc-title { font-size: 20px; font-weight: 700; margin-top: 4px; color: #f5f0e0; }
    .loc-sub { font-size: 13px; color: #e8e6e0; margin-top: 2px; }
    .metrics {
      margin-top: 12px;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }
    .metric {
      padding: 10px 12px;
      border: 1px solid rgba(245, 240, 224, 0.14);
      border-radius: 8px;
      background: #04040a;
    }
    .metric-label { font-size: 10px; color: #9b978e; letter-spacing: 0.12em; }
    .metric-value { font-size: 15px; font-weight: 700; margin-top: 4px; color: #f5f0e0; }
    .metric-badge { font-size: 10px; font-weight: 600; margin-top: 3px; color: #00e676; }
    .tone-moderate { color: #f0d060; }
    .tone-steep { color: #ffb347; }
    .tone-very_steep { color: #ff6b6b; }
    .overall {
      margin-top: 12px;
      padding: 12px 14px;
      border-radius: 8px;
      border: 1px solid rgba(255, 149, 0, 0.5);
      background: rgba(255, 149, 0, 0.1);
      font-size: 14px;
      font-weight: 600;
    }
    .callout {
      margin-top: 10px;
      padding: 10px 14px;
      border-radius: 8px;
      border: 1px solid rgba(0, 229, 255, 0.4);
      background: rgba(0, 229, 255, 0.08);
      font-size: 12.5px;
    }
    .section-title {
      margin: 18px 0 8px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.16em;
      color: #d4af37;
    }
    .hazard {
      padding: 12px 14px;
      border-radius: 8px;
      border: 1px solid rgba(245, 240, 224, 0.16);
      background: #04040a;
      margin-bottom: 8px;
      break-inside: avoid;
    }
    .hazard-unavailable { border-color: rgba(255, 149, 0, 0.5); background: rgba(255, 149, 0, 0.07); }
    .hazard-clear { border-color: rgba(0, 230, 118, 0.35); background: rgba(0, 230, 118, 0.05); }
    .hazard-present.sev-4, .hazard-present.sev-3 { border-color: rgba(255, 61, 61, 0.5); }
    .hazard-head { display: flex; justify-content: space-between; gap: 10px; align-items: center; }
    .hazard-label { font-weight: 700; font-size: 13.5px; }
    .badge {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.1em;
      padding: 2px 7px;
      border-radius: 4px;
      border: 1px solid rgba(240, 208, 96, 0.5);
      color: #f0d060;
    }
    .badge-unavailable { border-color: rgba(255, 149, 0, 0.65); color: #ffb347; background: rgba(255, 149, 0, 0.14); }
    .badge-clear { border-color: rgba(0, 230, 118, 0.5); color: #00e676; background: rgba(0, 230, 118, 0.12); }
    .hazard-headline { font-size: 13px; font-weight: 600; margin-top: 6px; }
    .hazard-guidance { font-size: 12px; margin: 4px 0 0; color: #e8e6e0; }
    .hazard-agency { font-size: 10.5px; color: #d4af37; margin-top: 6px; }
    .facility {
      padding: 10px 14px;
      border-radius: 8px;
      border: 1px solid rgba(0, 229, 255, 0.34);
      background: #04040a;
      margin-bottom: 8px;
      break-inside: avoid;
    }
    .facility-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .facility-label { font-size: 10px; color: #9b978e; letter-spacing: 0.12em; }
    .facility-name { font-size: 14px; font-weight: 700; margin-top: 2px; }
    .facility-loc { font-size: 12px; color: #9b978e; }
    .facility-dist { font-size: 12px; font-weight: 700; color: #00e5ff; white-space: nowrap; }
    .facility-empty { font-size: 12.5px; color: #e8e6e0; }
    .osm-note {
      margin-top: 6px;
      font-size: 10.5px;
      color: #ffb347;
      border: 1px solid rgba(255, 149, 0, 0.35);
      background: rgba(255, 149, 0, 0.08);
      border-radius: 4px;
      padding: 4px 8px;
    }
    .footer {
      margin-top: 16px;
      padding: 14px 16px;
      border: 1px solid rgba(212, 175, 55, 0.4);
      border-radius: 8px;
      background: #04040a;
      break-inside: avoid;
    }
    .credits { font-size: 11.5px; color: #f5f0e0; margin: 4px 0 8px; }
    .disclaimer { font-size: 11.5px; color: #e8e6e0; margin: 8px 0 0; }
    @media print {
      body { background: #ffffff; color: #111111; padding: 0; }
      .sheet { background: #ffffff; border: 1.5px solid #222222; color: #111111; max-width: none; }
      .location, .metric, .hazard, .facility, .footer { background: #ffffff; color: #111111; border-color: #999999; }
      .heading, .brand, .section-title, .hazard-agency { color: #6e5500; }
      .loc-title, .metric-value, .facility-name, .credits, .disclaimer, .hazard-guidance, .loc-sub { color: #111111; }
      .coords, .facility-dist, .mode-pill { color: #005b66; border-color: #005b66; background: #eef9fb; }
      .badge { color: #92400e; background: #fef3c7; border-color: #d97706; }
      .osm-note, .badge-unavailable { color: #7a4100; border-color: #7a4100; background: #fff6ea; }
      .badge-clear { color: #005f31; border-color: #005f31; background: #eefbf4; }
    }
  </style>
</head>
<body>
  <article class="sheet">
    <header class="header">
      <div>
        <div class="heading mono">${escapeHtml(model.cardHeading)}</div>
        <div class="brand mono">${escapeHtml(model.brandTitle)}</div>
        <div class="timestamp mono">${escapeHtml(copy.risk.cardGeneratedPrefix)}: ${escapeHtml(model.timestampPht)}</div>
      </div>
      <div class="mode-pill mono">${escapeHtml(model.modeBadge)}</div>
    </header>

    <section class="location">
      <div class="coords mono">${escapeHtml(model.coordinates)}</div>
      <div class="loc-title mono">${escapeHtml(model.locationTitle)}</div>
      ${model.locationSubtitle ? `<div class="loc-sub">${escapeHtml(model.locationSubtitle)}</div>` : ''}
    </section>

    <section class="metrics mono">${metricsHtml}</section>

    <section class="overall">${escapeHtml(model.overallHeadline)}</section>
    ${model.areaCallout ? `<section class="callout">${escapeHtml(model.areaCallout)}</section>` : ''}

    <h2 class="section-title mono">${escapeHtml(copy.risk.cardHazardsHeading)}</h2>
    <section>${hazardsHtml}</section>

    <h2 class="section-title mono">${escapeHtml(copy.risk.cardFacilitiesHeading)}</h2>
    <section>${facilitiesHtml}</section>

    <footer class="footer">
      <div class="section-title mono" style="margin-top:0;">${escapeHtml(copy.risk.cardCreditsHeading)}</div>
      <div class="credits mono">${escapeHtml(model.agencyCredits.join(' · '))}</div>
      <div class="osm-note mono">${escapeHtml(model.osmDisclaimer)}</div>
      <p class="disclaimer">${escapeHtml(model.disclaimer)}</p>
    </footer>
  </article>
</body>
</html>`;
}

export function printRiskCard(model: RiskCardSummaryModel): void {
  if (typeof document === 'undefined') {
    throw new Error('Printing requires a browser document.');
  }

  const html = buildPrintableRiskHtml(model);
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';

  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        iframe.remove();
      }, 60_000);
    }
  };

  iframe.srcdoc = html;
  document.body.appendChild(iframe);
}
