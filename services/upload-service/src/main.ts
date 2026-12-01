import { loadConfigOrExit } from '@platform/config';
import type { DatabaseHandle } from '@platform/db';
import { createDatabase } from '@platform/db';
import type { ShutdownController } from '@platform/http';
import { installProcessErrorHandlers, setupGracefulShutdown } from '@platform/http';
import { createLogger } from '@platform/logger';

import type { AppDependencies } from './app.js';
import { buildApp } from './app.js';
import type { Services } from './compose.js';
import { createServices } from './compose.js';
import type { UploadServiceConfig } from './config.js';
import { uploadServiceEnvSchema } from './config.js';

function receiveOptions(config: UploadServiceConfig): AppDependencies['receive'] {
  return {
    tempDir: config.UPLOAD_TEMP_DIR,
    maxFiles: config.UPLOAD_MAX_FILES,
    maxFileBytes: config.UPLOAD_MAX_BYTES,
    chunkThresholdBytes: config.UPLOAD_CHUNK_THRESHOLD_BYTES,
  };
}

function shutdownSteps(services: Services, database: DatabaseHandle): (() => Promise<void>)[] {
  return [
    () => services.uploadService.drain(),
    async () => services.pool.close(),
    services.rabbit.close,
    database.close,
    async () => services.storage.close(),
  ];
}

async function main(): Promise<void> {
  const config = loadConfigOrExit(uploadServiceEnvSchema);
  const logger = createLogger({ service: 'upload-service', level: config.LOG_LEVEL });

  installProcessErrorHandlers(logger);

  const database = createDatabase({
    connectionString: config.DATABASE_URL,
    poolMax: config.DATABASE_POOL_MAX,
  });
  const services = await createServices(config, database.db, logger);
  const { storage, rabbit, pool } = services;
  const lifecycle: { controller?: ShutdownController } = {};
  const app = buildApp({
    ...services,
    logger,
    receive: receiveOptions(config),
    trustProxyHops: config.TRUST_PROXY_HOPS,
    checks: { database: database.ping, storage: storage.ping, rabbitmq: rabbit.ping },
    isShuttingDown: () => lifecycle.controller?.isShuttingDown() ?? false,
  });
  const server = app.listen(config.PORT, () => {
    logger.info({ port: config.PORT, workers: pool.stats() }, 'upload-service listening');
  });

  lifecycle.controller = setupGracefulShutdown({
    server,
    logger,
    cleanups: shutdownSteps(services, database),
    timeoutMs: config.SHUTDOWN_TIMEOUT_MS,
    drainDelayMs: config.SHUTDOWN_DRAIN_MS,
  });
}

main().catch((error: unknown) => {
  process.stderr.write(`upload-service failed to start: ${String(error)}\n`);
  process.exit(1);
});
