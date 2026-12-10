import type { AuthenticatedUser } from '@platform/auth';
import type {
  CreateDownloadBody,
  Download,
  ListVideosQuery,
  Rendition,
  UpdateVideoBody,
  VideoDetails,
  VideoPage,
  VideoStatus,
} from '@platform/contracts';
import type { Video } from '@platform/db';
import { ConflictError, NotFoundError } from '@platform/errors';
import type { Logger } from '@platform/logger';
import { renditionFileKey, sanitizeFilename } from '@platform/storage';
import type { Storage } from '@platform/storage';

import { toDetails, toSummary } from './video-mapper.js';
import type { VideoRepository } from './video-repository.js';

const BUSY_STATUSES: ReadonlySet<VideoStatus> = new Set(['UPLOADING', 'UPLOADED', 'PROCESSING']);

interface VideoServiceDeps {
  readonly videos: VideoRepository;
  readonly storage: Storage;
  readonly logger: Logger;
  readonly downloadUrlTtlSeconds: number;
}

interface DownloadTarget {
  readonly bucket: string;
  readonly key: string;
  readonly filename: string;
}

function canAccess(user: AuthenticatedUser, video: Video): boolean {
  return user.role === 'admin' || video.ownerId === user.id;
}

class VideoService {
  public constructor(private readonly deps: VideoServiceDeps) {}

  public async list(user: AuthenticatedUser, query: ListVideosQuery): Promise<VideoPage> {
    const scoped = user.role === 'admin' ? query : { ...query, ownerId: user.id };
    const { items, total } = await this.deps.videos.list(scoped);

    return { items: items.map(toSummary), page: query.page, limit: query.limit, total };
  }

  public async get(user: AuthenticatedUser, id: string): Promise<VideoDetails> {
    const video = await this.accessible(user, id);
    const [renditions, jobs] = await Promise.all([
      this.deps.videos.listRenditions(id),
      this.deps.videos.listJobs(id),
    ]);

    return toDetails(video, renditions, jobs);
  }

  public async update(
    user: AuthenticatedUser,
    id: string,
    body: UpdateVideoBody,
  ): Promise<VideoDetails> {
    await this.accessible(user, id);
    await this.deps.videos.updateTitle(id, body.title);

    return this.get(user, id);
  }

  public async remove(user: AuthenticatedUser, id: string): Promise<void> {
    const video = await this.accessible(user, id);

    if (BUSY_STATUSES.has(video.status)) {
      throw new ConflictError({
        message: `Video is ${video.status.toLowerCase()}; delete it once it is ready or failed`,
      });
    }

    const { storage } = this.deps;
    const prefix = `${id}/`;
    const removed = await Promise.all(
      [storage.buckets.originals, storage.buckets.thumbnails, storage.buckets.processed].map(
        (bucket) => storage.deletePrefix(bucket, prefix),
      ),
    );

    await this.deps.videos.remove(id);
    this.deps.logger.info({ videoId: id, objects: removed.reduce((a, b) => a + b, 0) }, 'deleted');
  }

  public async recordView(user: AuthenticatedUser, id: string): Promise<void> {
    const video = await this.accessible(user, id);

    if (video.status !== 'READY') {
      throw new ConflictError({ message: 'Video is not ready for playback' });
    }

    await this.deps.videos.increment(id, 'viewCount');
  }

  public async createDownload(
    user: AuthenticatedUser,
    id: string,
    body: CreateDownloadBody,
  ): Promise<Download> {
    const video = await this.accessible(user, id);
    const target = body.rendition
      ? await this.renditionTarget(video, body.rendition)
      : this.originalTarget(video);

    if (!(await this.deps.storage.headObject(target.bucket, target.key))) {
      throw new NotFoundError({ message: 'File not found' });
    }

    const expiresInSeconds = this.deps.downloadUrlTtlSeconds;
    const url = await this.deps.storage.presignGetUrl({
      bucket: target.bucket,
      key: target.key,
      expiresInSeconds,
      downloadFilename: target.filename,
    });

    await this.deps.videos.increment(id, 'downloadCount');

    return {
      url,
      filename: target.filename,
      expiresAt: new Date(Date.now() + expiresInSeconds * 1000).toISOString(),
    };
  }

  private async accessible(user: AuthenticatedUser, id: string): Promise<Video> {
    const video = await this.deps.videos.findById(id);

    if (!video || !canAccess(user, video)) {
      throw new NotFoundError({ message: 'Video not found' });
    }

    return video;
  }

  private originalTarget(video: Video): DownloadTarget {
    if (video.status === 'UPLOADING') {
      throw new ConflictError({ message: 'Video is still uploading' });
    }

    return {
      bucket: this.deps.storage.buckets.originals,
      key: video.originalKey,
      filename: video.originalFilename,
    };
  }

  private async renditionTarget(video: Video, rendition: Rendition): Promise<DownloadTarget> {
    const renditions = await this.deps.videos.listRenditions(video.id);

    if (!renditions.some((item) => item.rendition === rendition)) {
      throw new NotFoundError({ message: `Video has no ${rendition} rendition` });
    }

    return {
      bucket: this.deps.storage.buckets.processed,
      key: renditionFileKey(video.id, rendition),
      filename: `${sanitizeFilename(video.title)}-${rendition}.mp4`,
    };
  }
}

export { VideoService };

export type { VideoServiceDeps };
