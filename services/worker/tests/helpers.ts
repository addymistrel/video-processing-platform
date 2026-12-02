import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { JOB_TYPES } from '@platform/contracts';
import type { JobType, ProcessVideoJob } from '@platform/contracts';
import type { ProcessingJob, Video } from '@platform/db';
import { createLogger } from '@platform/logger';
import type { Storage } from '@platform/storage';

import type { MediaTools } from '../src/media/media-tools.js';
import type { MediaInfo } from '../src/media/probe-output.js';
import type { FailedJobStatus, JobRepository } from '../src/pipeline/job-repository.js';
import { JobRunner } from '../src/pipeline/job-runner.js';
import type { StepHandler } from '../src/pipeline/step.js';
import type { NextStepInput } from '../src/pipeline/step-publisher.js';
import { createProbeStep } from '../src/pipeline/steps/probe-step.js';
import { createThumbnailStep } from '../src/pipeline/steps/thumbnail-step.js';
import type { VideoRepository } from '../src/pipeline/video-repository.js';

const MEDIA_INFO: MediaInfo = {
  durationSeconds: 30,
  width: 1280,
  height: 720,
  videoCodec: 'h264',
  audioCodec: 'aac',
  bitrate: 2_000_000,
};

class InMemoryJobs implements JobRepository {
  public readonly rows = new Map<string, ProcessingJob>();
  public readonly progress: number[] = [];

  public seed(videoId: string): Record<JobType, ProcessingJob> {
    const entries = JOB_TYPES.map((type) => {
      const job = { id: randomUUID(), videoId, type, status: 'PENDING', attempts: 0 };

      this.rows.set(job.id, job as ProcessingJob);
      return [type, job as ProcessingJob] as const;
    });

    return Object.fromEntries(entries) as Record<JobType, ProcessingJob>;
  }

  public async claim(jobId: string): Promise<ProcessingJob | null> {
    const job = this.rows.get(jobId);

    if (!job || job.status === 'SUCCEEDED') {
      return null;
    }

    return this.update(jobId, { status: 'RUNNING', attempts: job.attempts + 1 });
  }

  public async findByType(videoId: string, type: JobType): Promise<ProcessingJob | null> {
    return [...this.rows.values()].find((j) => j.videoId === videoId && j.type === type) ?? null;
  }

  public async setProgress(_jobId: string, percent: number): Promise<void> {
    this.progress.push(percent);
  }

  public async succeed(jobId: string): Promise<void> {
    this.update(jobId, { status: 'SUCCEEDED', progress: 100 });
  }

  public async fail(jobId: string, status: FailedJobStatus, reason: string): Promise<void> {
    this.update(jobId, { status, lastError: reason });
  }

  private update(jobId: string, changes: Partial<ProcessingJob>): ProcessingJob {
    const updated = { ...this.rows.get(jobId), ...changes } as ProcessingJob;

    this.rows.set(jobId, updated);
    return updated;
  }
}

class InMemoryVideos implements VideoRepository {
  public readonly rows = new Map<string, Video>();

  public add(): Video {
    const id = randomUUID();
    const video = { id, originalKey: `${id}/clip.mp4`, status: 'QUEUED', durationSeconds: null };

    this.rows.set(id, video as Video);
    return video as Video;
  }

  public async findById(id: string): Promise<Video | null> {
    return this.rows.get(id) ?? null;
  }

  public async markProcessing(id: string): Promise<void> {
    this.patch(id, { status: 'PROCESSING' });
  }

  public async saveMediaInfo(id: string, info: MediaInfo): Promise<void> {
    this.patch(id, info);
  }

  public async saveThumbnail(id: string, thumbnailKey: string): Promise<void> {
    this.patch(id, { thumbnailKey });
  }

  public async markReady(id: string): Promise<void> {
    this.patch(id, { status: 'READY' });
  }

  public async markFailed(id: string): Promise<void> {
    this.patch(id, { status: 'FAILED' });
  }

  private patch(id: string, changes: Partial<Video>): void {
    const video = this.rows.get(id);

    if (video) {
      this.rows.set(id, { ...video, ...changes });
    }
  }
}

interface FakeStorage {
  readonly storage: Storage;
  readonly uploads: string[];
  readonly missing: Set<string>;
}

function createFakeStorage(): FakeStorage {
  const uploads: string[] = [];
  const missing = new Set<string>();
  const storage = {
    buckets: { originals: 'originals', processed: 'processed', thumbnails: 'thumbnails' },
    headObject: async (_bucket: string, key: string) =>
      missing.has(key) ? null : { sizeBytes: 10, contentType: 'video/mp4' },
    presignGetUrl: async ({ key }: { key: string }) => `http://storage/originals/${key}`,
    uploadFile: async (bucket: string, key: string, filePath: string) => {
      uploads.push(`${bucket}/${key}:${existsSync(filePath)}`);
    },
  } as unknown as Storage;

  return { storage, uploads, missing };
}

function createFakeTools(): MediaTools & { readonly sources: string[] } {
  const sources: string[] = [];

  return {
    sources,
    probe: async (source) => {
      sources.push(source);
      return MEDIA_INFO;
    },
    captureFrame: async ({ outputPath }) => {
      writeFileSync(outputPath, 'jpeg');
    },
  };
}

function jobMessage(job: ProcessingJob, video: Video, attempt = 0): ProcessVideoJob {
  return {
    type: 'video.process',
    messageId: randomUUID(),
    traceId: 'trace-1',
    occurredAt: new Date().toISOString(),
    schemaVersion: 1,
    attempt,
    payload: { jobId: job.id, videoId: video.id, jobType: job.type, objectKey: video.originalKey },
  };
}

interface RunnerContext extends FakeStorage {
  readonly runner: JobRunner;
  readonly jobs: InMemoryJobs;
  readonly videos: InMemoryVideos;
  readonly tools: ReturnType<typeof createFakeTools>;
  readonly published: NextStepInput[];
  readonly workDirs: () => string[];
}

function createRunnerContext(): RunnerContext {
  const jobs = new InMemoryJobs();
  const videos = new InMemoryVideos();
  const fake = createFakeStorage();
  const tools = createFakeTools();
  const published: NextStepInput[] = [];
  const workRoot = mkdtempSync(join(tmpdir(), 'worker-test-'));
  const handlers = new Map<JobType, StepHandler>([
    ['PROBE', createProbeStep({ tools, videos })],
    ['THUMBNAIL', createThumbnailStep({ tools, videos, storage: fake.storage, width: 320 })],
  ]);
  const runner = new JobRunner({
    jobs,
    videos,
    storage: fake.storage,
    publisher: { publishStep: async (input) => void published.push(input) },
    handlers,
    logger: createLogger({ service: 'worker-test', level: 'silent' }),
    workRoot,
    sourceUrlTtlSeconds: 60,
  });

  return { runner, jobs, videos, tools, published, ...fake, workDirs: () => readdirSync(workRoot) };
}

export { createRunnerContext, jobMessage, MEDIA_INFO };

export type { RunnerContext };
