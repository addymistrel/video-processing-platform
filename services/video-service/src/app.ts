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

import { buildOpenApiDocument } from './openapi.js';
import type { StatsRepository } from './stats/stats-repository.js';
import { createStatsRouter } from './stats/stats-router.js';
import { createVideoRouter } from './videos/video-router.js';
import type { VideoService } from './videos/video-service.js';

interface AppDependencies {
  readonly logger: Logger;
  readonly videoService: VideoService;
  readonly stats: StatsRepository;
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

  app.use(createDocsRouter({ spec: buildOpenApiDocument(), title: 'Video Service API' }));
  app.use('/api/v1/videos', createVideoRouter(deps.videoService, deps.verifier));
  app.use('/api/v1/video-stats', createStatsRouter(deps.stats, deps.verifier));

  app.use(notFoundHandler());
  app.use(createErrorHandler(deps.logger));

  return app;
}

export { buildApp };

export type { AppDependencies };
