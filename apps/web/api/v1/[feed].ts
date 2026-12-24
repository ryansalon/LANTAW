import { handleRequest } from '../../../../workers/osint-proxy/src/index';

function readEnv(): { NASA_FIRMS_KEY?: string; CORS_ORIGIN?: string } {
  const procEnv = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process?.env;
  return {
    NASA_FIRMS_KEY: procEnv?.NASA_FIRMS_KEY,
    CORS_ORIGIN: procEnv?.CORS_ORIGIN ?? '*',
  };
}

function withVercelEdgeCache(response: Response): Response {
  const cc = response.headers.get('Cache-Control') ?? '';
  const match = /max-age=(\d+)/i.exec(cc);
  if (!match) return response;

  const maxAge = Number(match[1]);
  if (!Number.isFinite(maxAge) || maxAge <= 0) return response;

  const headers = new Headers(response.headers);
  headers.set(
    'Cache-Control',
    `public, max-age=${maxAge}, s-maxage=${maxAge}, stale-while-revalidate=3600`,
  );
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function GET(request: Request): Promise<Response> {
  const response = await handleRequest(request, readEnv());
  return withVercelEdgeCache(response);
}

export async function OPTIONS(request: Request): Promise<Response> {
  return handleRequest(request, readEnv());
}
