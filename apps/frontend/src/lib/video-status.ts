import type { VideoDetails, VideoStatus } from '@platform/contracts';

const SETTLED: ReadonlySet<VideoStatus> = new Set(['READY', 'FAILED']);

function isSettled(status: VideoStatus): boolean {
  return SETTLED.has(status);
}

function overallProgress(video: Pick<VideoDetails, 'status' | 'jobs'>): number {
  if (video.status === 'READY') {
    return 100;
  }

  if (video.jobs.length === 0) {
    return 0;
  }

  return Math.round(video.jobs.reduce((sum, job) => sum + job.progress, 0) / video.jobs.length);
}

function describeStatus(status: VideoStatus): string {
  const descriptions: Record<VideoStatus, string> = {
    UPLOADING: 'Moving the file to storage',
    UPLOADED: 'Stored, waiting for the queue',
    QUEUED: 'Waiting for a worker',
    PROCESSING: 'Processing',
    READY: 'Ready to watch',
    FAILED: 'Processing failed',
  };

  return descriptions[status];
}

export { describeStatus, isSettled, overallProgress };
