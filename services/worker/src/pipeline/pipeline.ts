import type { JobType } from '@platform/contracts';
import { JOB_TYPES } from '@platform/contracts';

function nextJobType(current: JobType, available: ReadonlySet<JobType>): JobType | null {
  const remaining = JOB_TYPES.slice(JOB_TYPES.indexOf(current) + 1);

  return remaining.find((type) => available.has(type)) ?? null;
}

export { nextJobType };
