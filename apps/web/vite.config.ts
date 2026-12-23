import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER_ENTRY = path.resolve(__dirname, '../../workers/osint-proxy/src/index.ts');

/**
 * Serves `/api/v1/*` in-process via `@lantaw/osint-proxy`'s standard Fetch
 * `handleRequest` during `npm run dev`, so live PHIVOLCS/USGS/Open-Meteo/Marine
 * telemetry works out of the box without requiring a second `wrangler dev` terminal
 * or emitting `ECONNREFUSED 127.0.0.1:8787` proxy errors.
 *
 * Set `VITE_WORKER_PROXY_TARGET=http://127.0.0.1:8787` to forward to Wrangler instead.
 */
function lantawDevApiPlugin(): Plugin {
  return {
    name: 'lantaw-dev-api',
    configureServer(server) {
      if (process.env.VITE_WORKER_PROXY_TARGET) return;

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? '';
        if (!rawUrl.startsWith('/api/v1')) {
          next();
          return;
        }
        try {
          const mod = (await server.ssrLoadModule(WORKER_ENTRY)) as {
            handleRequest: (
              request: Request,
              env: { NASA_FIRMS_KEY?: string; CORS_ORIGIN?: string },
            ) => Promise<Response>;
          };
          const host = req.headers.host ?? '127.0.0.1:5173';
          const request = new Request(`http://${host}${rawUrl}`, {
            method: req.method ?? 'GET',
          });
          const workerRes = await mod.handleRequest(request, {
            NASA_FIRMS_KEY: process.env.NASA_FIRMS_KEY,
            CORS_ORIGIN: '*',
          });
          res.statusCode = workerRes.status;
          workerRes.headers.forEach((value, key) => {
            res.setHeader(key, value);
          });
          const body = await workerRes.text();
          res.end(body);
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Dev telemetry error';
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: message }));
        }
      });
    },
  };
}

const proxyTarget = process.env.VITE_WORKER_PROXY_TARGET;

export default defineConfig({
  plugins: [react(), tailwindcss(), lantawDevApiPlugin()],
  resolve: {
    alias: {
      '@lantaw/core': path.resolve(__dirname, '../../packages/core/src/index.ts'),
    },
  },
  server: {
    port: 5173,
    ...(proxyTarget
      ? {
          proxy: {
            '/api/v1': {
              target: proxyTarget,
              changeOrigin: true,
            },
          },
        }
      : {}),
  },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          maplibre: ['maplibre-gl', 'pmtiles'],
        },
      },
    },
  },
});
