import { JOB_STATUSES, JOB_TYPES } from '@platform/contracts';
import type { JobStats, JobStatus, ListJobsQuery } from '@platform/contracts';
import { processingJobs, videos } from '@platform/db';
import type { Database, ProcessingJob, Video } from '@platform/db';
import { and, count, desc, eq, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

type JobVideo = Pick<Video, 'title' | 'ownerId' | 'originalKey'>;

interface JobRow {
  readonly job: ProcessingJob;
  readonly video: JobVideo;
}

interface JobListResult {
  readonly items: readonly JobRow[];
  readonly total: number;
}

type JobTableStats = Pick<JobStats, 'byStatus' | 'byType'>;

interface JobRepository {
  readonly list: (query: ListJobsQuery) => Promise<JobListResult>;
  readonly findById: (id: string) => Promise<JobRow | null>;
  readonly markRetrying: (id: string) => Promise<boolean>;
  readonly restoreDead: (id: string, reason: string) => Promise<void>;
  readonly stats: () => Promise<JobTableStats>;
}

const JOB_VIDEO_COLUMNS = {
  title: videos.title,
  ownerId: videos.ownerId,
  originalKey: videos.originalKey,
};

const AVERAGE_SECONDS = sql<
  number | null
>`round(avg(extract(epoch from ${processingJobs.finishedAt} - ${processingJobs.startedAt})) filter (where ${processingJobs.status} = 'SUCCEEDED'), 1)`.mapWith(
  (value: unknown) => (value === null ? null : Number(value)),
);

function optional<T>(value: T | undefined, build: (value: T) => SQL): SQL | undefined {
  return value === undefined ? undefined : build(value);
}

function filterConditions(query: ListJobsQuery): SQL | undefined {
  return and(
    optional(query.status, (status) => eq(processingJobs.status, status)),
    optional(query.type, (type) => eq(processingJobs.type, type)),
    optional(query.videoId, (videoId) => eq(processingJobs.videoId, videoId)),
  );
}

function emptyStatusCounts(): Record<JobStatus, number> {
  return Object.fromEntries(JOB_STATUSES.map((status) => [status, 0])) as Record<JobStatus, number>;
}

class DrizzleJobRepository implements JobRepository {
  public constructor(private readonly db: Database) {}

  public async list(query: ListJobsQuery): Promise<JobListResult> {
    const where = filterConditions(query);
    const [items, totals] = await Promise.all([
      this.db
        .select({ job: processingJobs, video: JOB_VIDEO_COLUMNS })
        .from(processingJobs)
        .innerJoin(videos, eq(videos.id, processingJobs.videoId))
        .where(where)
        .orderBy(desc(processingJobs.updatedAt), desc(processingJobs.id))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit),
      this.db.select({ total: count() }).from(processingJobs).where(where),
    ]);

    return { items, total: totals[0]?.total ?? 0 };
  }

  public async findById(id: string): Promise<JobRow | null> {
    const [row] = await this.db
      .select({ job: processingJobs, video: JOB_VIDEO_COLUMNS })
      .from(processingJobs)
      .innerJoin(videos, eq(videos.id, processingJobs.videoId))
      .where(eq(processingJobs.id, id))
      .limit(1);

    return row ?? null;
  }

  public markRetrying(id: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [job] = await tx
        .update(processingJobs)
        .set({ status: 'PENDING', progress: 0, lastError: null, startedAt: null, finishedAt: null })
        .where(and(eq(processingJobs.id, id), eq(processingJobs.status, 'DEAD')))
        .returning({ videoId: processingJobs.videoId });

      if (!job) {
        return false;
      }

      await tx
        .update(videos)
        .set({ status: 'QUEUED', processedAt: null })
        .where(and(eq(videos.id, job.videoId), eq(videos.status, 'FAILED')));

      return true;
    });
  }

  public async restoreDead(id: string, reason: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [job] = await tx
        .update(processingJobs)
        .set({ status: 'DEAD', lastError: reason, finishedAt: new Date() })
        .where(eq(processingJobs.id, id))
        .returning({ videoId: processingJobs.videoId });

      if (job) {
        await tx.update(videos).set({ status: 'FAILED' }).where(eq(videos.id, job.videoId));
      }
    });
  }

  public async stats(): Promise<JobTableStats> {
    const [statuses, types] = await Promise.all([
      this.db
        .select({ status: processingJobs.status, total: count() })
        .from(processingJobs)
        .groupBy(processingJobs.status),
      this.db
        .select({
          type: processingJobs.type,
          succeeded:
            sql<number>`count(*) filter (where ${processingJobs.status} = 'SUCCEEDED')`.mapWith(
              Number,
            ),
          averageSeconds: AVERAGE_SECONDS,
        })
        .from(processingJobs)
        .groupBy(processingJobs.type),
    ]);
    const byStatus = emptyStatusCounts();

    statuses.forEach((row) => {
      byStatus[row.status] = row.total;
    });

    const byType = JOB_TYPES.map(
      (type) =>
        types.find((row) => row.type === type) ?? { type, succeeded: 0, averageSeconds: null },
    );

    return { byStatus, byType };
  }
}

export { DrizzleJobRepository };

export type { JobListResult, JobRepository, JobRow, JobTableStats, JobVideo };
