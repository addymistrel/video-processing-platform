import { videos } from '@platform/db';
import type { Database, Video } from '@platform/db';
import { eq, sql } from 'drizzle-orm';

import type { MediaInfo } from '../media/probe-output.js';

interface VideoRepository {
  readonly findById: (id: string) => Promise<Video | null>;
  readonly markProcessing: (id: string) => Promise<void>;
  readonly saveMediaInfo: (id: string, info: MediaInfo) => Promise<void>;
  readonly saveThumbnail: (id: string, thumbnailKey: string) => Promise<void>;
  readonly saveMasterPlaylist: (id: string, masterPlaylistKey: string) => Promise<void>;
  readonly markReady: (id: string) => Promise<void>;
  readonly markFailed: (id: string) => Promise<void>;
}

class DrizzleVideoRepository implements VideoRepository {
  public constructor(private readonly db: Database) {}

  public async findById(id: string): Promise<Video | null> {
    const [video] = await this.db.select().from(videos).where(eq(videos.id, id)).limit(1);

    return video ?? null;
  }

  public async markProcessing(id: string): Promise<void> {
    await this.db
      .update(videos)
      .set({
        status: 'PROCESSING',
        processingStartedAt: sql`coalesce(${videos.processingStartedAt}, now())`,
        processedAt: null,
      })
      .where(eq(videos.id, id));
  }

  public async saveMediaInfo(id: string, info: MediaInfo): Promise<void> {
    await this.db.update(videos).set(info).where(eq(videos.id, id));
  }

  public async saveThumbnail(id: string, thumbnailKey: string): Promise<void> {
    await this.db.update(videos).set({ thumbnailKey }).where(eq(videos.id, id));
  }

  public async saveMasterPlaylist(id: string, masterPlaylistKey: string): Promise<void> {
    await this.db.update(videos).set({ masterPlaylistKey }).where(eq(videos.id, id));
  }

  public async markReady(id: string): Promise<void> {
    await this.db
      .update(videos)
      .set({ status: 'READY', processedAt: new Date() })
      .where(eq(videos.id, id));
  }

  public async markFailed(id: string): Promise<void> {
    await this.db.update(videos).set({ status: 'FAILED' }).where(eq(videos.id, id));
  }
}

export { DrizzleVideoRepository };

export type { VideoRepository };
