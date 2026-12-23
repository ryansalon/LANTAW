import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Maximize2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  fetchPlacePhotosForLocation,
  type CamiguinLandmarkSpot,
  type PlacePhotoItem,
} from '../lib/placePhotos';
import { buildGoogleStreetViewExternalUrl } from '../lib/streetView';
import { getUiCopy } from '../lib/uiCopy';
import { useTwinStore } from '../state/useTwinStore';

function formatDistanceBadge(meters: number | null): string | null {
  if (meters === null) return null;
  if (meters < 1000) return `${meters}m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function PlacePhotoCard({
  lat,
  lng,
  municipality,
  barangay,
  isAreaOverview = false,
  onLandmarkDetected,
}: {
  lat: number;
  lng: number;
  municipality?: string | null;
  barangay?: string | null;
  isAreaOverview?: boolean;
  onLandmarkDetected?: (landmark: CamiguinLandmarkSpot | null) => void;
}) {
  const { lang } = useTwinStore();
  const copy = getUiCopy(lang).placePhotos;

  const [loading, setLoading] = useState(true);
  const [photos, setPhotos] = useState<PlacePhotoItem[]>([]);
  const [failedIds, setFailedIds] = useState<Set<string>>(() => new Set());
  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setIndex(0);
    setFailedIds(new Set());
    setLightboxOpen(false);

    fetchPlacePhotosForLocation(
      { lat, lng, municipality, barangay, isAreaOverview },
      controller.signal,
    )
      .then((res) => {
        if (controller.signal.aborted) return;
        setPhotos(res.photos);
        onLandmarkDetected?.(res.landmark);
        setLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setPhotos([]);
        onLandmarkDetected?.(null);
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [lat, lng, municipality, barangay, isAreaOverview, onLandmarkDetected]);

  const validPhotos = photos.filter((p) => !failedIds.has(p.id));
  const clampedIdx =
    validPhotos.length > 0 ? Math.min(index, validPhotos.length - 1) : 0;
  const active = validPhotos[clampedIdx] ?? null;

  if (loading) {
    return (
      <div
        aria-busy="true"
        aria-label={copy.loadingLabel}
        className="relative aspect-[16/9] w-full overflow-hidden rounded-lg border border-[rgba(212,175,55,0.2)] bg-[rgba(4,4,10,0.65)]"
      >
        <div className="flex h-full w-full animate-pulse flex-col items-center justify-center gap-1.5 text-[#9b978e]">
          <Camera className="h-4 w-4 text-[#d4af37]/60" aria-hidden="true" />
          <span className="font-mono-hud text-[8.5px] tracking-[0.14em]">
            {copy.loadingLabel}
          </span>
        </div>
      </div>
    );
  }

  if (!active) {
    // Honest fallback: never display a misleading unrelated photo.
    // Give the user a direct 1-click jump to real 360° Google Street View at this exact coordinate.
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-[rgba(245,240,224,0.12)] bg-[rgba(4,4,10,0.52)] px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Camera className="h-3.5 w-3.5 shrink-0 text-[#9b978e]" aria-hidden="true" />
          <span className="truncate text-[10.5px] text-[#9b978e]">
            {copy.noExactPhotoLabel}
          </span>
        </div>
        <a
          href={buildGoogleStreetViewExternalUrl(lat, lng)}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono-hud inline-flex shrink-0 items-center gap-1 rounded border border-[rgba(0,229,255,0.38)] bg-[rgba(0,229,255,0.1)] px-2 py-1 text-[8.5px] font-semibold text-[#80f2ff] transition-colors hover:border-[#00e5ff] hover:bg-[rgba(0,229,255,0.2)]"
        >
          <span>{copy.openStreetViewShort}</span>
          <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
        </a>
      </div>
    );
  }

  const distLabel = formatDistanceBadge(active.distanceMeters);

  return (
    <>
      <figure className="group relative overflow-hidden rounded-lg border border-[rgba(212,175,55,0.3)] bg-[#04040a]">
        <div className="relative aspect-[16/10] w-full overflow-hidden">
          <img
            src={active.url}
            alt={active.title}
            loading="lazy"
            onError={() =>
              setFailedIds((prev) => {
                const next = new Set(prev);
                next.add(active.id);
                return next;
              })
            }
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />

          {/* Bottom legibility scrim */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#04040a]/95 via-[#04040a]/55 to-transparent"
            aria-hidden="true"
          />

          {/* Top-left badge (area reference or distance) */}
          <div className="absolute left-2 top-2 flex items-center gap-1">
            <span className="font-mono-hud rounded border border-[rgba(212,175,55,0.4)] bg-[rgba(4,4,10,0.82)] px-1.5 py-0.5 text-[7.5px] font-semibold tracking-[0.1em] text-[#f0d060] backdrop-blur-sm">
              {active.isAreaReference
                ? copy.areaReferenceBadge
                : distLabel
                  ? `${copy.nearbyBadge} · ${distLabel}`
                  : copy.placePhotoBadge}
            </span>
            {validPhotos.length > 1 && (
              <span className="font-mono-hud rounded border border-[rgba(245,240,224,0.2)] bg-[rgba(4,4,10,0.8)] px-1.5 py-0.5 text-[7.5px] text-[#e8e6e0]">
                {clampedIdx + 1}/{validPhotos.length}
              </span>
            )}
          </div>

          {/* Top-right expand button */}
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label={copy.expandAria}
            title={copy.expandAria}
            className="absolute right-2 top-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-[rgba(245,240,224,0.22)] bg-[rgba(4,4,10,0.8)] text-[#f5f0e0] backdrop-blur-sm transition-colors hover:border-[#f0d060] hover:text-[#f0d060]"
          >
            <Maximize2 className="h-3 w-3" aria-hidden="true" />
          </button>

          {/* Carousel arrows when multiple photos exist */}
          {validPhotos.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setIndex((prev) => (prev - 1 + validPhotos.length) % validPhotos.length)
                }
                aria-label={copy.prevPhotoAria}
                className="absolute left-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[rgba(245,240,224,0.22)] bg-[rgba(4,4,10,0.78)] text-[#f5f0e0] opacity-85 transition-opacity hover:border-[#f0d060] hover:text-[#f0d060] hover:opacity-100"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setIndex((prev) => (prev + 1) % validPhotos.length)}
                aria-label={copy.nextPhotoAria}
                className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[rgba(245,240,224,0.22)] bg-[rgba(4,4,10,0.78)] text-[#f5f0e0] opacity-85 transition-opacity hover:border-[#f0d060] hover:text-[#f0d060] hover:opacity-100"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          )}

          {/* Bottom caption & attribution link */}
          <figcaption className="absolute inset-x-2 bottom-1.5 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-[11px] font-semibold text-[#f5f0e0]">
                {active.title}
              </div>
              {active.author && (
                <div className="truncate text-[9px] text-[#e8e6e0]/72">
                  {active.author}
                  {active.license ? ` · ${active.license}` : ''}
                </div>
              )}
            </div>
            <a
              href={active.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono-hud inline-flex shrink-0 items-center gap-0.5 rounded border border-[rgba(212,175,55,0.34)] bg-[rgba(4,4,10,0.76)] px-1.5 py-0.5 text-[7.5px] font-semibold text-[#f0d060] transition-colors hover:border-[#f0d060]"
            >
              <span>{active.sourceLabel}</span>
              <ExternalLink className="h-2 w-2" aria-hidden="true" />
            </a>
          </figcaption>
        </div>
      </figure>

      {/* Lightbox modal */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={active.title}
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#04040a]/85 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="lantaw-glass-elevated lantaw-enter-modal relative flex max-h-[88vh] w-full max-w-[780px] flex-col overflow-hidden rounded-xl border border-[rgba(212,175,55,0.45)]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[rgba(212,175,55,0.2)] px-4 py-2.5">
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold text-[#f5f0e0]">
                  {active.title}
                </div>
                {active.caption && (
                  <div className="truncate text-[10.5px] text-[#9b978e]">
                    {active.caption}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label={copy.closeLightboxAria}
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded text-[#9b978e] transition-colors hover:bg-[rgba(245,240,224,0.08)] hover:text-[#f5f0e0]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex max-h-[70vh] items-center justify-center bg-[#04040a] p-2">
              <img
                src={active.fullUrl}
                alt={active.title}
                className="max-h-[68vh] w-auto max-w-full rounded object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(212,175,55,0.16)] px-4 py-2 text-[10px] text-[#9b978e]">
              <span>
                {active.author ? `${active.author} · ` : ''}
                {active.license ?? active.sourceLabel}
              </span>
              <a
                href={active.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono-hud inline-flex items-center gap-1 text-[9.5px] font-semibold text-[#f0d060] hover:underline"
              >
                <span>{copy.openSourceLabel}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
