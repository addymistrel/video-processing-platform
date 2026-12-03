import { createJwtVerifier } from '@platform/auth';
import type { JwtVerifier } from '@platform/auth';
import type { Database } from '@platform/db';
import type { Logger } from '@platform/logger';
import { createStorage, storageConfigFromEnv } from '@platform/storage';
import type { Storage } from '@platform/storage';

import type { VideoServiceConfig } from './config.js';
import { DrizzleStatsRepository } from './stats/stats-repository.js';
import type { StatsRepository } from './stats/stats-repository.js';
import { DrizzleVideoRepository } from './videos/video-repository.js';
import { VideoService } from './videos/video-service.js';

interface Services {
  readonly storage: Storage;
  readonly verifier: JwtVerifier;
  readonly videoService: VideoService;
  readonly stats: StatsRepository;
}

function createServices(config: VideoServiceConfig, db: Database, logger: Logger): Services {
  const storage = createStorage(storageConfigFromEnv(config));
  const verifier = createJwtVerifier({
    jwksUrl: config.JWKS_URL,
    issuer: config.JWT_ISSUER,
    audience: config.JWT_AUDIENCE,
  });
  const videoService = new VideoService({
    videos: new DrizzleVideoRepository(db),
    storage,
    logger,
    downloadUrlTtlSeconds: config.VIDEO_DOWNLOAD_URL_TTL_SECONDS,
  });

  return { storage, verifier, videoService, stats: new DrizzleStatsRepository(db) };
}

export { createServices };

export type { Services };
