import { sql } from 'drizzle-orm';
import { index, integer, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

import { jobStatusEnum, jobTypeEnum } from './enums.js';
import { videos } from './videos.js';

const processingJobs = pgTable(
  'processing_jobs',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    videoId: uuid('video_id')
      .notNull()
      .references(() => videos.id, { onDelete: 'cascade' }),
    type: jobTypeEnum('type').notNull(),
    status: jobStatusEnum('status').notNull().default('PENDING'),
    attempts: integer('attempts').notNull().default(0),
    progress: integer('progress').notNull().default(0),
    lastError: text('last_error'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique('processing_jobs_video_type_uq').on(table.videoId, table.type),
    index('processing_jobs_status_idx').on(table.status),
  ],
);

type ProcessingJob = typeof processingJobs.$inferSelect;
type NewProcessingJob = typeof processingJobs.$inferInsert;

export { processingJobs };

export type { NewProcessingJob, ProcessingJob };
