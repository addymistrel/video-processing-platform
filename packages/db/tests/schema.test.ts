import { JOB_STATUSES, JOB_TYPES, RENDITIONS, VIDEO_STATUSES } from '@platform/contracts';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import {
  jobStatusEnum,
  jobTypeEnum,
  processingJobs,
  renditionEnum,
  videoRenditions,
  videos,
  videoStatusEnum,
} from '../src/index.js';

describe('database enums', () => {
  it('mirror the contracts enums', () => {
    expect(videoStatusEnum.enumValues).toEqual(VIDEO_STATUSES);
    expect(jobStatusEnum.enumValues).toEqual(JOB_STATUSES);
    expect(jobTypeEnum.enumValues).toEqual(JOB_TYPES);
    expect(renditionEnum.enumValues).toEqual(RENDITIONS);
  });

  it('only allow the 1080p, 720p and 480p renditions', () => {
    expect(renditionEnum.enumValues).toEqual(['1080p', '720p', '480p']);
  });
});

describe('database tables', () => {
  it('names the tables in snake_case', () => {
    expect(getTableConfig(videos).name).toBe('videos');
    expect(getTableConfig(processingJobs).name).toBe('processing_jobs');
    expect(getTableConfig(videoRenditions).name).toBe('video_renditions');
  });

  it('enforces one job per video and job type for idempotent processing', () => {
    const { uniqueConstraints } = getTableConfig(processingJobs);

    expect(uniqueConstraints.map((constraint) => constraint.name)).toContain(
      'processing_jobs_video_type_uq',
    );
  });

  it('enforces one row per video and rendition', () => {
    const { uniqueConstraints } = getTableConfig(videoRenditions);

    expect(uniqueConstraints.map((constraint) => constraint.name)).toContain(
      'video_renditions_video_rendition_uq',
    );
  });

  it('cascades child rows when a video is deleted', () => {
    const jobForeignKeys = getTableConfig(processingJobs).foreignKeys;
    const renditionForeignKeys = getTableConfig(videoRenditions).foreignKeys;

    expect(jobForeignKeys[0]?.onDelete).toBe('cascade');
    expect(renditionForeignKeys[0]?.onDelete).toBe('cascade');
  });
});
