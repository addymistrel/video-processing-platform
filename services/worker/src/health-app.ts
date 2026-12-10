import type { HealthCheck } from '@platform/http';
import { createHealthRouter } from '@platform/http';
import type { Logger } from '@platform/logger';
import type { Express } from 'express';
import express from 'express';

interface HealthAppOptions {
  readonly logger: Logger;
  readonly checks: Readonly<Record<string, HealthCheck>>;
  readonly isShuttingDown: () => boolean;
}

function buildHealthApp(options: HealthAppOptions): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(createHealthRouter(options));

  return app;
}

export { buildHealthApp };

export type { HealthAppOptions };
