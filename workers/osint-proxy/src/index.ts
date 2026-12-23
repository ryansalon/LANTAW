import type { TelemetryEnvelope, TelemetryFeedName } from '@lantaw/core';
import {
  isFresh,
  readCache,
  remainingTtlSeconds,
  toStaleEnvelope,
  writeCache,
} from './cache';
import type { WorkerEnv } from './env';
import { fetchMarine } from './feeds/marine';
import { fetchQuakes } from './feeds/quakes';
import { fetchThermal } from './feeds/thermal';
import { fetchVolcano } from './feeds/volcano';
import { fetchWeather } from './feeds/weather';

export type { KVLike, WorkerEnv } from './env';

const FEED_NAMES: readonly TelemetryFeedName[] = [
  'quakes',
  'weather',
  'thermal',
  'volcano',
  'marine',
] as const;

const FEED_TTLS: Record<TelemetryFeedName, number> = {
  quakes: 180,
  weather: 900,
  thermal: 1800,
  volcano: 1800,
  marine: 900,
};

const ROUTE_TO_FEED: Record<string, TelemetryFeedName> = {
  '/api/v1/quakes': 'quakes',
  '/api/v1/weather': 'weather',
  '/api/v1/thermal': 'thermal',
  '/api/v1/volcano': 'volcano',
  '/api/v1/marine': 'marine',
};

function defaultFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  return fetch(input, init);
}

function corsHeaders(env: WorkerEnv): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': env.CORS_ORIGIN?.trim() || '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

function jsonResponse(
  body: unknown,
  status: number,
  env: WorkerEnv,
  cacheControl: string,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheControl,
      ...corsHeaders(env),
    },
  });
}

async function fetchUpstream(
  feed: TelemetryFeedName,
  env: WorkerEnv,
  fetcher: typeof fetch,
  nowMs: number,
): Promise<TelemetryEnvelope<unknown>> {
  switch (feed) {
    case 'quakes':
      return fetchQuakes(fetcher, nowMs);
    case 'weather':
      return fetchWeather(fetcher, nowMs);
    case 'thermal':
      return fetchThermal(env, fetcher, nowMs);
    case 'volcano':
      return fetchVolcano(fetcher, nowMs);
    case 'marine':
      return fetchMarine(fetcher, nowMs);
  }
}

async function getOrRefreshFeed(
  feed: TelemetryFeedName,
  env: WorkerEnv,
  fetcher: typeof fetch,
  nowMs: number = Date.now(),
): Promise<{ envelope: TelemetryEnvelope<unknown>; maxAge: number }> {
  const cached = await readCache<unknown>(env, feed, nowMs);

  // Always bypass upstream when NASA_FIRMS_KEY is unset and avoid KV writes
  // unless clearing a prior usable entry.
  if (feed === 'thermal' && !env.NASA_FIRMS_KEY?.trim()) {
    const unavailable = await fetchThermal(env, fetcher, nowMs);
    if (cached && cached.envelope.status !== 'unavailable') {
      await writeCache(env, feed, unavailable, 0, nowMs);
    }
    return { envelope: unavailable, maxAge: 0 };
  }

  if (cached && isFresh(cached, nowMs)) {
    return {
      envelope: cached.envelope,
      maxAge: remainingTtlSeconds(cached, nowMs),
    };
  }

  const fresh = await fetchUpstream(feed, env, fetcher, nowMs);

  if (fresh.status === 'unavailable') {
    // Preserve prior usable data as stale instead of overwriting it with an outage payload.
    if (cached && cached.envelope.status !== 'unavailable') {
      const warning = fresh.warning
        ? `${fresh.warning} Showing last cached snapshot.`
        : 'Upstream feed unavailable; showing last cached snapshot.';
      return {
        envelope: toStaleEnvelope(cached, warning),
        maxAge: 0,
      };
    }

    // Write unavailable only once when no entry is cached so /api/v1/health
    // records it without burning KV writes on repeated outage hits.
    if (!cached) {
      await writeCache(env, feed, fresh, 0, nowMs);
    }
    return { envelope: fresh, maxAge: 0 };
  }

  const ttl = FEED_TTLS[feed];
  await writeCache(env, feed, fresh, ttl, nowMs);
  return { envelope: fresh, maxAge: ttl };
}

async function handleHealth(
  env: WorkerEnv,
  nowMs: number = Date.now(),
): Promise<Response> {
  const feeds = {} as Record<
    TelemetryFeedName,
    { status: string; fetchedAt: string | null }
  >;

  await Promise.all(
    FEED_NAMES.map(async (feed) => {
      const cached = await readCache<unknown>(env, feed, nowMs);
      feeds[feed] = cached
        ? {
            status:
              cached.envelope.status !== 'unavailable' && !isFresh(cached, nowMs)
                ? 'stale'
                : cached.envelope.status,
            fetchedAt: cached.envelope.fetchedAt,
          }
        : { status: 'unavailable', fetchedAt: null };
    }),
  );

  return jsonResponse(
    {
      ok: true,
      service: 'lantaw-osint-proxy',
      checkedAt: new Date(nowMs).toISOString(),
      feeds,
    },
    200,
    env,
    'no-store',
  );
}

export async function handleRequest(
  request: Request,
  env: WorkerEnv,
  fetcher: typeof fetch = defaultFetch,
): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: corsHeaders(env),
    });
  }

  if (request.method !== 'GET') {
    return jsonResponse(
      { error: 'Method not allowed' },
      405,
      env,
      'no-store',
    );
  }

  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';

  if (pathname === '/api/v1/health') {
    return handleHealth(env);
  }

  const feed = ROUTE_TO_FEED[pathname];
  if (feed) {
    const { envelope, maxAge } = await getOrRefreshFeed(feed, env, fetcher);
    const cacheControl =
      maxAge > 0 ? `public, max-age=${maxAge}` : 'no-store';
    return jsonResponse(envelope, 200, env, cacheControl);
  }

  return jsonResponse({ error: 'Not found' }, 404, env, 'no-store');
}

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    _ctx: ExecutionContext,
  ): Promise<Response> {
    return handleRequest(request, env);
  },

  async scheduled(
    _controller: ScheduledController,
    env: WorkerEnv,
    ctx: ExecutionContext,
  ): Promise<void> {
    ctx.waitUntil(
      Promise.allSettled(
        FEED_NAMES.map((feed) => getOrRefreshFeed(feed, env, defaultFetch)),
      ).then(() => undefined),
    );
  },
};
