import { loadConfigOrExit } from '@platform/config';
import { createDatabase } from '@platform/db';
import type { ShutdownController } from '@platform/http';
import { installProcessErrorHandlers, setupGracefulShutdown } from '@platform/http';
import { createLogger } from '@platform/logger';

import { buildApp } from './app.js';
import { createServices } from './compose.js';
import { videoServiceEnvSchema } from './config.js';

function main(): void {
  const config = loadConfigOrExit(videoServiceEnvSchema);
  const logger = createLogger({ service: 'video-service', level: config.LOG_LEVEL });

  installProcessErrorHandlers(logger);

  const database = createDatabase({
    connectionString: config.DATABASE_URL,
    poolMax: config.DATABASE_POOL_MAX,
  });
  const services = createServices(config, database.db, logger);
  const lifecycle: { controller?: ShutdownController } = {};
  const app = buildApp({
    ...services,
    logger,
    trustProxyHops: config.TRUST_PROXY_HOPS,
    checks: { database: database.ping, storage: services.storage.ping },
    isShuttingDown: () => lifecycle.controller?.isShuttingDown() ?? false,
  });
  const server = app.listen(config.PORT, () => {
    logger.info({ port: config.PORT }, 'video-service listening');
  });

  lifecycle.controller = setupGracefulShutdown({
    server,
    logger,
    cleanups: [database.close, async () => services.storage.close()],
    timeoutMs: config.SHUTDOWN_TIMEOUT_MS,
    drainDelayMs: config.SHUTDOWN_DRAIN_MS,
  });
}

try {
  main();
} catch (error) {
  process.stderr.write(`video-service failed to start: ${String(error)}\n`);
  process.exit(1);
}
