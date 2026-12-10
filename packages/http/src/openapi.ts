import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import { z } from 'zod';

type JsonObject = Record<string, unknown>;

interface DocsRouterOptions {
  readonly spec: JsonObject;
  readonly title?: string;
  readonly swaggerOptions?: JsonObject;
}

function stripRedundantPatterns(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map(stripRedundantPatterns);
  }

  if (typeof node !== 'object' || node === null) {
    return node;
  }

  const entries = Object.entries(node as JsonObject);
  const hasFormat = entries.some(([key]) => key === 'format');

  return Object.fromEntries(
    entries
      .filter(([key]) => !(hasFormat && key === 'pattern'))
      .map(([key, value]) => [key, stripRedundantPatterns(value)]),
  );
}

function toOpenApiSchema(schema: z.ZodType): JsonObject {
  const converted = z.toJSONSchema(schema, { target: 'openapi-3.0', io: 'output' }) as JsonObject;

  delete converted['$schema'];

  return stripRedundantPatterns(converted) as JsonObject;
}

function jsonContent(schema: z.ZodType): JsonObject {
  return { 'application/json': { schema: toOpenApiSchema(schema) } };
}

function createDocsRouter(options: DocsRouterOptions): Router {
  const router = Router();

  router.get('/openapi.json', (_req, res) => {
    res.json(options.spec);
  });

  router.use(
    '/docs',
    swaggerUi.serve,
    swaggerUi.setup(options.spec, {
      customSiteTitle: options.title ?? 'API docs',
      swaggerOptions: { persistAuthorization: true, ...options.swaggerOptions },
    }),
  );

  return router;
}

export { createDocsRouter, jsonContent, toOpenApiSchema };

export type { DocsRouterOptions, JsonObject };
