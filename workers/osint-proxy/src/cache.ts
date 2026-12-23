import type { TelemetryEnvelope, TelemetryFeedName } from '@lantaw/core';
import type { WorkerEnv } from './env';

/** Keep cached envelopes in KV for 24h so stale-while-revalidate works during outages. */
export const STALE_RETENTION_SECONDS = 86_400;

export interface CachedEntry<T> {
  envelope: TelemetryEnvelope<T>;
  storedAtMs: number;
  ttlSeconds: number;
}

const memoryFallback = new Map<string, string>();

export function cacheKey(feed: TelemetryFeedName): string {
  return `feed:${feed}`;
}

function isValidCachedEntry<T>(value: unknown): value is CachedEntry<T> {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.storedAtMs !== 'number' ||
    !Number.isFinite(candidate.storedAtMs) ||
    typeof candidate.ttlSeconds !== 'number' ||
    !Number.isFinite(candidate.ttlSeconds) ||
    typeof candidate.envelope !== 'object' ||
    candidate.envelope === null
  ) {
    return false;
  }
  const env = candidate.envelope as Record<string, unknown>;
  return typeof env.feed === 'string' && typeof env.status === 'string';
}

async function readEntry<T>(
  env: WorkerEnv,
  key: string,
  maxAgeMs: number,
  nowMs: number,
): Promise<CachedEntry<T> | null> {
  const raw = env.TELEMETRY_CACHE
    ? await env.TELEMETRY_CACHE.get(key)
    : (memoryFallback.get(key) ?? null);

  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isValidCachedEntry<T>(parsed)) return null;
    if (nowMs - parsed.storedAtMs > maxAgeMs) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function readCache<T>(
  env: WorkerEnv,
  feed: TelemetryFeedName,
  nowMs: number = Date.now(),
): Promise<CachedEntry<T> | null> {
  return readEntry<T>(env, cacheKey(feed), STALE_RETENTION_SECONDS * 1000, nowMs);
}

export async function readBackupCache<T>(
  env: WorkerEnv,
  key: string,
  maxAgeMs: number,
  nowMs: number = Date.now(),
): Promise<CachedEntry<T> | null> {
  return readEntry<T>(env, key, maxAgeMs, nowMs);
}

export async function writeCache<T>(
  env: WorkerEnv,
  feed: TelemetryFeedName,
  envelope: TelemetryEnvelope<T>,
  ttlSeconds: number,
  nowMs: number = Date.now(),
): Promise<void> {
  const key = cacheKey(feed);
  const payload = JSON.stringify({
    envelope,
    storedAtMs: nowMs,
    ttlSeconds,
  } satisfies CachedEntry<T>);

  if (env.TELEMETRY_CACHE) {
    await env.TELEMETRY_CACHE.put(key, payload, {
      expirationTtl: STALE_RETENTION_SECONDS,
    });
  } else {
    memoryFallback.set(key, payload);
  }
}

export function isFresh<T>(
  entry: CachedEntry<T>,
  nowMs: number = Date.now(),
): boolean {
  if (entry.ttlSeconds <= 0) return false;
  return nowMs - entry.storedAtMs < entry.ttlSeconds * 1000;
}

export function remainingTtlSeconds<T>(
  entry: CachedEntry<T>,
  nowMs: number = Date.now(),
): number {
  const remainingMs = entry.storedAtMs + entry.ttlSeconds * 1000 - nowMs;
  return Math.max(0, Math.floor(remainingMs / 1000));
}

export function toStaleEnvelope<T>(
  entry: CachedEntry<T>,
  warning: string,
): TelemetryEnvelope<T> {
  return {
    ...entry.envelope,
    status: 'stale',
    warning,
  };
}
