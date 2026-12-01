import type { JwtVerifier } from '@platform/auth';
import type { HealthCheck } from '@platform/http';
import {
  createApp,
  createDocsRouter,
  createErrorHandler,
  createHealthRouter,
  notFoundHandler,
} from '@platform/http';
import type { Logger } from '@platform/logger';
import type { Express } from 'express';

import type { UploadLimitsDoc } from './openapi.js';
import { buildOpenApiDocument } from './openapi.js';
import type { ReceiveOptions } from './uploads/receive-files.js';
import { createFileReceiver } from './uploads/receive-files.js';
import { createUploadRouter } from './uploads/upload-router.js';
import type { UploadService } from './uploads/upload-service.js';

interface AppDependencies {
  readonly logger: Logger;
  readonly uploadService: UploadService;
  readonly verifier: JwtVerifier;
  readonly receive: ReceiveOptions & UploadLimitsDoc;
  readonly trustProxyHops: number;
  readonly checks: Readonly<Record<string, HealthCheck>>;
  readonly isShuttingDown: () => boolean;
}

function buildApp(deps: AppDependencies): Express {
  const app = createApp({
    logger: deps.logger,
    trustProxy: deps.trustProxyHops,
    ignoreLogPaths: ['/healthz', '/readyz'],
  });

  app.use(
    createHealthRouter({
      checks: deps.checks,
      isShuttingDown: deps.isShuttingDown,
      logger: deps.logger,
    }),
  );

  app.use(
    createDocsRouter({ spec: buildOpenApiDocument(deps.receive), title: 'Upload Service API' }),
  );

  app.use(
    '/api/v1/uploads',
    createUploadRouter(deps.uploadService, createFileReceiver(deps.receive), deps.verifier),
  );

  app.use(notFoundHandler());
  app.use(createErrorHandler(deps.logger));

  return app;
}

export { buildApp };

export type { AppDependencies };
