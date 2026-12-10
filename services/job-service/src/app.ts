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

import { createJobRouter, createJobStatsRouter } from './jobs/job-router.js';
import type { JobService } from './jobs/job-service.js';
import { buildOpenApiDocument } from './openapi.js';

interface AppDependencies {
  readonly logger: Logger;
  readonly jobService: JobService;
  readonly verifier: JwtVerifier;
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

  app.use(createDocsRouter({ spec: buildOpenApiDocument(), title: 'Job Service API' }));
  app.use('/api/v1/jobs', createJobRouter(deps.jobService, deps.verifier));
  app.use('/api/v1/job-stats', createJobStatsRouter(deps.jobService, deps.verifier));

  app.use(notFoundHandler());
  app.use(createErrorHandler(deps.logger));

  return app;
}

export { buildApp };

export type { AppDependencies };
