import { createJwtVerifier } from '@platform/auth';
import type { JwtVerifier } from '@platform/auth';
import type { Database } from '@platform/db';
import type { Logger } from '@platform/logger';
import { connectRabbit } from '@platform/messaging';
import type { RabbitConnection } from '@platform/messaging';
import { createStorage, storageConfigFromEnv } from '@platform/storage';
import type { Storage } from '@platform/storage';

import type { UploadServiceConfig } from './config.js';
import { StorageTransfer } from './transfers/storage-transfer.js';
import { WorkerPool } from './transfers/worker-pool.js';
import { createJobPublisher } from './uploads/job-publisher.js';
import { UploadService } from './uploads/upload-service.js';
import { DrizzleVideoRepository } from './uploads/video-repository.js';

interface Services {
  readonly storage: Storage;
  readonly rabbit: RabbitConnection;
  readonly pool: WorkerPool;
  readonly verifier: JwtVerifier;
  readonly uploadService: UploadService;
}

function connectBroker(config: UploadServiceConfig, logger: Logger): Promise<RabbitConnection> {
  return connectRabbit({
    url: config.RABBITMQ_URL,
    retryDelayMs: config.RABBITMQ_RETRY_DELAY_MS,
    onUnexpectedClose: (error) => {
      logger.fatal({ err: error }, 'rabbitmq connection lost');
      process.exit(1);
    },
  });
}

function createPool(config: UploadServiceConfig): WorkerPool {
  return new WorkerPool({
    minWorkers: config.UPLOAD_WORKERS_MIN,
    maxWorkers: config.UPLOAD_WORKERS_MAX,
    idleTimeoutMs: config.UPLOAD_WORKER_IDLE_MS,
  });
}

async function createServices(
  config: UploadServiceConfig,
  db: Database,
  logger: Logger,
): Promise<Services> {
  const storage = createStorage(storageConfigFromEnv(config));
  const rabbit = await connectBroker(config, logger);
  const pool = createPool(config);
  const transfer = new StorageTransfer({
    storage,
    pool,
    chunkThresholdBytes: config.UPLOAD_CHUNK_THRESHOLD_BYTES,
    partSizeBytes: config.UPLOAD_PART_SIZE_BYTES,
  });
  const verifier = createJwtVerifier({
    jwksUrl: config.JWKS_URL,
    issuer: config.JWT_ISSUER,
    audience: config.JWT_AUDIENCE,
  });
  const videos = new DrizzleVideoRepository(db);
  const publisher = createJobPublisher(rabbit);

  return {
    storage,
    rabbit,
    pool,
    verifier,
    uploadService: new UploadService({ videos, transfer, publisher, logger }),
  };
}

export { createServices };

export type { Services };
