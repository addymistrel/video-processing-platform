import type { JobRepository } from './job-repository.js';

const MIN_PROGRESS_STEP = 5;

function createProgressReporter(
  jobs: JobRepository,
  jobId: string,
): (percent: number) => Promise<void> {
  let reported = 0;

  return async (percent) => {
    const clamped = Math.min(Math.max(percent, 0), 100);

    const moved = clamped - reported;

    if (moved <= 0 || (moved < MIN_PROGRESS_STEP && clamped < 100)) {
      return;
    }

    reported = clamped;
    await jobs.setProgress(jobId, clamped);
  };
}

export { createProgressReporter };
