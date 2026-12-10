import type { JobPage, JobRetry, JobStats } from '@platform/contracts';

import { request } from './http-client';

function listJobs(query: URLSearchParams, signal?: AbortSignal): Promise<JobPage> {
  const search = query.toString();

  return request<JobPage>(`/api/v1/jobs${search ? `?${search}` : ''}`, { signal });
}

function getJobStats(signal?: AbortSignal): Promise<JobStats> {
  return request<JobStats>('/api/v1/job-stats', { signal });
}

function retryJob(jobId: string): Promise<JobRetry> {
  return request<JobRetry>(`/api/v1/jobs/${encodeURIComponent(jobId)}/retries`, {
    method: 'POST',
  });
}

export { getJobStats, listJobs, retryJob };
