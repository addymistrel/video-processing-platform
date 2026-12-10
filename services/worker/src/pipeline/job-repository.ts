import type { JobType } from '@platform/contracts';
import type { Database, ProcessingJob } from '@platform/db';
import { processingJobs } from '@platform/db';
import { and, eq, ne, sql } from 'drizzle-orm';

const MAX_ERROR_LENGTH = 1000;

type FailedJobStatus = 'FAILED' | 'DEAD';

interface JobRepository {
  readonly claim: (jobId: string) => Promise<ProcessingJob | null>;
  readonly findByType: (videoId: string, type: JobType) => Promise<ProcessingJob | null>;
  readonly setProgress: (jobId: string, percent: number) => Promise<void>;
  readonly succeed: (jobId: string) => Promise<void>;
  readonly fail: (jobId: string, status: FailedJobStatus, reason: string) => Promise<void>;
}

class DrizzleJobRepository implements JobRepository {
  public constructor(private readonly db: Database) {}

  public async claim(jobId: string): Promise<ProcessingJob | null> {
    const [job] = await this.db
      .update(processingJobs)
      .set({
        status: 'RUNNING',
        attempts: sql`${processingJobs.attempts} + 1`,
        progress: 0,
        lastError: null,
        startedAt: new Date(),
        finishedAt: null,
      })
      .where(and(eq(processingJobs.id, jobId), ne(processingJobs.status, 'SUCCEEDED')))
      .returning();

    return job ?? null;
  }

  public async findByType(videoId: string, type: JobType): Promise<ProcessingJob | null> {
    const [job] = await this.db
      .select()
      .from(processingJobs)
      .where(and(eq(processingJobs.videoId, videoId), eq(processingJobs.type, type)))
      .limit(1);

    return job ?? null;
  }

  public async setProgress(jobId: string, percent: number): Promise<void> {
    await this.db
      .update(processingJobs)
      .set({ progress: Math.round(percent) })
      .where(and(eq(processingJobs.id, jobId), eq(processingJobs.status, 'RUNNING')));
  }

  public async succeed(jobId: string): Promise<void> {
    await this.db
      .update(processingJobs)
      .set({ status: 'SUCCEEDED', progress: 100, lastError: null, finishedAt: new Date() })
      .where(eq(processingJobs.id, jobId));
  }

  public async fail(jobId: string, status: FailedJobStatus, reason: string): Promise<void> {
    await this.db
      .update(processingJobs)
      .set({ status, lastError: reason.slice(0, MAX_ERROR_LENGTH), finishedAt: new Date() })
      .where(eq(processingJobs.id, jobId));
  }
}

export { DrizzleJobRepository };

export type { FailedJobStatus, JobRepository };
