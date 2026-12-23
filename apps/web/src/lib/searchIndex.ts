import {
  FLY_TO_PRESETS,
  isWithinCamiguinBounds,
  type PoiCategory,
} from '@lantaw/core';
import type { LoadedCamiguinDatasets } from './dataLoader';

export interface SearchResultItem {
  id: string;
  kind: 'preset' | 'municipality' | 'barangay' | 'facility' | 'street' | 'place' | 'coordinate';
  title: string;
  subtitle: string;
  lat: number;
  lng: number;
  zoom: number;
  boundaryId?: string;
  municipality?: string;
}

const COORDINATE_PAIR_RE =
  /^\s*([+-]?\d+(?:\.\d+)?)(?:\s*,\s*|\s+)([+-]?\d+(?:\.\d+)?)\s*$/;

const POI_CATEGORY_LABELS: Record<PoiCategory, string> = {
  evacuation_center: 'Evacuation Center',
  hospital: 'Hospital',
  school: 'School',
  barangay_hall: 'Barangay Hall',
  port: 'Port',
  airport: 'Airport',
  landmark: 'Landmark',
};

const KIND_PRIORITY: Record<SearchResultItem['kind'], number> = {
  coordinate: 0,
  barangay: 1,
  municipality: 2,
  preset: 3,
  facility: 4,
  street: 5,
  place: 6,
};

/**
 * Parses `"9.2504, 124.7219"` or `"9.2504 124.7219"` (lat, lng).
 * Returns `null` for malformed strings or coordinates outside `CAMIGUIN_BBOX`.
 */
export function parseCoordinateQuery(
  query: string,
): { lat: number; lng: number } | null {
  const match = COORDINATE_PAIR_RE.exec(query);
  if (!match) return null;

  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (!isWithinCamiguinBounds({ lat, lng })) return null;

  return { lat, lng };
}

/** Returns `true` when text parses strictly as a numeric lat/lng pair (even if out of bounds). */
export function isCoordinatePairFormat(query: string): boolean {
  const match = COORDINATE_PAIR_RE.exec(query);
  if (!match) return false;
  return Number.isFinite(Number(match[1])) && Number.isFinite(Number(match[2]));
}

function buildPresetItems(): SearchResultItem[] {
  return FLY_TO_PRESETS.map((preset) => ({
    id: `preset-${preset.id}`,
    kind: 'preset',
    title: preset.label,
    subtitle: preset.subtitle ?? preset.category,
    lat: preset.lat,
    lng: preset.lng,
    zoom: preset.zoom,
  }));
}

interface Candidate {
  item: SearchResultItem;
  searchText: string;
}

