import { z } from 'zod';

import { jobStatusSchema, jobTypeSchema } from './enums.js';

const listJobsQuerySchema = z.object({
  status: jobStatusSchema.optional(),
  type: jobTypeSchema.optional(),
  videoId: z.uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const jobSchema = z.object({
  id: z.uuid(),
  videoId: z.uuid(),
  videoTitle: z.string(),
  type: jobTypeSchema,
  status: jobStatusSchema,
  progress: z.number().int().min(0).max(100),
  attempts: z.number().int().nonnegative(),
  lastError: z.string().nullable(),
  startedAt: z.iso.datetime().nullable(),
  finishedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

const jobPageSchema = z.object({
  items: z.array(jobSchema),
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative(),
});

const jobRetrySchema = z.object({
  job: jobSchema,
  source: z.enum(['dead-letter-queue', 'new-message']),
});

const jobTypeStatsSchema = z.object({
  type: jobTypeSchema,
  succeeded: z.number().int().nonnegative(),
  averageSeconds: z.number().nonnegative().nullable(),
});

const jobStatsSchema = z.object({
  byStatus: z.record(jobStatusSchema, z.number().int().nonnegative()),
  byType: z.array(jobTypeStatsSchema),
  queue: z.object({
    pending: z.number().int().nonnegative(),
    retrying: z.number().int().nonnegative(),
    dead: z.number().int().nonnegative(),
    consumers: z.number().int().nonnegative(),
  }),
});

type ListJobsQuery = z.output<typeof listJobsQuerySchema>;
type Job = z.infer<typeof jobSchema>;
type JobPage = z.infer<typeof jobPageSchema>;
type JobRetry = z.infer<typeof jobRetrySchema>;
type JobStats = z.infer<typeof jobStatsSchema>;
type JobTypeStats = z.infer<typeof jobTypeStatsSchema>;

export {
  jobPageSchema,
  jobRetrySchema,
  jobSchema,
  jobStatsSchema,
  jobTypeStatsSchema,
  listJobsQuerySchema,
};

export type { Job, JobPage, JobRetry, JobStats, JobTypeStats, ListJobsQuery };
