import type { ListVideosQuery, VideoSortField } from '@platform/contracts';
import { processingJobs, videoRenditions, videos } from '@platform/db';
import type { Database, ProcessingJob, Video, VideoRendition } from '@platform/db';
import { and, count, desc, eq, gte, ilike, lte, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

type CounterColumn = 'viewCount' | 'downloadCount';

interface VideoListResult {
  readonly items: readonly Video[];
  readonly total: number;
}

interface VideoRepository {
  readonly list: (query: ListVideosQuery) => Promise<VideoListResult>;
  readonly findById: (id: string) => Promise<Video | null>;
  readonly listRenditions: (videoId: string) => Promise<readonly VideoRendition[]>;
  readonly listJobs: (videoId: string) => Promise<readonly ProcessingJob[]>;
  readonly updateTitle: (id: string, title: string) => Promise<Video | null>;
  readonly increment: (id: string, counter: CounterColumn) => Promise<void>;
  readonly remove: (id: string) => Promise<void>;
}

const SORT_COLUMNS: Readonly<Record<VideoSortField, AnyPgColumn>> = {
  createdAt: videos.createdAt,
  title: videos.title,
  durationSeconds: videos.durationSeconds,
  sizeBytes: videos.sizeBytes,
  viewCount: videos.viewCount,
};

function optional<T>(value: T | undefined, build: (value: T) => SQL): SQL | undefined {
  return value === undefined ? undefined : build(value);
}

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (character) => `\\${character}`);
}

function filterConditions(query: ListVideosQuery): SQL | undefined {
  return and(
    optional(query.ownerId, (ownerId) => eq(videos.ownerId, ownerId)),
    optional(query.q, (text) => ilike(videos.title, `%${escapeLike(text)}%`)),
    optional(query.status, (status) => eq(videos.status, status)),
    optional(query.minHeight, (height) => gte(videos.height, height)),
    optional(query.maxHeight, (height) => lte(videos.height, height)),
    optional(query.minDuration, (seconds) => gte(videos.durationSeconds, seconds)),
    optional(query.maxDuration, (seconds) => lte(videos.durationSeconds, seconds)),
    optional(query.createdFrom, (from) => gte(videos.createdAt, new Date(from))),
    optional(query.createdTo, (to) => lte(videos.createdAt, new Date(to))),
  );
}

function sortOrder(query: ListVideosQuery): SQL {
  const direction = query.order === 'asc' ? sql.raw('asc') : sql.raw('desc');

  return sql`${SORT_COLUMNS[query.sort]} ${direction} nulls last`;
}

class DrizzleVideoRepository implements VideoRepository {
  public constructor(private readonly db: Database) {}

  public async list(query: ListVideosQuery): Promise<VideoListResult> {
    const where = filterConditions(query);
    const [items, totals] = await Promise.all([
      this.db
        .select()
        .from(videos)
        .where(where)
        .orderBy(sortOrder(query), desc(videos.id))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit),
      this.db.select({ total: count() }).from(videos).where(where),
    ]);

    return { items, total: totals[0]?.total ?? 0 };
  }

  public async findById(id: string): Promise<Video | null> {
    const [video] = await this.db.select().from(videos).where(eq(videos.id, id)).limit(1);

    return video ?? null;
  }

  public listRenditions(videoId: string): Promise<VideoRendition[]> {
    return this.db
      .select()
      .from(videoRenditions)
      .where(eq(videoRenditions.videoId, videoId))
      .orderBy(desc(videoRenditions.height));
  }

  public listJobs(videoId: string): Promise<ProcessingJob[]> {
    return this.db.select().from(processingJobs).where(eq(processingJobs.videoId, videoId));
  }

  public async updateTitle(id: string, title: string): Promise<Video | null> {
    const [updated] = await this.db
      .update(videos)
      .set({ title })
      .where(eq(videos.id, id))
      .returning();

    return updated ?? null;
  }

  public async increment(id: string, counter: CounterColumn): Promise<void> {
    const column = videos[counter];

    await this.db
      .update(videos)
      .set({ [counter]: sql`${column} + 1`, updatedAt: sql`${videos.updatedAt}` })
      .where(eq(videos.id, id));
  }

  public async remove(id: string): Promise<void> {
    await this.db.delete(videos).where(eq(videos.id, id));
  }
}

export { DrizzleVideoRepository };

export type { CounterColumn, VideoListResult, VideoRepository };
