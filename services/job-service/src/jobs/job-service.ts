import type { AuthenticatedUser } from '@platform/auth';
import type { Job, JobPage, JobRetry, JobStats, ListJobsQuery } from '@platform/contracts';
import { ConflictError, NotFoundError } from '@platform/errors';
import type { Logger } from '@platform/logger';

import type { JobQueue } from './job-queue.js';
import type { JobRepository, JobRow } from './job-repository.js';

interface JobServiceDeps {
  readonly jobs: JobRepository;
  readonly queue: JobQueue;
  readonly logger: Logger;
}

function isoOrNull(date: Date | null): string | null {
  return date ? date.toISOString() : null;
}

function toJob({ job, video }: JobRow): Job {
  return {
    id: job.id,
    videoId: job.videoId,
    videoTitle: video.title,
    type: job.type,
    status: job.status,
    progress: job.progress,
    attempts: job.attempts,
    lastError: job.lastError,
    startedAt: isoOrNull(job.startedAt),
    finishedAt: isoOrNull(job.finishedAt),
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
  };
}

class JobService {
  public constructor(private readonly deps: JobServiceDeps) {}

  public async list(query: ListJobsQuery): Promise<JobPage> {
    const { items, total } = await this.deps.jobs.list(query);

    return { items: items.map(toJob), page: query.page, limit: query.limit, total };
  }

  public async get(user: AuthenticatedUser, id: string): Promise<Job> {
    return toJob(await this.accessible(user, id));
  }

  public async retry(user: AuthenticatedUser, id: string): Promise<JobRetry> {
    const row = await this.accessible(user, id);

    if (row.job.status !== 'DEAD') {
      throw new ConflictError({
        message: `Only dead jobs can be retried; this job is ${row.job.status}`,
      });
    }

    if (!(await this.deps.jobs.markRetrying(id))) {
      throw new ConflictError({ message: 'The job changed in the meantime; reload and try again' });
    }

    const source = await this.enqueue(row);
    const updated = await this.deps.jobs.findById(id);

    this.deps.logger.info({ jobId: id, videoId: row.job.videoId, source }, 'job retried');

    return { job: toJob(updated ?? row), source };
  }

  public async stats(): Promise<JobStats> {
    const [tables, queue] = await Promise.all([this.deps.jobs.stats(), this.deps.queue.stats()]);

    return { ...tables, queue };
  }

  private async enqueue({ job, video }: JobRow): Promise<JobRetry['source']> {
    try {
      if ((await this.deps.queue.requeueDead(job.id)) > 0) {
        return 'dead-letter-queue';
      }

      await this.deps.queue.publish({
        jobId: job.id,
        videoId: job.videoId,
        jobType: job.type,
        objectKey: video.originalKey,
      });

      return 'new-message';
    } catch (error) {
      await this.deps.jobs.restoreDead(job.id, job.lastError ?? 'Retry could not be queued');
      throw error;
    }
  }

  private async accessible(user: AuthenticatedUser, id: string): Promise<JobRow> {
    const row = await this.deps.jobs.findById(id);

    if (!row || (user.role !== 'admin' && row.video.ownerId !== user.id)) {
      throw new NotFoundError({ message: 'Job not found' });
    }

    return row;
  }
}

export { JobService };

export type { JobServiceDeps };
