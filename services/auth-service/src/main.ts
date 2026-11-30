import { loadConfigOrExit } from '@platform/config';
import { createDatabase } from '@platform/db';
import { installProcessErrorHandlers, setupGracefulShutdown } from '@platform/http';
import type { ShutdownController } from '@platform/http';
import { createLogger } from '@platform/logger';

import { buildApp } from './app.js';
import { createServices } from './compose.js';
import { authServiceEnvSchema } from './config.js';

async function main(): Promise<void> {
  const config = loadConfigOrExit(authServiceEnvSchema);
  const logger = createLogger({ service: 'auth-service', level: config.LOG_LEVEL });

  installProcessErrorHandlers(logger);

  const database = createDatabase({
    connectionString: config.DATABASE_URL,
    poolMax: config.DATABASE_POOL_MAX,
  });
  const services = await createServices(config, database.db, logger);
  const lifecycle: { controller?: ShutdownController } = {};

  const app = buildApp({
    ...services,
    logger,
    trustProxyHops: config.TRUST_PROXY_HOPS,
    checks: { database: database.ping },
    isShuttingDown: () => lifecycle.controller?.isShuttingDown() ?? false,
  });

  const server = app.listen(config.PORT, () => {
    logger.info({ port: config.PORT }, 'auth-service listening');
  });

  lifecycle.controller = setupGracefulShutdown({
    server,
    logger,
    cleanups: [database.close],
    timeoutMs: config.SHUTDOWN_TIMEOUT_MS,
    drainDelayMs: config.SHUTDOWN_DRAIN_MS,
  });
}

main().catch((error: unknown) => {
  process.stderr.write(`auth-service failed to start: ${String(error)}\n`);
  process.exit(1);
});
