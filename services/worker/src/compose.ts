import type { JobType } from '@platform/contracts';
import type { Database } from '@platform/db';
import type { Logger } from '@platform/logger';
import { connectRabbit } from '@platform/messaging';
import type { RabbitConnection } from '@platform/messaging';
import { createStorage, storageConfigFromEnv } from '@platform/storage';
import type { Storage } from '@platform/storage';

import type { WorkerConfig } from './config.js';
import { createFfmpegTools } from './media/media-tools.js';
import type { MediaTools } from './media/media-tools.js';
import { DrizzleJobRepository } from './pipeline/job-repository.js';
import { JobRunner } from './pipeline/job-runner.js';
import type { StepHandler } from './pipeline/step.js';
import { createStepPublisher } from './pipeline/step-publisher.js';
import { DrizzleRenditionRepository } from './pipeline/rendition-repository.js';
import type { RenditionRepository } from './pipeline/rendition-repository.js';
import { createHlsStep } from './pipeline/steps/hls-step.js';
import { createProbeStep } from './pipeline/steps/probe-step.js';
import { createThumbnailStep } from './pipeline/steps/thumbnail-step.js';
import { createTranscodeStep } from './pipeline/steps/transcode-step.js';
import type { VideoRepository } from './pipeline/video-repository.js';
import { DrizzleVideoRepository } from './pipeline/video-repository.js';

interface Services {
  readonly storage: Storage;
  readonly rabbit: RabbitConnection;
  readonly runner: JobRunner;
}

interface HandlerDependencies {
  readonly tools: MediaTools;
  readonly storage: Storage;
  readonly videos: VideoRepository;
  readonly renditions: RenditionRepository;
  readonly config: WorkerConfig;
}

function connectBroker(config: WorkerConfig, logger: Logger): Promise<RabbitConnection> {
  return connectRabbit({
    url: config.RABBITMQ_URL,
    retryDelayMs: config.RABBITMQ_RETRY_DELAY_MS,
    onUnexpectedClose: (error) => {
      logger.fatal({ err: error }, 'rabbitmq connection lost');
      process.exit(1);
    },
  });
}

function createTools(config: WorkerConfig): MediaTools {
  return createFfmpegTools({
    ffmpegPath: config.FFMPEG_PATH,
    ffprobePath: config.FFPROBE_PATH,
    probeTimeoutMs: config.WORKER_PROBE_TIMEOUT_MS,
    thumbnailTimeoutMs: config.WORKER_THUMBNAIL_TIMEOUT_MS,
    transcodeTimeoutMs: config.WORKER_TRANSCODE_TIMEOUT_MS,
    segmentTimeoutMs: config.WORKER_HLS_TIMEOUT_MS,
    x264Preset: config.WORKER_X264_PRESET,
  });
}

function createHandlers(deps: HandlerDependencies): Map<JobType, StepHandler> {
  return new Map<JobType, StepHandler>([
    ['PROBE', createProbeStep(deps)],
    ['THUMBNAIL', createThumbnailStep({ ...deps, width: deps.config.WORKER_THUMBNAIL_WIDTH })],
    ['TRANSCODE', createTranscodeStep(deps)],
    [
      'HLS',
      createHlsStep({ ...deps, sourceUrlTtlSeconds: deps.config.WORKER_SOURCE_URL_TTL_SECONDS }),
    ],
  ]);
}

async function createServices(
  config: WorkerConfig,
  db: Database,
  logger: Logger,
): Promise<Services> {
  const storage = createStorage(storageConfigFromEnv(config));
  const rabbit = await connectBroker(config, logger);
  const videos = new DrizzleVideoRepository(db);
  const renditions = new DrizzleRenditionRepository(db);
  const handlers = createHandlers({
    tools: createTools(config),
    storage,
    videos,
    renditions,
    config,
  });
  const runner = new JobRunner({
    jobs: new DrizzleJobRepository(db),
    videos,
    storage,
    publisher: createStepPublisher(rabbit),
    handlers,
    logger,
    workRoot: config.WORKER_TEMP_DIR,
    sourceUrlTtlSeconds: config.WORKER_SOURCE_URL_TTL_SECONDS,
  });

  return { storage, rabbit, runner };
}

export { createServices };

export type { Services };
