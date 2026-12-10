import { loadConfigOrExit } from '@platform/config';
import type { DatabaseHandle } from '@platform/db';
import { createDatabase } from '@platform/db';
import type { ShutdownController } from '@platform/http';
import { installProcessErrorHandlers, setupGracefulShutdown } from '@platform/http';
import type { Logger } from '@platform/logger';
import { createLogger } from '@platform/logger';
import type { JobConsumer } from '@platform/messaging';
import { consumeJobs } from '@platform/messaging';

import type { Services } from './compose.js';
import { createServices } from './compose.js';
import type { WorkerConfig } from './config.js';
import { workerServiceEnvSchema } from './config.js';
import { buildHealthApp } from './health-app.js';

function startConsumer(
  services: Services,
  config: WorkerConfig,
  logger: Logger,
): Promise<JobConsumer> {
  const { runner } = services;

  return consumeJobs(services.rabbit, {
    prefetch: config.RABBITMQ_PREFETCH,
    maxAttempts: config.RABBITMQ_MAX_ATTEMPTS,
    handler: runner.handle,
    onRetry: runner.onRetry,
    onDead: runner.onDead,
    logger,
  });
}

function shutdownSteps(
  consumer: JobConsumer,
  services: Services,
  database: DatabaseHandle,
): (() => Promise<void>)[] {
  return [
    consumer.stop,
    services.rabbit.close,
    database.close,
    async () => services.storage.close(),
  ];
}

async function main(): Promise<void> {
  const config = loadConfigOrExit(workerServiceEnvSchema);
  const logger = createLogger({ service: 'worker', level: config.LOG_LEVEL });

  installProcessErrorHandlers(logger);

  const database = createDatabase({
    connectionString: config.DATABASE_URL,
    poolMax: config.DATABASE_POOL_MAX,
  });
  const services = await createServices(config, database.db, logger);
  const lifecycle: { controller?: ShutdownController } = {};
  const app = buildHealthApp({
    logger,
    checks: {
      database: database.ping,
      storage: services.storage.ping,
      rabbitmq: services.rabbit.ping,
    },
    isShuttingDown: () => lifecycle.controller?.isShuttingDown() ?? false,
  });
  const server = app.listen(config.PORT);
  const consumer = await startConsumer(services, config, logger);

  logger.info({ port: config.PORT, prefetch: config.RABBITMQ_PREFETCH }, 'worker consuming jobs');
  lifecycle.controller = setupGracefulShutdown({
    server,
    logger,
    cleanups: shutdownSteps(consumer, services, database),
    timeoutMs: config.SHUTDOWN_TIMEOUT_MS,
    drainDelayMs: config.SHUTDOWN_DRAIN_MS,
  });
}

main().catch((error: unknown) => {
  process.stderr.write(`worker failed to start: ${String(error)}\n`);
  process.exit(1);
});
