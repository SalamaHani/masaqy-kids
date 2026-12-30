import { Logger } from '@nestjs/common';
import type { Express, Request, Response } from 'express';
import { getAbsoluteFSPath } from 'swagger-ui-dist';
import { API_PREFIX, matchRoute, type ServiceName } from './routes';

type OpenApi = {
  paths?: Record<string, unknown>;
  components?: { schemas?: Record<string, unknown>; securitySchemes?: Record<string, unknown> };
} & Record<string, unknown>;

/**
 * One API reference for the whole platform: each service's OpenAPI document,
 * keeping only the paths the gateway really exposes, re-based under /api/v1.
 */
export async function buildMergedSpec(upstreams: Record<ServiceName, string>): Promise<OpenApi> {
  const merged: OpenApi = {
    openapi: '3.0.0',
    info: {
      title: 'MASAQY Kids API',
      version: '1.0',
      description: 'Public API, served through the gateway.',
    },
    servers: [{ url: '/' }],
    paths: {},
    components: {
      schemas: {},
      securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    },
  };
  for (const [service, base] of Object.entries(upstreams)) {
    const res = await fetch(new URL('/docs-json', base), { signal: AbortSignal.timeout(3000) });
    if (!res.ok) throw new Error(`${service} docs: HTTP ${res.status}`);
    const spec = (await res.json()) as OpenApi;
    for (const [path, item] of Object.entries(spec.paths ?? {})) {
      if (matchRoute(path)?.service === service) merged.paths![`${API_PREFIX}${path}`] = item;
    }
    Object.assign(merged.components!.schemas!, spec.components?.schemas ?? {});
  }
  return merged;
}

export function mountDocs(app: Express, upstreams: Record<ServiceName, string>) {
  const logger = new Logger('Docs');
  let cache: { at: number; spec: OpenApi } | undefined;

  app.get('/docs/openapi.json', async (_req: Request, res: Response) => {
    try {
      if (!cache || Date.now() - cache.at > 60_000)
        cache = { at: Date.now(), spec: await buildMergedSpec(upstreams) };
      res.json(cache.spec);
    } catch (err) {
      logger.error({ err }, 'could not build the merged API spec');
      res
        .status(503)
        .json({ status: 503, title: 'Service Unavailable', detail: 'API docs are not available.' });
    }
  });

  const assets = getAbsoluteFSPath();
  app.get('/docs/assets/:file', (req: Request<{ file: string }>, res: Response) => {
    const file = req.params.file;
    if (!/^[\w.-]+\.(css|js|png|map)$/.test(file)) return res.status(404).end();
    res.sendFile(file, { root: assets });
  });

  app.get('/docs', (_req: Request, res: Response) => {
    // swagger-ui needs inline script: relax CSP for this one dev-only page
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:",
    );
    res.type('html')
      .send(`<!doctype html><html><head><meta charset="utf-8"><title>MASAQY Kids API</title>
<link rel="stylesheet" href="/docs/assets/swagger-ui.css"></head><body><div id="ui"></div>
<script src="/docs/assets/swagger-ui-bundle.js"></script>
<script>SwaggerUIBundle({ url: '/docs/openapi.json', dom_id: '#ui' });</script></body></html>`);
  });
}
