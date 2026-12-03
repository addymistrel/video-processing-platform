import { createJwtVerifier } from '@platform/auth';
import type { JwtVerifier } from '@platform/auth';
import { loadConfigOrExit } from '@platform/config';
import { createDatabase } from '@platform/db';
import type { ShutdownController } from '@platform/http';
import { installProcessErrorHandlers, setupGracefulShutdown } from '@platform/http';
import type { Logger } from '@platform/logger';
import { createLogger } from '@platform/logger';
import { connectRabbit } from '@platform/messaging';
import type { RabbitConnection } from '@platform/messaging';

import { buildApp } from './app.js';
import type { JobServiceConfig } from './config.js';
import { jobServiceEnvSchema } from './config.js';
import { createJobQueue } from './jobs/job-queue.js';
import { DrizzleJobRepository } from './jobs/job-repository.js';
import { JobService } from './jobs/job-service.js';

function connectBroker(config: JobServiceConfig, logger: Logger): Promise<RabbitConnection> {
  return connectRabbit({
    url: config.RABBITMQ_URL,
    retryDelayMs: config.RABBITMQ_RETRY_DELAY_MS,
    onUnexpectedClose: (error) => {
      logger.fatal({ err: error }, 'rabbitmq connection lost');
      process.exit(1);
    },
  });
}

function createVerifier(config: JobServiceConfig): JwtVerifier {
  return createJwtVerifier({
    jwksUrl: config.JWKS_URL,
    issuer: config.JWT_ISSUER,
    audience: config.JWT_AUDIENCE,
  });
}

async function main(): Promise<void> {
  const config = loadConfigOrExit(jobServiceEnvSchema);
  const logger = createLogger({ service: 'job-service', level: config.LOG_LEVEL });

  installProcessErrorHandlers(logger);

  const database = createDatabase({
    connectionString: config.DATABASE_URL,
    poolMax: config.DATABASE_POOL_MAX,
  });
  const rabbit = await connectBroker(config, logger);
  const lifecycle: { controller?: ShutdownController } = {};
  const app = buildApp({
    logger,
    jobService: new JobService({
      jobs: new DrizzleJobRepository(database.db),
      queue: createJobQueue(rabbit),
      logger,
    }),
    verifier: createVerifier(config),
    trustProxyHops: config.TRUST_PROXY_HOPS,
    checks: { database: database.ping, rabbitmq: rabbit.ping },
    isShuttingDown: () => lifecycle.controller?.isShuttingDown() ?? false,
  });
  const server = app.listen(config.PORT, () => {
    logger.info({ port: config.PORT }, 'job-service listening');
  });

  lifecycle.controller = setupGracefulShutdown({
    server,
    logger,
    cleanups: [rabbit.close, database.close],
    timeoutMs: config.SHUTDOWN_TIMEOUT_MS,
    drainDelayMs: config.SHUTDOWN_DRAIN_MS,
  });
}

main().catch((error: unknown) => {
  process.stderr.write(`job-service failed to start: ${String(error)}\n`);
  process.exit(1);
});
