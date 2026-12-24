import type { SupportedLanguage } from '@lantaw/core';
import {
  formatVolcanoBadge,
  type TwinTelemetryState,
} from './telemetryFormat';
import type { DrawerId } from './urlState';

export type InformationalTickerTone =
  | 'gold'
  | 'cyan'
  | 'nominal'
  | 'advisory'
  | 'alert';

export interface InformationalTickerItem {
  id: string;
  badge: string;
  text: string;
  tone: InformationalTickerTone;
  targetDrawer: DrawerId;
  quake?: { id: string; lat: number; lng: number };
}

interface StaticInfoTip {
  id: string;
  badge: string;
  text: string;
  tone: InformationalTickerTone;
  targetDrawer: DrawerId;
}

const INFO_TIPS_EN: readonly StaticInfoTip[] = [
  {
    id: 'info-guide',
    badge: 'HOW TO USE',
    text: 'Click any barangay, street, or home on the map to inspect flood, landslide, surge & volcanic risk',
    tone: 'gold',
    targetDrawer: 'search',
  },
  {
    id: 'info-evac',
    badge: 'EVACUATION',
    text: 'Open ROUTE to compare the top 3 nearest shelters, test roadblocks, or launch Google Maps navigation',
    tone: 'cyan',
    targetDrawer: 'route',
  },
  {
    id: 'info-pdz',
    badge: 'VOLCANO PDZ',
    text: 'Mt. Hibok-Hibok 4 km Permanent Danger Zone (PDZ) is a no-habitation buffer — monitor DOST-PHIVOLCS',
    tone: 'advisory',
    targetDrawer: 'alerts',
  },
  {
    id: 'info-flood',
    badge: 'FLASH FLOOD',
    text: 'Sustained upland rain in Mahinog & Hubangon valleys can trigger flash floods — check the 48h Rain Monitor',
    tone: 'cyan',
    targetDrawer: 'rain',
  },
  {
    id: 'info-tsunami',
    badge: 'COASTAL SAFETY',
    text: 'If strong ground shaking occurs near the coast, evacuate immediately to high ground without waiting for a siren',
    tone: 'advisory',
    targetDrawer: 'surge',
  },
  {
    id: 'info-gobag',
    badge: 'PREPAREDNESS',
    text: 'Keep a 72-hour Go-Bag (water, flashlight, radio, meds, IDs) & verify barangay shelters with Camiguin PDRRMO',
    tone: 'gold',
    targetDrawer: 'info',
  },
  {
    id: 'info-history',
    badge: 'ISLAND MEMORY',
    text: 'Explore the 1871 Old Vulcan, 1951 Hibok-Hibok eruption & 2001 Hubangon flood zones in Island History',
    tone: 'gold',
    targetDrawer: 'history',
  },
  {
    id: 'info-measure',
    badge: '3D TERRAIN',
    text: 'Use the Ruler tool to measure ground distance, slope steepness & elevation cross-sections across Camiguin',
    tone: 'cyan',
    targetDrawer: 'measure',
  },
];

