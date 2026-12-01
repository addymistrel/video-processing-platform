import { sql } from 'drizzle-orm';
import { bigint, index, integer, pgTable, real, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { videoStatusEnum } from './enums.js';
import { users } from './users.js';

const videos = pgTable(
  'videos',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    originalFilename: text('original_filename').notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    status: videoStatusEnum('status').notNull().default('UPLOADING'),
    originalKey: text('original_key').notNull(),
    uploadId: text('upload_id'),
    thumbnailKey: text('thumbnail_key'),
    masterPlaylistKey: text('master_playlist_key'),
    durationSeconds: real('duration_seconds'),
    width: integer('width'),
    height: integer('height'),
    videoCodec: text('video_codec'),
    audioCodec: text('audio_codec'),
    bitrate: integer('bitrate'),
    viewCount: integer('view_count').notNull().default(0),
    downloadCount: integer('download_count').notNull().default(0),
    processingStartedAt: timestamp('processing_started_at', { withTimezone: true }),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index('videos_owner_idx').on(table.ownerId),
    index('videos_status_idx').on(table.status),
    index('videos_created_at_idx').on(table.createdAt.desc(), table.id.desc()),
    index('videos_height_idx').on(table.height),
    index('videos_duration_idx').on(table.durationSeconds),
  ],
);

type Video = typeof videos.$inferSelect;
type NewVideo = typeof videos.$inferInsert;

export { videos };

export type { NewVideo, Video };
