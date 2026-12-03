import { randomUUID } from 'node:crypto';

import type { ListVideosQuery, VideoStats } from '@platform/contracts';
import type { ProcessingJob, Video, VideoRendition } from '@platform/db';
import type { Storage } from '@platform/storage';

import type { StatsRepository } from '../src/stats/stats-repository.js';
import type {
  CounterColumn,
  VideoListResult,
  VideoRepository,
} from '../src/videos/video-repository.js';

function matches(video: Video, query: ListVideosQuery): boolean {
  const checks = [
    !query.ownerId || video.ownerId === query.ownerId,
    !query.q || video.title.toLowerCase().includes(query.q.toLowerCase()),
    !query.status || video.status === query.status,
    query.minHeight === undefined || (video.height ?? 0) >= query.minHeight,
    query.maxDuration === undefined || (video.durationSeconds ?? 0) <= query.maxDuration,
  ];

  return checks.every(Boolean);
}

class InMemoryVideos implements VideoRepository {
  public readonly rows = new Map<string, Video>();
  public readonly renditions: VideoRendition[] = [];
  public readonly jobs: ProcessingJob[] = [];

  public add(changes: Partial<Video> & Pick<Video, 'ownerId'>): Video {
    const id = changes.id ?? randomUUID();
    const video = {
      id,
      title: 'clip',
      originalFilename: 'clip.mp4',
      contentType: 'video/mp4',
      sizeBytes: 1000,
      status: 'READY',
      originalKey: `${id}/clip.mp4`,
      uploadId: null,
      thumbnailKey: `${id}/thumbnail.jpg`,
      masterPlaylistKey: `${id}/hls/master.m3u8`,
      durationSeconds: 30,
      width: 1280,
      height: 720,
      videoCodec: 'h264',
      audioCodec: 'aac',
      bitrate: 2_000_000,
      viewCount: 0,
      downloadCount: 0,
      processingStartedAt: null,
      processedAt: null,
      createdAt: new Date(Date.now() + this.rows.size),
      updatedAt: new Date(),
      ...changes,
    } as Video;

    this.rows.set(id, video);

    return video;
  }

  public async list(query: ListVideosQuery): Promise<VideoListResult> {
    const filtered = [...this.rows.values()]
      .filter((video) => matches(video, query))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const start = (query.page - 1) * query.limit;

    return { items: filtered.slice(start, start + query.limit), total: filtered.length };
  }

  public async findById(id: string): Promise<Video | null> {
    return this.rows.get(id) ?? null;
  }

  public async listRenditions(videoId: string): Promise<VideoRendition[]> {
    return this.renditions.filter((item) => item.videoId === videoId);
  }

  public async listJobs(videoId: string): Promise<ProcessingJob[]> {
    return this.jobs.filter((job) => job.videoId === videoId);
  }

  public async updateTitle(id: string, title: string): Promise<Video | null> {
    const video = this.rows.get(id);

    if (!video) {
      return null;
    }

    const updated = { ...video, title };

    this.rows.set(id, updated);

    return updated;
  }

  public async increment(id: string, counter: CounterColumn): Promise<void> {
    const video = this.rows.get(id);

    if (video) {
      this.rows.set(id, { ...video, [counter]: video[counter] + 1 });
    }
  }

  public async remove(id: string): Promise<void> {
    this.rows.delete(id);
  }
}

interface FakeStorage {
  readonly storage: Storage;
  readonly existing: Set<string>;
  readonly deletedPrefixes: string[];
}

function createFakeStorage(): FakeStorage {
  const existing = new Set<string>();
  const deletedPrefixes: string[] = [];
  const storage = {
    buckets: { originals: 'originals', processed: 'processed', thumbnails: 'thumbnails' },
    headObject: async (bucket: string, key: string) =>
      existing.has(`${bucket}/${key}`) ? { sizeBytes: 1, contentType: 'video/mp4' } : null,
    presignGetUrl: async (options: { bucket: string; key: string; downloadFilename?: string }) =>
      `http://storage/${options.bucket}/${options.key}?name=${options.downloadFilename ?? ''}`,
    deletePrefix: async (bucket: string, prefix: string) => {
      deletedPrefixes.push(`${bucket}/${prefix}`);
      return 1;
    },
    ping: async () => undefined,
    close: () => undefined,
  } as unknown as Storage;

  return { storage, existing, deletedPrefixes };
}

const STATS: VideoStats = {
  totalVideos: 2,
  byStatus: { UPLOADING: 0, UPLOADED: 0, QUEUED: 0, PROCESSING: 0, READY: 1, FAILED: 1 },
  originalBytes: 2000,
  renditionBytes: 1500,
  totalViews: 4,
  totalDownloads: 1,
  averageProcessingSeconds: 12.5,
  totalDurationSeconds: 60,
};

const fakeStats: StatsRepository = { videoStats: async () => STATS };

export { createFakeStorage, fakeStats, InMemoryVideos, STATS };

export type { FakeStorage };
