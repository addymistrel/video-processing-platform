import type { JobStats, VideoStats } from '@platform/contracts';
import { describe, expect, it } from 'vitest';

import {
  storageUsed,
  summarizeJobs,
  videosInFlight,
  videoStatusShares,
} from '../src/lib/dashboard';
import { formatElapsed } from '../src/lib/format';
import { toJobQuery } from '../src/lib/jobs';

const VIDEO_STATS: VideoStats = {
  totalVideos: 10,
  byStatus: { UPLOADING: 1, UPLOADED: 0, QUEUED: 2, PROCESSING: 1, READY: 5, FAILED: 1 },
  originalBytes: 1000,
  renditionBytes: 500,
  totalViews: 7,
  totalDownloads: 3,
  averageProcessingSeconds: 42,
  totalDurationSeconds: 600,
};

const JOB_STATS: JobStats = {
  byStatus: { PENDING: 4, RUNNING: 2, SUCCEEDED: 30, FAILED: 1, DEAD: 3 },
  byType: [],
  queue: { pending: 4, retrying: 1, dead: 3, consumers: 2 },
};

describe('dashboard summaries', () => {
  it('splits videos by status in a fixed order with shares', () => {
    const shares = videoStatusShares(VIDEO_STATS);

    expect(shares.map((row) => row.status)).toEqual([
      'UPLOADING',
      'UPLOADED',
      'QUEUED',
      'PROCESSING',
      'READY',
      'FAILED',
    ]);
    expect(shares.find((row) => row.status === 'READY')?.share).toBe(0.5);
  });

  it('has zero shares when there are no videos', () => {
    const empty = { ...VIDEO_STATS, totalVideos: 0, byStatus: {} } as VideoStats;

    expect(videoStatusShares(empty).every((row) => row.count === 0 && row.share === 0)).toBe(true);
  });

  it('counts uploads still in progress and total storage', () => {
    expect(videosInFlight(VIDEO_STATS)).toBe(4);
    expect(storageUsed(VIDEO_STATS)).toBe(1500);
  });

  it('summarizes running, not started, retrying and dead jobs', () => {
    expect(summarizeJobs(JOB_STATS)).toEqual({ running: 2, notStarted: 4, retrying: 1, dead: 3 });
  });
});

describe('toJobQuery', () => {
  it('keeps valid filters and adds paging', () => {
    const query = toJobQuery(new URLSearchParams('status=DEAD&type=HLS&page=2'));

    expect(query.toString()).toBe('status=DEAD&type=HLS&page=2&limit=15');
  });

  it('drops unknown values', () => {
    const query = toJobQuery(new URLSearchParams('status=BROKEN&type=x&page=-1'));

    expect(query.toString()).toBe('page=1&limit=15');
  });
});

describe('formatElapsed', () => {
  it('formats seconds and minutes', () => {
    expect(formatElapsed(null)).toBe('—');
    expect(formatElapsed(4.25)).toBe('4.3 s');
    expect(formatElapsed(42)).toBe('42 s');
    expect(formatElapsed(125)).toBe('2 min 5 s');
  });
});
