import { sql } from 'drizzle-orm';
import { bigint, integer, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

import { renditionEnum } from './enums.js';
import { videos } from './videos.js';

const videoRenditions = pgTable(
  'video_renditions',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    videoId: uuid('video_id')
      .notNull()
      .references(() => videos.id, { onDelete: 'cascade' }),
    rendition: renditionEnum('rendition').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    bitrate: integer('bitrate').notNull(),
    playlistKey: text('playlist_key').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('video_renditions_video_rendition_uq').on(table.videoId, table.rendition)],
);

type VideoRendition = typeof videoRenditions.$inferSelect;
type NewVideoRendition = typeof videoRenditions.$inferInsert;

export { videoRenditions };

export type { NewVideoRendition, VideoRendition };
