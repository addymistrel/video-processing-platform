import { JOB_TYPES } from '@platform/contracts';
import type { VideoStatus } from '@platform/contracts';
import { processingJobs, videos } from '@platform/db';
import type { Database, NewVideo, ProcessingJob, Video } from '@platform/db';
import { NotFoundError } from '@platform/errors';
import { eq } from 'drizzle-orm';

interface VideoRepository {
  readonly create: (video: NewVideo) => Promise<Video>;
  readonly findById: (id: string) => Promise<Video | null>;
  readonly setStatus: (id: string, status: VideoStatus) => Promise<Video>;
  readonly ensureJobs: (videoId: string) => Promise<readonly ProcessingJob[]>;
  readonly remove: (id: string) => Promise<void>;
}

class DrizzleVideoRepository implements VideoRepository {
  public constructor(private readonly db: Database) {}

  public async create(video: NewVideo): Promise<Video> {
    const [created] = await this.db.insert(videos).values(video).returning();

    if (!created) {
      throw new Error('Failed to insert video');
    }

    return created;
  }

  public async findById(id: string): Promise<Video | null> {
    const [video] = await this.db.select().from(videos).where(eq(videos.id, id)).limit(1);

    return video ?? null;
  }

  public async setStatus(id: string, status: VideoStatus): Promise<Video> {
    const [updated] = await this.db
      .update(videos)
      .set({ status, ...(status === 'UPLOADED' ? { uploadId: null } : {}) })
      .where(eq(videos.id, id))
      .returning();

    if (!updated) {
      throw new NotFoundError({ message: 'Video not found' });
    }

    return updated;
  }

  public async ensureJobs(videoId: string): Promise<readonly ProcessingJob[]> {
    await this.db
      .insert(processingJobs)
      .values(JOB_TYPES.map((type) => ({ videoId, type })))
      .onConflictDoNothing();

    return this.db.select().from(processingJobs).where(eq(processingJobs.videoId, videoId));
  }

  public async remove(id: string): Promise<void> {
    await this.db.delete(videos).where(eq(videos.id, id));
  }
}

export { DrizzleVideoRepository };

export type { VideoRepository };
