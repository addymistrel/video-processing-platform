import { VIDEO_STATUSES } from '@platform/contracts';
import type { VideoStats, VideoStatus } from '@platform/contracts';
import { videoRenditions, videos } from '@platform/db';
import type { Database } from '@platform/db';
import { count, sql } from 'drizzle-orm';

interface StatsRepository {
  readonly videoStats: () => Promise<VideoStats>;
}

function sumOf(expression: ReturnType<typeof sql>): ReturnType<typeof sql<number>> {
  return sql<number>`coalesce(sum(${expression}), 0)`.mapWith(Number);
}

const AVERAGE_PROCESSING_SECONDS = sql<
  number | null
>`round(avg(extract(epoch from ${videos.processedAt} - ${videos.processingStartedAt})) filter (where ${videos.status} = 'READY'), 1)`.mapWith(
  (value: unknown) => (value === null ? null : Number(value)),
);

function emptyStatusCounts(): Record<VideoStatus, number> {
  return Object.fromEntries(VIDEO_STATUSES.map((status) => [status, 0])) as Record<
    VideoStatus,
    number
  >;
}

class DrizzleStatsRepository implements StatsRepository {
  public constructor(private readonly db: Database) {}

  public async videoStats(): Promise<VideoStats> {
    const [totals, statuses, renditions] = await Promise.all([
      this.totals(),
      this.db.select({ status: videos.status, total: count() }).from(videos).groupBy(videos.status),
      this.db.select({ bytes: sumOf(sql`${videoRenditions.sizeBytes}`) }).from(videoRenditions),
    ]);
    const byStatus = emptyStatusCounts();

    statuses.forEach((row) => {
      byStatus[row.status] = row.total;
    });

    return { ...totals, byStatus, renditionBytes: renditions[0]?.bytes ?? 0 };
  }

  private async totals(): Promise<Omit<VideoStats, 'byStatus' | 'renditionBytes'>> {
    const [row] = await this.db
      .select({
        totalVideos: count(),
        originalBytes: sumOf(sql`${videos.sizeBytes}`),
        totalViews: sumOf(sql`${videos.viewCount}`),
        totalDownloads: sumOf(sql`${videos.downloadCount}`),
        totalDurationSeconds: sumOf(sql`${videos.durationSeconds}`),
        averageProcessingSeconds: AVERAGE_PROCESSING_SECONDS,
      })
      .from(videos);

    if (!row) {
      throw new Error('Video totals query returned no row');
    }

    return row;
  }
}

export { DrizzleStatsRepository };

export type { StatsRepository };
