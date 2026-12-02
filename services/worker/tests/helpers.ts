import { randomUUID } from 'node:crypto';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { JobType, ProcessVideoJob } from '@platform/contracts';
import type { ProcessingJob, Video } from '@platform/db';
import { createLogger } from '@platform/logger';

import { JobRunner } from '../src/pipeline/job-runner.js';
import type { StepHandler } from '../src/pipeline/step.js';
import type { NextStepInput } from '../src/pipeline/step-publisher.js';
import { createHlsStep } from '../src/pipeline/steps/hls-step.js';
import { createProbeStep } from '../src/pipeline/steps/probe-step.js';
import { createThumbnailStep } from '../src/pipeline/steps/thumbnail-step.js';
import { createTranscodeStep } from '../src/pipeline/steps/transcode-step.js';
import type { FakeStorage, FakeTools } from './fakes.js';
import {
  createFakeStorage,
  createFakeTools,
  InMemoryJobs,
  InMemoryRenditions,
  InMemoryVideos,
  MEDIA_INFO,
} from './fakes.js';

interface RunnerContext extends FakeStorage {
  readonly runner: JobRunner;
  readonly jobs: InMemoryJobs;
  readonly videos: InMemoryVideos;
  readonly renditions: InMemoryRenditions;
  readonly tools: FakeTools;
  readonly published: NextStepInput[];
  readonly workDirs: () => string[];
}

interface HandlerDependencies {
  readonly tools: FakeTools;
  readonly videos: InMemoryVideos;
  readonly renditions: InMemoryRenditions;
  readonly fake: FakeStorage;
}

function createHandlers(deps: HandlerDependencies): Map<JobType, StepHandler> {
  const shared = { ...deps, storage: deps.fake.storage };

  return new Map<JobType, StepHandler>([
    ['PROBE', createProbeStep(shared)],
    ['THUMBNAIL', createThumbnailStep({ ...shared, width: 320 })],
    ['TRANSCODE', createTranscodeStep(shared)],
    ['HLS', createHlsStep({ ...shared, sourceUrlTtlSeconds: 60 })],
  ]);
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

function createRunnerContext(onlySteps?: readonly JobType[]): RunnerContext {
  const jobs = new InMemoryJobs();
  const videos = new InMemoryVideos();
  const renditions = new InMemoryRenditions();
  const fake = createFakeStorage();
  const tools = createFakeTools();
  const published: NextStepInput[] = [];
  const workRoot = mkdtempSync(join(tmpdir(), 'worker-test-'));
  const handlers = createHandlers({ tools, videos, renditions, fake });

  for (const type of handlers.keys()) {
    if (onlySteps && !onlySteps.includes(type)) {
      handlers.delete(type);
    }
  }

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
  const workDirs = (): string[] => readdirSync(workRoot);

  return { runner, jobs, videos, renditions, tools, published, ...fake, workDirs };
}

export { createRunnerContext, jobMessage, MEDIA_INFO };

export type { RunnerContext };
