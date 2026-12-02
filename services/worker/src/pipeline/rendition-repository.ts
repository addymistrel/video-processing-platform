import { videoRenditions } from '@platform/db';
import type { Database, NewVideoRendition, VideoRendition } from '@platform/db';
import { eq } from 'drizzle-orm';

interface RenditionRepository {
  readonly save: (rendition: NewVideoRendition) => Promise<void>;
  readonly listByVideo: (videoId: string) => Promise<VideoRendition[]>;
}

class DrizzleRenditionRepository implements RenditionRepository {
  public constructor(private readonly db: Database) {}

  public async save(rendition: NewVideoRendition): Promise<void> {
    const { width, height, bitrate, playlistKey, sizeBytes } = rendition;

    await this.db
      .insert(videoRenditions)
      .values(rendition)
      .onConflictDoUpdate({
        target: [videoRenditions.videoId, videoRenditions.rendition],
        set: { width, height, bitrate, playlistKey, sizeBytes },
      });
  }

  public async listByVideo(videoId: string): Promise<VideoRendition[]> {
    return this.db.select().from(videoRenditions).where(eq(videoRenditions.videoId, videoId));
  }
}

export { DrizzleRenditionRepository };

export type { RenditionRepository };