function buildCandidates(datasets: LoadedCamiguinDatasets | null): Candidate[] {
  const candidates: Candidate[] = [];

  for (const preset of FLY_TO_PRESETS) {
    const item: SearchResultItem = {
      id: `preset-${preset.id}`,
      kind: 'preset',
      title: preset.label,
      subtitle: preset.subtitle ?? preset.category,
      lat: preset.lat,
      lng: preset.lng,
      zoom: preset.zoom,
    };
    candidates.push({
      item,
      searchText: `${preset.label} ${preset.category} ${preset.subtitle ?? ''}`.toLowerCase(),
    });
  }

  if (!datasets) {
    return candidates;
  }

  for (const feature of datasets.boundaries.features) {
    const props = feature.properties;
    const [lng, lat] = props.center;
    if (props.level === 'municipality') {
      candidates.push({
        item: {
          id: `boundary-${props.id}`,
          kind: 'municipality',
          title: props.name,
          subtitle: 'Municipality · Full boundary overview',
          lat,
          lng,
          zoom: 12.6,
          boundaryId: props.id,
          municipality: props.municipality,
        },
        searchText: `${props.name} municipality boundary ${props.municipality}`.toLowerCase(),
      });
    } else {
      candidates.push({
        item: {
          id: `boundary-${props.id}`,
          kind: 'barangay',
          title: props.name,
          subtitle: `${props.municipality} · Barangay boundary`,
          lat,
          lng,
          zoom: 13.8,
          boundaryId: props.id,
          municipality: props.municipality,
        },
        searchText: `${props.name} barangay ${props.municipality}`.toLowerCase(),
      });
    }
  }

  for (const feature of datasets.pois.features) {
    const props = feature.properties;
    const [lng, lat] = feature.geometry.coordinates;
    const categoryLabel = POI_CATEGORY_LABELS[props.category] ?? props.category;
    candidates.push({
      item: {
        id: `facility-${props.id}`,
        kind: 'facility',
        title: props.name,
        subtitle: `${categoryLabel} · ${props.barangay}, ${props.municipality}`,
        lat,
        lng,
        zoom: 14.5,
        municipality: props.municipality,
      },
      searchText: `${props.name} ${categoryLabel} ${props.category.replace('_', ' ')} ${props.barangay} ${props.municipality} ${props.notes ?? ''}`.toLowerCase(),
    });
  }

  // Index all named OSM streets and places across Camiguin
  if (datasets.places?.features?.length) {
    const seenStreets = new Set<string>();
    const seenFacilityNames = new Set(
      datasets.pois.features.map((f) => f.properties.name.trim().toLowerCase()),
    );

    for (const feature of datasets.places.features) {
      const props = feature.properties;
      if (!props?.name) continue;

      if (props.kind === 'street' && feature.geometry.type === 'LineString') {
        const key = `${props.name.toLowerCase()}::${props.municipality.toLowerCase()}`;
        if (seenStreets.has(key)) continue;
        seenStreets.add(key);

        const coords = feature.geometry.coordinates;
        if (coords.length === 0) continue;
        const mid = coords[Math.floor(coords.length / 2)];
        const [lng, lat] = mid;

        candidates.push({
          item: {
            id: `street-${props.id}`,
            kind: 'street',
            title: props.name,
            subtitle: `Street · ${props.municipality}`,
            lat,
            lng,
            zoom: 15.6,
            municipality: props.municipality,
          },
          searchText: `${props.name} street road ${props.category} ${props.municipality}`.toLowerCase(),
        });
      } else if (props.kind === 'place' && feature.geometry.type === 'Point') {
        if (seenFacilityNames.has(props.name.trim().toLowerCase())) continue;
        const [lng, lat] = feature.geometry.coordinates;
        const prettyCategory =
          props.category.charAt(0).toUpperCase() +
          props.category.slice(1).replace(/_/g, ' ');

        candidates.push({
          item: {
            id: `place-${props.id}`,
            kind: 'place',
            title: props.name,
            subtitle: `${prettyCategory} · ${props.municipality}`,
            lat,
            lng,
            zoom: 15.2,
            municipality: props.municipality,
          },
          searchText: `${props.name} ${prettyCategory} ${props.municipality}`.toLowerCase(),
        });
      }
    }
  }

  return candidates;
}

function scoreMatch(candidate: Candidate, normalizedQuery: string, tokens: string[]): number {
  const titleLower = candidate.item.title.toLowerCase();
  if (!tokens.every((token) => candidate.searchText.includes(token))) {
    return -1;
  }
  if (titleLower === normalizedQuery) return 1000;
  if (titleLower.startsWith(normalizedQuery)) return 800;

  const words = titleLower.split(/[\s\-()/]+/);
  if (words.some((word) => word.startsWith(normalizedQuery))) return 600;
  if (titleLower.includes(normalizedQuery)) return 450;
  if (candidate.searchText.includes(normalizedQuery)) return 300;
  return 200;
}

export function searchCamiguin(
  query: string,
  datasets: LoadedCamiguinDatasets | null,
): SearchResultItem[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return buildPresetItems();
  }

  const results: SearchResultItem[] = [];
  const parsedCoord = parseCoordinateQuery(trimmed);
  if (parsedCoord) {
    results.push({
      id: `coord-${parsedCoord.lat.toFixed(4)}-${parsedCoord.lng.toFixed(4)}`,
      kind: 'coordinate',
      title: `${parsedCoord.lat.toFixed(4)}° N, ${parsedCoord.lng.toFixed(4)}° E`,
      subtitle: 'Jump to coordinate inside Camiguin Island',
      lat: parsedCoord.lat,
      lng: parsedCoord.lng,
      zoom: 14.6,
    });
  }

  const normalizedQuery = trimmed.toLowerCase();
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  const scored: Array<{ item: SearchResultItem; score: number }> = [];

  for (const candidate of buildCandidates(datasets)) {
    const score = scoreMatch(candidate, normalizedQuery, tokens);
    if (score > 0) {
      scored.push({ item: candidate.item, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const priorityDiff = KIND_PRIORITY[a.item.kind] - KIND_PRIORITY[b.item.kind];
    if (priorityDiff !== 0) return priorityDiff;
    return a.item.title.localeCompare(b.item.title);
  });

  for (const entry of scored) {
    results.push(entry.item);
  }

  return results;
}
