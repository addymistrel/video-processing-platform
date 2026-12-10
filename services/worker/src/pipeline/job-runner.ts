import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';

import type { JobType, ProcessVideoJob } from '@platform/contracts';
import type { Video } from '@platform/db';
import type { Logger } from '@platform/logger';
import { NonRetryableJobError } from '@platform/messaging';
import type { Storage } from '@platform/storage';

import type { JobRepository } from './job-repository.js';
import { nextJobType } from './pipeline.js';
import { createProgressReporter } from './progress-reporter.js';
import type { StepPublisher } from './step-publisher.js';
import type { StepHandlers } from './step.js';
import type { VideoRepository } from './video-repository.js';

interface JobRunnerDependencies {
  readonly jobs: JobRepository;
  readonly videos: VideoRepository;
  readonly storage: Storage;
  readonly publisher: StepPublisher;
  readonly handlers: StepHandlers;
  readonly logger: Logger;
  readonly workRoot: string;
  readonly sourceUrlTtlSeconds: number;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

class JobRunner {
  private readonly available: ReadonlySet<JobType>;

  public constructor(private readonly deps: JobRunnerDependencies) {
    this.available = new Set(deps.handlers.keys());
  }

  public readonly handle = async (job: ProcessVideoJob): Promise<void> => {
    const { jobId, videoId, jobType } = job.payload;
    const log = this.deps.logger.child({ jobId, videoId, jobType, traceId: job.traceId });
    const claimed = await this.deps.jobs.claim(jobId);
    const video = claimed ? await this.deps.videos.findById(videoId) : null;

    if (!video) {
      log.info('job skipped: already done or video deleted');
      return;
    }

    log.info({ attempt: job.attempt }, 'job started');
    await this.deps.videos.markProcessing(videoId);
    await this.runStep(jobType, jobId, video);
    await this.advance(job);
    await this.deps.jobs.succeed(jobId);
    log.info('job succeeded');
  };

  public readonly onRetry = async (job: ProcessVideoJob, error: unknown): Promise<void> => {
    await this.deps.jobs.fail(job.payload.jobId, 'FAILED', describe(error));
  };

  public readonly onDead = async (job: ProcessVideoJob, error: unknown): Promise<void> => {
    await this.deps.jobs.fail(job.payload.jobId, 'DEAD', describe(error));
    await this.deps.videos.markFailed(job.payload.videoId);
    this.deps.logger.error({ jobId: job.payload.jobId, err: describe(error) }, 'job dead-lettered');
  };

  private async runStep(jobType: JobType, jobId: string, video: Video): Promise<void> {
    const handler = this.deps.handlers.get(jobType);

    if (!handler) {
      throw new NonRetryableJobError(`No handler for ${jobType} jobs`);
    }

    const sourceUrl = await this.sourceUrl(video);
    const workDir = await this.createWorkDir(jobType);

    try {
      await handler({
        video,
        sourceUrl,
        workDir,
        reportProgress: createProgressReporter(this.deps.jobs, jobId),
      });
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  }

  private async sourceUrl(video: Video): Promise<string> {
    const { storage } = this.deps;
    const original = await storage.headObject(storage.buckets.originals, video.originalKey);

    if (!original) {
      throw new NonRetryableJobError('Original file is missing from storage');
    }

    return storage.presignGetUrl({
      bucket: storage.buckets.originals,
      key: video.originalKey,
      expiresInSeconds: this.deps.sourceUrlTtlSeconds,
    });
  }

  private async createWorkDir(jobType: JobType): Promise<string> {
    await mkdir(this.deps.workRoot, { recursive: true });

    return mkdtemp(join(this.deps.workRoot, `${jobType.toLowerCase()}-`));
  }

  private async advance(job: ProcessVideoJob): Promise<void> {
    const { videoId, jobType, objectKey } = job.payload;
    const next = nextJobType(jobType, this.available);

    if (!next) {
      await this.deps.videos.markReady(videoId);
      return;
    }

    const nextJob = await this.deps.jobs.findByType(videoId, next);

    if (!nextJob) {
      throw new NonRetryableJobError(`Video has no ${next} job`);
    }

    await this.deps.publisher.publishStep({
      traceId: job.traceId,
      jobId: nextJob.id,
      videoId,
      jobType: next,
      objectKey,
    });
  }
}

export { JobRunner };

export type { JobRunnerDependencies };
