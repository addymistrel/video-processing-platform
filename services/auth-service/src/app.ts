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

import type { TokenSigner } from './crypto/token-signer.js';
import { buildOpenApiDocument } from './openapi.js';
import { createSessionRouter } from './sessions/session-router.js';
import type { SessionService } from './sessions/session-service.js';
import { createTokenRouter } from './sessions/token-router.js';
import { createUserRouter } from './users/user-router.js';
import type { UserService } from './users/user-service.js';

interface AppDependencies {
  readonly logger: Logger;
  readonly userService: UserService;
  readonly sessionService: SessionService;
  readonly signer: TokenSigner;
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

  app.get('/.well-known/jwks.json', (_req, res) => {
    res.set('Cache-Control', 'public, max-age=300').json(deps.signer.keySet);
  });

  app.use(createDocsRouter({ spec: buildOpenApiDocument(), title: 'Auth Service API' }));

  app.use('/api/v1/users', createUserRouter(deps.userService, deps.verifier));
  app.use('/api/v1/sessions', createSessionRouter(deps.sessionService, deps.verifier));
  app.use('/api/v1/tokens', createTokenRouter(deps.sessionService));

  app.use(notFoundHandler());
  app.use(createErrorHandler(deps.logger));

  return app;
}

export { buildApp };

export type { AppDependencies };
