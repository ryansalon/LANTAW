import { isWithinCamiguinBounds, type QuakeItem } from '@lantaw/core';

export const SAVED_PLACES_STORAGE_KEY = 'lantaw.savedPlaces.v1';
export const MAX_SAVED_PLACES = 10;
export const MAX_SAVED_PLACE_LABEL_LENGTH = 40;

export interface SavedPlace {
  id: string;
  label: string;
  lat: number;
  lng: number;
  barangay: string | null;
  municipality: string | null;
  createdAt: string;
}

export interface SavePlaceInput {
  id?: string;
  label: string;
  lat: number;
  lng: number;
  barangay?: string | null;
  municipality?: string | null;
  createdAt?: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?: (key: string) => void;
}

export interface NearestQuakeMatch {
  quake: QuakeItem;
  distanceKm: number;
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function normalizeOptionalName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 64) : null;
}

function normalizeLabel(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return trimmed.slice(0, MAX_SAVED_PLACE_LABEL_LENGTH);
}

function generatePlaceId(): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `place-${Date.now()}-${randomPart}`;
}

function validateSavedPlaceCandidate(raw: unknown): SavedPlace | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;

  if (typeof item.id !== 'string') return null;
  const id = item.id.trim();
  if (id.length === 0 || id.length > 100) return null;

  const label = normalizeLabel(item.label);
  if (!label) return null;

  const lat = item.lat;
  const lng = item.lng;
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!isWithinCamiguinBounds({ lat, lng })) return null;

  if (typeof item.createdAt !== 'string' || item.createdAt.trim().length === 0) {
    return null;
  }

  return {
    id,
    label,
    lat,
    lng,
    barangay: normalizeOptionalName(item.barangay),
    municipality: normalizeOptionalName(item.municipality),
    createdAt: item.createdAt.trim(),
  };
}

function persistPlaces(places: SavedPlace[], store: StorageLike | null): void {
  if (!store) return;
  try {
    store.setItem(SAVED_PLACES_STORAGE_KEY, JSON.stringify(places));
  } catch {
    // Ignore storage quota or private-browsing write errors gracefully.
  }
}

export function loadSavedPlaces(storage?: StorageLike | null): SavedPlace[] {
  const store = resolveStorage(storage);
  if (!store) return [];

  let rawText: string | null = null;
  try {
    rawText = store.getItem(SAVED_PLACES_STORAGE_KEY);
  } catch {
    return [];
  }
  if (!rawText) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const result: SavedPlace[] = [];
  const seenIds = new Set<string>();
  for (const candidate of parsed) {
    const valid = validateSavedPlaceCandidate(candidate);
    if (!valid || seenIds.has(valid.id)) continue;
    seenIds.add(valid.id);
    result.push(valid);
    if (result.length >= MAX_SAVED_PLACES) break;
  }
  return result;
}

export function savePlace(
  place: SavePlaceInput,
  storage?: StorageLike | null,
): SavedPlace[] {
  const store = resolveStorage(storage);
  const existing = loadSavedPlaces(store);

  const label = normalizeLabel(place.label);
  if (!label) return existing;

  if (typeof place.lat !== 'number' || typeof place.lng !== 'number') {
    return existing;
  }
  if (!isWithinCamiguinBounds({ lat: place.lat, lng: place.lng })) {
    return existing;
  }

  const trimmedId = typeof place.id === 'string' ? place.id.trim() : '';
  const id = trimmedId.length > 0 ? trimmedId.slice(0, 100) : generatePlaceId();
  const createdAt =
    typeof place.createdAt === 'string' && place.createdAt.trim().length > 0
      ? place.createdAt.trim()
      : new Date().toISOString();

  const entry: SavedPlace = {
    id,
    label,
    lat: place.lat,
    lng: place.lng,
    barangay: normalizeOptionalName(place.barangay),
    municipality: normalizeOptionalName(place.municipality),
    createdAt,
  };

  const hasMatch = existing.some((item) => item.id === id);
  const next = hasMatch
    ? existing.map((item) => (item.id === id ? entry : item))
    : [entry, ...existing].slice(0, MAX_SAVED_PLACES);

  persistPlaces(next, store);
  return next;
}

export function removeSavedPlace(
  id: string,
  storage?: StorageLike | null,
): SavedPlace[] {
  const store = resolveStorage(storage);
  const existing = loadSavedPlaces(store);
  const next = existing.filter((item) => item.id !== id);
  if (next.length !== existing.length) {
    persistPlaces(next, store);
  }
  return next;
}

export function findSavedPlaceNear(
  lat: number,
  lng: number,
  places: readonly SavedPlace[],
  toleranceDeg = 0.00025,
): SavedPlace | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  for (const place of places) {
    if (
      Math.abs(place.lat - lat) <= toleranceDeg &&
      Math.abs(place.lng - lng) <= toleranceDeg
    ) {
      return place;
    }
  }
  return null;
}

function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const earthRadiusKm = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

export function findNearestQuakeToPlace(
  place: Pick<SavedPlace, 'lat' | 'lng'>,
  quakes: readonly QuakeItem[],
): NearestQuakeMatch | null {
  if (!Number.isFinite(place.lat) || !Number.isFinite(place.lng)) return null;

  let nearest: NearestQuakeMatch | null = null;
  for (const quake of quakes) {
    if (!Number.isFinite(quake.lat) || !Number.isFinite(quake.lng)) continue;
    const distanceKm = haversineKm(place.lat, place.lng, quake.lat, quake.lng);
    if (nearest === null || distanceKm < nearest.distanceKm) {
      nearest = { quake, distanceKm };
    }
  }
  return nearest;
}
