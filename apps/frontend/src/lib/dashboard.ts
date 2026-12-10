import type { JobStats, VideoStats, VideoStatus } from '@platform/contracts';

const VIDEO_STATUS_ORDER: readonly VideoStatus[] = [
  'UPLOADING',
  'UPLOADED',
  'QUEUED',
  'PROCESSING',
  'READY',
  'FAILED',
];

const IN_FLIGHT: ReadonlySet<VideoStatus> = new Set([
  'UPLOADING',
  'UPLOADED',
  'QUEUED',
  'PROCESSING',
]);

interface StatusShare {
  readonly status: VideoStatus;
  readonly count: number;
  readonly share: number;
}

interface JobSummary {
  readonly running: number;
  readonly notStarted: number;
  readonly retrying: number;
  readonly dead: number;
}

function countOf<K extends string>(counts: Partial<Record<K, number>>, key: K): number {
  return counts[key] ?? 0;
}

function videoStatusShares(stats: VideoStats): StatusShare[] {
  const total = stats.totalVideos;

  return VIDEO_STATUS_ORDER.map((status) => {
    const count = countOf(stats.byStatus, status);

    return { status, count, share: total > 0 ? count / total : 0 };
  });
}

function videosInFlight(stats: VideoStats): number {
  return VIDEO_STATUS_ORDER.filter((status) => IN_FLIGHT.has(status)).reduce(
    (sum, status) => sum + countOf(stats.byStatus, status),
    0,
  );
}

function storageUsed(stats: VideoStats): number {
  return stats.originalBytes + stats.renditionBytes;
}

function summarizeJobs(stats: JobStats): JobSummary {
  return {
    running: countOf(stats.byStatus, 'RUNNING'),
    notStarted: countOf(stats.byStatus, 'PENDING'),
    retrying: countOf(stats.byStatus, 'FAILED'),
    dead: countOf(stats.byStatus, 'DEAD'),
  };
}

export { storageUsed, summarizeJobs, videosInFlight, videoStatusShares };

export type { JobSummary, StatusShare };