const INFO_TIPS_CEB: readonly StaticInfoTip[] = [
  {
    id: 'info-guide',
    badge: 'GIYA',
    text: 'I-click ang bisan unsang barangay, dalan, o balay sa mapa aron masusi ang peligro sa baha, landslide, surge ug bulkan',
    tone: 'gold',
    targetDrawer: 'search',
  },
  {
    id: 'info-evac',
    badge: 'PAGBAKWIT',
    text: 'Ablihi ang ROUTE aron itandi ang 3 ka labing duol nga evacuation shelter ug ablihan ang Google Maps',
    tone: 'cyan',
    targetDrawer: 'route',
  },
  {
    id: 'info-pdz',
    badge: 'BULKAN PDZ',
    text: 'Ang 4 km Permanent Danger Zone sa Mt. Hibok-Hibok dili puy-anan — susiha kanunay ang DOST-PHIVOLCS',
    tone: 'advisory',
    targetDrawer: 'alerts',
  },
  {
    id: 'info-flood',
    badge: 'BAHA',
    text: 'Ang kusog nga ulan sa bukid sa Mahinog ug Hubangon makapahinabo og flash flood — tan-awa ang 48h Rain Monitor',
    tone: 'cyan',
    targetDrawer: 'rain',
  },
  {
    id: 'info-tsunami',
    badge: 'BAYBAYON',
    text: 'Kung kusog ang linog duol sa baybayon, bakwit dayon ngadto sa taas nga lugar bisan walay paabot nga sirena',
    tone: 'advisory',
    targetDrawer: 'surge',
  },
  {
    id: 'info-gobag',
    badge: 'PAGPANGANDAM',
    text: 'Pag-andam og 72-oras nga Go-Bag (tubig, flashlight, radyo, tambal, ID) ug susiha ang shelter sa Camiguin PDRRMO',
    tone: 'gold',
    targetDrawer: 'info',
  },
  {
    id: 'info-history',
    badge: 'KASAYSAYAN',
    text: 'Tan-awa ang mga sona sa 1871 Old Vulcan, 1951 Hibok-Hibok ug 2001 Hubangon flash flood sa Island History',
    tone: 'gold',
    targetDrawer: 'history',
  },
  {
    id: 'info-measure',
    badge: '3D SUKOD',
    text: 'Gamita ang Ruler tool aron masukod ang gilay-on, bakilid ug gihabogon sa yuta sa Camiguin',
    tone: 'cyan',
    targetDrawer: 'measure',
  },
];

/**
 * Builds a Camiguin-focused public information ticker combining concise live island
 * advisories (volcano, typhoon/PAR, weather, sea, significant nearby quakes) with
 * clickable preparedness & hazard-awareness briefings in English or Cebuano.
 */
