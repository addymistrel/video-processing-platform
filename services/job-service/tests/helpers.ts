import { randomUUID } from 'node:crypto';

import type { AuthenticatedUser, JwtVerifier } from '@platform/auth';
import type { JobStatus, JobType, ListJobsQuery } from '@platform/contracts';
import type { ProcessingJob } from '@platform/db';
import { AuthError } from '@platform/errors';
import { createLogger } from '@platform/logger';
import type { Express } from 'express';

import { buildApp } from '../src/app.js';
import type { JobPayload, JobQueue } from '../src/jobs/job-queue.js';
import type {
  JobListResult,
  JobRepository,
  JobRow,
  JobTableStats,
  JobVideo,
} from '../src/jobs/job-repository.js';
import { JobService } from '../src/jobs/job-service.js';

const USERS: Readonly<Record<string, AuthenticatedUser>> = {
  alice: { id: randomUUID(), email: 'alice@example.com', role: 'user', sessionId: 's1' },
  bob: { id: randomUUID(), email: 'bob@example.com', role: 'user', sessionId: 's2' },
  admin: { id: randomUUID(), email: 'admin@example.com', role: 'admin', sessionId: 's3' },
};

const verifier: JwtVerifier = {
  verify: async (token) => {
    const user = USERS[token];

    if (!user) {
      throw new AuthError({ message: 'Invalid access token' });
    }

    return user;
  },
};

class InMemoryJobs implements JobRepository {
  public readonly rows = new Map<string, JobRow>();
  public readonly videoStatus = new Map<string, string>();

  public add(type: JobType, status: JobStatus, video: Partial<JobVideo> = {}): ProcessingJob {
    const job = {
      id: randomUUID(),
      videoId: randomUUID(),
      type,
      status,
      progress: 40,
      attempts: 3,
      lastError: status === 'DEAD' ? 'ffmpeg exited with code 1' : null,
      startedAt: new Date(),
      finishedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(Date.now() + this.rows.size),
    } as ProcessingJob;
    const owner = { title: 'clip', ownerId: USERS['alice']!.id, originalKey: 'k/clip.mp4' };

    this.rows.set(job.id, { job, video: { ...owner, ...video } });
    this.videoStatus.set(job.videoId, status === 'DEAD' ? 'FAILED' : 'PROCESSING');

    return job;
  }

  public async list(query: ListJobsQuery): Promise<JobListResult> {
    const items = [...this.rows.values()].filter(
      ({ job }) =>
        (!query.status || job.status === query.status) && (!query.type || job.type === query.type),
    );

    return {
      items: items.slice((query.page - 1) * query.limit, query.page * query.limit),
      total: items.length,
    };
  }

  public async findById(id: string): Promise<JobRow | null> {
    return this.rows.get(id) ?? null;
  }

  public async markRetrying(id: string): Promise<boolean> {
    const row = this.rows.get(id);

    if (row?.job.status !== 'DEAD') {
      return false;
    }

    this.rows.set(id, {
      ...row,
      job: { ...row.job, status: 'PENDING', progress: 0, lastError: null },
    });
    this.videoStatus.set(row.job.videoId, 'QUEUED');

    return true;
  }

  public async restoreDead(id: string, reason: string): Promise<void> {
    const row = this.rows.get(id);

    if (row) {
      this.rows.set(id, { ...row, job: { ...row.job, status: 'DEAD', lastError: reason } });
      this.videoStatus.set(row.job.videoId, 'FAILED');
    }
  }

  public async stats(): Promise<JobTableStats> {
    return {
      byStatus: { PENDING: 0, RUNNING: 1, SUCCEEDED: 5, FAILED: 0, DEAD: 1 },
      byType: [{ type: 'PROBE', succeeded: 5, averageSeconds: 1.5 }],
    };
  }
}

interface FakeQueue extends JobQueue {
  readonly dead: Set<string>;
  readonly published: JobPayload[];
  failPublish: boolean;
}

function createFakeQueue(): FakeQueue {
  const queue: FakeQueue = {
    dead: new Set(),
    published: [],
    failPublish: false,
    requeueDead: async (jobId) => (queue.dead.delete(jobId) ? 1 : 0),
    publish: async (payload) => {
      if (queue.failPublish) {
        throw new Error('broker down');
      }

      queue.published.push(payload);
    },
    stats: async () => ({ pending: 2, retrying: 1, dead: queue.dead.size, consumers: 4 }),
  };

  return queue;
}

interface TestContext {
  readonly app: Express;
  readonly jobs: InMemoryJobs;
  readonly queue: FakeQueue;
}

function createTestContext(): TestContext {
  const logger = createLogger({ service: 'job-test', level: 'silent' });
  const jobs = new InMemoryJobs();
  const queue = createFakeQueue();
  const app = buildApp({
    logger,
    jobService: new JobService({ jobs, queue, logger }),
    verifier,
    trustProxyHops: 0,
    checks: {},
    isShuttingDown: () => false,
  });

  return { app, jobs, queue };
}

function bearer(name: string): Record<string, string> {
  return { Authorization: `Bearer ${name}` };
}

export { bearer, createTestContext, USERS };

export type { TestContext };
