import type { JobStatus, JobType } from '@platform/contracts';

import { currentPage } from './video-filters';

const JOB_PAGE_SIZE = 15;

const JOB_STATUSES: readonly JobStatus[] = ['PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'DEAD'];

const JOB_TYPES: readonly JobType[] = ['PROBE', 'THUMBNAIL', 'TRANSCODE', 'HLS'];

const STEP_LABELS: Readonly<Record<JobType, string>> = {
  PROBE: 'Read metadata',
  THUMBNAIL: 'Create thumbnail',
  TRANSCODE: 'Transcode renditions',
  HLS: 'Package for streaming',
};

function isJobStatus(value: string | null): value is JobStatus {
  return JOB_STATUSES.some((status) => status === value);
}

function isJobType(value: string | null): value is JobType {
  return JOB_TYPES.some((type) => type === value);
}

function toJobQuery(params: URLSearchParams): URLSearchParams {
  const status = params.get('status');
  const type = params.get('type');
  const query = new URLSearchParams();

  if (isJobStatus(status)) {
    query.set('status', status);
  }

  if (isJobType(type)) {
    query.set('type', type);
  }

  query.set('page', String(currentPage(params)));
  query.set('limit', String(JOB_PAGE_SIZE));

  return query;
}

export { JOB_PAGE_SIZE, JOB_STATUSES, JOB_TYPES, STEP_LABELS, toJobQuery };
