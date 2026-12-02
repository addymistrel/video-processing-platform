import type { JobType } from '@platform/contracts';
import type { ProcessingJob, Video } from '@platform/db';
import { NonRetryableJobError } from '@platform/messaging';
import { describe, expect, it } from 'vitest';

import { nextJobType } from '../src/pipeline/pipeline.js';
import { createProgressReporter } from '../src/pipeline/progress-reporter.js';
import type { RunnerContext } from './helpers.js';
import { createRunnerContext, jobMessage, MEDIA_INFO } from './helpers.js';

interface SeededVideo {
  readonly video: Video;
  readonly seeded: Record<JobType, ProcessingJob>;
}

function setup(): RunnerContext & SeededVideo {
  const context = createRunnerContext();
  const video = context.videos.add();
  const jobs = context.jobs.seed(video.id);

  return { ...context, video, seeded: jobs };
}

describe('pipeline order', () => {
  it('moves to the next step that has a handler, or ends', () => {
    const all = new Set(['PROBE', 'THUMBNAIL', 'TRANSCODE', 'HLS'] as const);
    const core = new Set(['PROBE', 'THUMBNAIL'] as const);

    expect(nextJobType('PROBE', all)).toBe('THUMBNAIL');
    expect(nextJobType('THUMBNAIL', all)).toBe('TRANSCODE');
    expect(nextJobType('THUMBNAIL', core)).toBeNull();
    expect(nextJobType('HLS', all)).toBeNull();
  });
});

describe('JobRunner', () => {
  it('probes the original, saves metadata and queues the thumbnail job', async () => {
    const { runner, jobs, videos, tools, published, video, seeded, workDirs } = setup();

    await runner.handle(jobMessage(seeded.PROBE, video));

    expect(tools.sources).toEqual([`http://storage/originals/${video.originalKey}`]);
    expect(videos.rows.get(video.id)).toMatchObject({ ...MEDIA_INFO, status: 'PROCESSING' });
    expect(jobs.rows.get(seeded.PROBE.id)).toMatchObject({ status: 'SUCCEEDED', attempts: 1 });
    expect(published).toEqual([
      expect.objectContaining({
        jobId: seeded.THUMBNAIL.id,
        jobType: 'THUMBNAIL',
        traceId: 'trace-1',
      }),
    ]);
    expect(workDirs()).toEqual([]);
  });

  it('uploads the thumbnail and queues the transcode job', async () => {
    const { runner, jobs, videos, uploads, published, video, seeded } = setup();

    await runner.handle(jobMessage(seeded.THUMBNAIL, video));

    expect(uploads.get(`thumbnails/${video.id}/thumbnail.jpg`)).toBe('image/jpeg:jpeg');
    expect(videos.rows.get(video.id)?.thumbnailKey).toBe(`${video.id}/thumbnail.jpg`);
    expect(jobs.rows.get(seeded.THUMBNAIL.id)?.status).toBe('SUCCEEDED');
    expect(jobs.progress).toContain(50);
    expect(published.map((step) => step.jobType)).toEqual(['TRANSCODE']);
  });

  it('marks the video READY after the last registered step', async () => {
    const context = createRunnerContext(['PROBE', 'THUMBNAIL']);
    const video = context.videos.add();
    const seeded = context.jobs.seed(video.id);

    await context.runner.handle(jobMessage(seeded.THUMBNAIL, video));

    expect(context.videos.rows.get(video.id)?.status).toBe('READY');
    expect(context.published).toEqual([]);
  });

  it('skips a job that already succeeded (redelivered message)', async () => {
    const { runner, tools, published, video, seeded } = setup();

    await runner.handle(jobMessage(seeded.PROBE, video));
    await runner.handle(jobMessage(seeded.PROBE, video));

    expect(tools.sources).toHaveLength(1);
    expect(published).toHaveLength(1);
  });

  it('fails without retries when the original is missing', async () => {
    const { runner, missing, video, seeded, workDirs } = setup();

    missing.add(video.originalKey);

    await expect(runner.handle(jobMessage(seeded.PROBE, video))).rejects.toBeInstanceOf(
      NonRetryableJobError,
    );
    expect(workDirs()).toEqual([]);
  });

  it('rejects job types that have no handler as non-retryable', async () => {
    const context = createRunnerContext(['PROBE']);
    const video = context.videos.add();
    const seeded = context.jobs.seed(video.id);

    await expect(context.runner.handle(jobMessage(seeded.TRANSCODE, video))).rejects.toBeInstanceOf(
      NonRetryableJobError,
    );
  });

  it('records retries on the job and marks the video FAILED once dead-lettered', async () => {
    const { runner, jobs, videos, video, seeded } = setup();
    const message = jobMessage(seeded.PROBE, video);

    await runner.onRetry(message, new Error('network blip'));
    expect(jobs.rows.get(seeded.PROBE.id)).toMatchObject({
      status: 'FAILED',
      lastError: 'network blip',
    });

    await runner.onDead(message, new Error('still broken'));
    expect(jobs.rows.get(seeded.PROBE.id)?.status).toBe('DEAD');
    expect(videos.rows.get(video.id)?.status).toBe('FAILED');
  });
});

describe('progress reporter', () => {
  it('only writes when progress moved by 5% or reached 100%', async () => {
    const { jobs } = createRunnerContext();
    const report = createProgressReporter(jobs, 'job-1');

    for (const percent of [1, 3, 5, 7, 12, 99, 100, 130]) {
      await report(percent);
    }

    expect(jobs.progress).toEqual([5, 12, 99, 100]);
  });
});