export function buildInformationalTickerItems(
  telemetry: TwinTelemetryState,
  lang: SupportedLanguage,
): InformationalTickerItem[] {
  const isCeb = lang === 'ceb';
  const liveBriefs: InformationalTickerItem[] = [];

  // 1. Mt. Hibok-Hibok Volcano Watch
  const volcanoBadge = formatVolcanoBadge(telemetry.volcano);
  if (volcanoBadge.tone !== 'unavailable') {
    liveBriefs.push({
      id: 'live-volcano',
      badge: 'HIBOK-HIBOK',
      text: isCeb
        ? `${volcanoBadge.text} · Tino-a ang opisyal nga bulletin sa DOST-PHIVOLCS`
        : `${volcanoBadge.text} · Verify official bulletins with DOST-PHIVOLCS`,
      tone:
        volcanoBadge.tone === 'nominal'
          ? 'nominal'
          : volcanoBadge.tone === 'advisory'
            ? 'advisory'
            : 'alert',
      targetDrawer: 'alerts',
    });
  }

  // 2. Typhoon / Philippine Area of Responsibility (PAR) Watch
  if (telemetry.cyclones && telemetry.cyclones.status !== 'unavailable') {
    if (telemetry.cyclones.data.length > 0) {
      const nearest = telemetry.cyclones.data[0];
      liveBriefs.push({
        id: `live-cyclone-${nearest.id}`,
        badge: nearest.inPar ? 'INSIDE PAR' : 'TYPHOON WATCH',
        text: isCeb
          ? `${nearest.name} (${nearest.category}) · ${nearest.distanceKm} km ${nearest.bearingCompass} gikan sa Camiguin — susiha ang DOST-PAGASA`
          : `${nearest.name} (${nearest.category}) · ${nearest.distanceKm} km ${nearest.bearingCompass} of Camiguin — verify DOST-PAGASA`,
        tone: nearest.proximity === 'direct_watch' ? 'alert' : 'advisory',
        targetDrawer: 'alerts',
      });
    } else {
      liveBriefs.push({
        id: 'live-par-clear',
        badge: 'PAR WATCH',
        text: isCeb
          ? 'Walay aktibong bagyo sa sulod sa Philippine Area of Responsibility (GDACS · Verify DOST-PAGASA)'
          : 'No active tropical cyclone inside the Philippine Area of Responsibility (GDACS · Verify DOST-PAGASA)',
        tone: 'nominal',
        targetDrawer: 'alerts',
      });
    }
  }

  // 3. Significant Nearby Seismic Activity ONLY (avoid flooding the strip with distant minor quakes)
  if (telemetry.quakes && telemetry.quakes.status !== 'unavailable') {
    const notableQuake = telemetry.quakes.data.find(
      (q) => q.magnitude >= 4.0 || q.distanceKm <= 100,
    );
    if (notableQuake) {
      liveBriefs.push({
        id: `live-quake-${notableQuake.id}`,
        badge: 'SEISMIC',
        text: `M${notableQuake.magnitude.toFixed(1)} · ${notableQuake.place} (${Math.round(notableQuake.distanceKm)} km from Camiguin)`,
        tone: notableQuake.magnitude >= 5 ? 'alert' : 'advisory',
        targetDrawer: 'alerts',
        quake: {
          id: notableQuake.id,
          lat: notableQuake.lat,
          lng: notableQuake.lng,
        },
      });
    }
  }

  // 4. Island Weather & Ferry Corridor Snapshot
  if (
    telemetry.weather &&
    telemetry.weather.status !== 'unavailable' &&
    telemetry.weather.data.points.length > 0
  ) {
    const s = telemetry.weather.data.islandSummary;
    liveBriefs.push({
      id: 'live-weather',
      badge: isCeb ? 'PANAHON' : 'ISLAND WX',
      text: isCeb
        ? `${Math.round(s.temperatureC)}°C · Ulan ${s.rainMmH.toFixed(1)} mm/h · Hangin ${Math.round(s.windSpeedKmh)} km/h (Open-Meteo)`
        : `${Math.round(s.temperatureC)}°C · Rain ${s.rainMmH.toFixed(1)} mm/h · Wind ${Math.round(s.windSpeedKmh)} km/h (Open-Meteo)`,
      tone:
        s.rainMmH >= 15 || s.windSpeedKmh >= 50
          ? 'alert'
          : s.rainMmH >= 5
            ? 'advisory'
            : 'cyan',
      targetDrawer: 'rain',
    });
  }

  if (
    telemetry.marine &&
    telemetry.marine.status !== 'unavailable' &&
    telemetry.marine.data.ports.length > 0
  ) {
    const benoni =
      telemetry.marine.data.ports.find((p) => p.id === 'benoni') ??
      telemetry.marine.data.ports[0];
    liveBriefs.push({
      id: 'live-sea',
      badge: 'BENONI–BALINGOAN',
      text: isCeb
        ? `Balud ${benoni.waveHeightM.toFixed(1)}m (${benoni.seaState.replace('_', ' ').toUpperCase()}) · Model guidance — tino-a sa PCG Northern Mindanao`
        : `Wave ${benoni.waveHeightM.toFixed(1)}m (${benoni.seaState.replace('_', ' ').toUpperCase()}) · Model guidance — verify ferry trips with PCG`,
      tone:
        benoni.seaState === 'very_rough'
          ? 'alert'
          : benoni.seaState === 'rough'
            ? 'advisory'
            : 'nominal',
      targetDrawer: 'alerts',
    });
  }

  // Interleave live island briefs and actionable public awareness tips cleanly
  const tips = isCeb ? INFO_TIPS_CEB : INFO_TIPS_EN;
  const merged: InformationalTickerItem[] = [];
  const maxLen = Math.max(liveBriefs.length, tips.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (i < liveBriefs.length) merged.push(liveBriefs[i]);
    if (i < tips.length) merged.push(tips[i]);
  }
  return merged;
}
