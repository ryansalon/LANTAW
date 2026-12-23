import { findBarangayAtPoint } from '@lantaw/core';
import {
  Camera,
  Compass,
  ExternalLink,
  Eye,
  MapPin,
  RotateCcw,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  buildGoogleStreetViewEmbedUrl,
  buildGoogleStreetViewExternalUrl,
  CAMIGUIN_STREET_SPOTS,
  getGoogleMapsEmbedApiKey,
  STREET_LEVEL_CAMERA_PITCH,
  STREET_LEVEL_CAMERA_ZOOM,
  type CamiguinStreetSpot,
} from '../../lib/streetView';
import { getUiCopy } from '../../lib/uiCopy';
import { useTwinStore } from '../../state/useTwinStore';

const HEADING_PRESETS = [
  { label: 'N', deg: 0 },
  { label: 'NE', deg: 45 },
  { label: 'E', deg: 90 },
  { label: 'SE', deg: 135 },
  { label: 'S', deg: 180 },
  { label: 'SW', deg: 225 },
  { label: 'W', deg: 270 },
  { label: 'NW', deg: 315 },
] as const;

export function StreetViewDrawer() {
  const {
    datasets,
    selectedPin,
    setSelectedPin,
    selectedBoundaryId,
    setSelectedBoundaryId,
    setViewMode,
    setLayerGroup,
    mapControllerRef,
    lang,
  } = useTwinStore();

  const copy = getUiCopy(lang).streetView;
  const apiKey = useMemo(() => getGoogleMapsEmbedApiKey(), []);
  const [heading, setHeading] = useState<number>(CAMIGUIN_STREET_SPOTS[0].heading);
  const [inGroundView, setInGroundView] = useState<boolean>(false);

  // Resolve active viewpoint: selected pin > selected boundary centroid > default Mambajao Poblacion.
  const activeTarget = useMemo(() => {
    if (selectedPin) {
      const match = datasets
        ? findBarangayAtPoint(
            { lat: selectedPin.lat, lng: selectedPin.lng },
            datasets.boundaries,
          )
        : null;
      const name = match
        ? `${match.barangay}, ${match.municipality}`
        : `${selectedPin.lat.toFixed(4)}°N, ${selectedPin.lng.toFixed(4)}°E`;
      return {
        name,
        lat: selectedPin.lat,
        lng: selectedPin.lng,
      };
    }

    if (selectedBoundaryId && datasets) {
      const boundary = datasets.boundaries.features.find(
        (f) => f.properties.id === selectedBoundaryId,
      );
      if (boundary && boundary.properties.center.length >= 2) {
        const [lng, lat] = boundary.properties.center;
        return {
          name: `${boundary.properties.name}, ${boundary.properties.municipality}`,
          lat,
          lng,
        };
      }
    }

    const fallback = CAMIGUIN_STREET_SPOTS[0];
    return {
      name: `${fallback.name} · ${fallback.municipality}`,
      lat: fallback.lat,
      lng: fallback.lng,
    };
  }, [datasets, selectedBoundaryId, selectedPin]);

  const embedUrl = useMemo(
    () =>
      buildGoogleStreetViewEmbedUrl(activeTarget.lat, activeTarget.lng, apiKey, {
        heading,
        pitch: 0,
        fov: 85,
      }),
    [activeTarget.lat, activeTarget.lng, apiKey, heading],
  );

  const externalUrl = useMemo(
    () =>
      buildGoogleStreetViewExternalUrl(activeTarget.lat, activeTarget.lng, {
        heading,
        pitch: 0,
        fov: 85,
      }),
    [activeTarget.lat, activeTarget.lng, heading],
  );

  const flyToGroundLevel = (lat: number, lng: number, targetHeading: number) => {
    setViewMode('3d');
    setLayerGroup(['terrain_3d', 'buildings_3d', 'roads'], true);
    setInGroundView(true);
    mapControllerRef.current?.flyTo({
      lat,
      lng,
      zoom: STREET_LEVEL_CAMERA_ZOOM,
      pitch: STREET_LEVEL_CAMERA_PITCH,
      bearing: targetHeading,
      duration: 1150,
    });
  };

  const handleHeadingChange = (deg: number) => {
    setHeading(deg);
    if (inGroundView) {
      mapControllerRef.current?.flyTo({
        lat: activeTarget.lat,
        lng: activeTarget.lng,
        zoom: STREET_LEVEL_CAMERA_ZOOM,
        pitch: STREET_LEVEL_CAMERA_PITCH,
        bearing: deg,
        duration: 550,
      });
    }
  };

  const handleSelectSpot = (spot: CamiguinStreetSpot) => {
    const elevationM = mapControllerRef.current?.queryElevation(spot.lat, spot.lng) ?? null;
    const slopeDeg = mapControllerRef.current?.querySlope(spot.lat, spot.lng) ?? null;
    setSelectedBoundaryId(null);
    setSelectedPin({ lat: spot.lat, lng: spot.lng, elevationM, slopeDeg });
    setHeading(spot.heading);
    flyToGroundLevel(spot.lat, spot.lng, spot.heading);
  };

  const handleExitGroundView = () => {
    setInGroundView(false);
    mapControllerRef.current?.resetIslandView();
  };

  return (
    <div className="space-y-3">
      {/* Active viewpoint header */}
      <section className="space-y-2 rounded-lg border border-[rgba(212,175,55,0.28)] bg-[rgba(4,4,10,0.56)] p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-mono-hud text-[8.5px] font-semibold tracking-[0.14em] text-[#d4af37]">
              {copy.activeTargetPrefix}
            </div>
            <div className="mt-0.5 truncate text-[12.5px] font-semibold text-[#f5f0e0]">
              {activeTarget.name}
            </div>
            <div className="font-mono-hud mt-0.5 text-[9.5px] text-[#9b978e]">
              {activeTarget.lat.toFixed(5)}°N, {activeTarget.lng.toFixed(5)}°E
            </div>
          </div>
          <span
            className={`font-mono-hud shrink-0 rounded border px-1.5 py-0.5 text-[8px] font-semibold tracking-[0.1em] ${
              embedUrl
                ? 'border-[rgba(0,230,118,0.4)] bg-[rgba(0,230,118,0.12)] text-[#00e676]'
                : 'border-[rgba(0,229,255,0.38)] bg-[rgba(0,229,255,0.1)] text-[#80f2ff]'
            }`}
          >
            {embedUrl ? copy.embeddedBadge : copy.hybridBadge}
          </span>
        </div>

        <p className="text-[10.5px] leading-snug text-[#9b978e]">
          {copy.clickMapHint}
        </p>

        {/* Embedded 360° Google Street View iframe when API key is configured */}
        {embedUrl && (
          <div className="overflow-hidden rounded-lg border border-[rgba(212,175,55,0.32)] bg-[#04040a]">
            <iframe
              title={`Google Street View at ${activeTarget.name}`}
              src={embedUrl}
              className="aspect-[16/10] w-full border-0"
              loading="lazy"
              allowFullScreen
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        )}

        {/* Primary actions: 3D Street-Level camera + Real Google 360° */}
        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() =>
              flyToGroundLevel(activeTarget.lat, activeTarget.lng, heading)
            }
            className="font-mono-hud inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#d4af37] bg-[rgba(212,175,55,0.18)] px-2 py-2 text-[9px] font-semibold tracking-[0.1em] text-[#f0d060] transition-colors hover:bg-[rgba(212,175,55,0.3)]"
          >
            <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{copy.enter3dButton}</span>
          </button>

          <button
            type="button"
            onClick={handleExitGroundView}
            className="font-mono-hud inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[rgba(245,240,224,0.18)] bg-[rgba(4,4,10,0.55)] px-2 py-2 text-[9px] font-semibold tracking-[0.1em] text-[#e8e6e0] transition-colors hover:border-[#00e5ff] hover:text-[#00e5ff]"
          >
            <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{copy.exit3dButton}</span>
          </button>
        </div>

        <a
          href={externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono-hud inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[rgba(0,229,255,0.45)] bg-[rgba(0,229,255,0.12)] px-2.5 py-2 text-[9px] font-semibold tracking-[0.1em] text-[#80f2ff] transition-colors hover:border-[#00e5ff] hover:bg-[rgba(0,229,255,0.22)]"
        >
          <Camera className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{copy.openGoogleButton}</span>
          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
        </a>
      </section>

      {/* 360° Compass heading selector */}
      <section className="space-y-1.5 rounded-lg border border-[rgba(212,175,55,0.2)] bg-[rgba(4,4,10,0.5)] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[#f0d060]">
            <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="font-mono-hud text-[9px] font-semibold tracking-[0.14em]">
              {copy.headingLabel}
            </span>
          </div>
          <span className="font-mono-hud text-[9.5px] font-semibold text-[#00e5ff]">
            {heading}°
          </span>
        </div>

        <div className="grid grid-cols-8 gap-1">
          {HEADING_PRESETS.map((dir) => {
            const active = Math.abs(heading - dir.deg) <= 15;
            return (
              <button
                key={dir.label}
                type="button"
                aria-pressed={active}
                onClick={() => handleHeadingChange(dir.deg)}
                className={`font-mono-hud cursor-pointer rounded border py-1 text-[8.5px] font-semibold transition-colors ${
                  active
                    ? 'border-[#d4af37] bg-[rgba(212,175,55,0.22)] text-[#f0d060]'
                    : 'border-[rgba(245,240,224,0.12)] text-[#9b978e] hover:border-[rgba(212,175,55,0.4)] hover:text-[#f5f0e0]'
                }`}
              >
                {dir.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Curated Camiguin Road Viewpoints */}
      <section className="space-y-1.5 rounded-lg border border-[rgba(212,175,55,0.2)] bg-[rgba(4,4,10,0.5)] p-3">
        <div className="font-mono-hud text-[9px] font-semibold tracking-[0.14em] text-[#f0d060]">
          {copy.curatedHeading}
        </div>
        <div className="space-y-1.5">
          {CAMIGUIN_STREET_SPOTS.map((spot) => (
            <button
              key={spot.id}
              type="button"
              onClick={() => handleSelectSpot(spot)}
              title={copy.curatedFlyHint}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.62)] px-2.5 py-2 text-left transition-colors hover:border-[rgba(212,175,55,0.46)] hover:bg-[rgba(212,175,55,0.07)]"
            >
              <div className="min-w-0">
                <div className="truncate text-[11.5px] font-semibold text-[#f5f0e0]">
                  {spot.name}
                </div>
                <div className="mt-0.5 flex items-center gap-1 text-[9.5px] text-[#9b978e]">
                  <MapPin className="h-2.5 w-2.5 shrink-0 text-[#d4af37]/75" />
                  <span className="truncate">{spot.subtitle}</span>
                </div>
              </div>
              <span className="font-mono-hud shrink-0 rounded border border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.08)] px-1.5 py-0.5 text-[8px] font-semibold text-[#80f2ff]">
                3D
              </span>
            </button>
          ))}
        </div>
      </section>

      {!embedUrl && (
        <div className="rounded-lg border border-[rgba(245,240,224,0.1)] bg-[rgba(4,4,10,0.44)] p-2.5 text-[10px] leading-relaxed text-[#9b978e]">
          {copy.keylessNote}
        </div>
      )}
    </div>
  );
}
