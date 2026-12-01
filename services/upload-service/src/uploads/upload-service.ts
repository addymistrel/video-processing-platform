import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';

import type { AuthenticatedUser } from '@platform/auth';
import type { CreateUploadsResponse, Upload } from '@platform/contracts';
import type { Video } from '@platform/db';
import { NotFoundError } from '@platform/errors';
import type { Logger } from '@platform/logger';
import { originalObjectKey } from '@platform/storage';

import type { StorageTransfer } from '../transfers/storage-transfer.js';
import type { JobPublisher } from './job-publisher.js';
import type { VideoRepository } from './video-repository.js';

interface ReceivedFile {
  readonly path: string;
  readonly originalName: string;
  readonly contentType: string;
  readonly sizeBytes: number;
}

interface UploadServiceDeps {
  readonly videos: VideoRepository;
  readonly transfer: StorageTransfer;
  readonly publisher: JobPublisher;
  readonly logger: Logger;
}

function stripExtension(filename: string): string {
  const index = filename.lastIndexOf('.');

  return index > 0 ? filename.slice(0, index) : filename;
}

function toUpload(video: Video): Upload {
  return {
    id: video.id,
    title: video.title,
    originalFilename: video.originalFilename,
    contentType: video.contentType,
    sizeBytes: video.sizeBytes,
    status: video.status,
    createdAt: video.createdAt.toISOString(),
  };
}

async function removeTempFiles(files: readonly ReceivedFile[]): Promise<void> {
  await Promise.all(files.map((file) => rm(file.path, { force: true })));
}

class UploadService {
  private readonly inFlight = new Set<Promise<void>>();

  public constructor(private readonly deps: UploadServiceDeps) {}

  public async accept(
    user: AuthenticatedUser,
    files: readonly ReceivedFile[],
  ): Promise<CreateUploadsResponse> {
    const videos = await this.register(user, files);

    videos.forEach((video, index) => {
      const file = files[index];

      if (file) {
        this.track(this.moveToStorage(video, file));
      }
    });

    return { uploads: videos.map(toUpload) };
  }

  public async get(user: AuthenticatedUser, id: string): Promise<Upload> {
    const video = await this.deps.videos.findById(id);

    if (!video || (video.ownerId !== user.id && user.role !== 'admin')) {
      throw new NotFoundError({ message: 'Upload not found' });
    }

    return toUpload(video);
  }

  public async drain(): Promise<void> {
    while (this.inFlight.size > 0) {
      await Promise.all(this.inFlight);
    }
  }

  private async register(
    user: AuthenticatedUser,
    files: readonly ReceivedFile[],
  ): Promise<Video[]> {
    const created: Video[] = [];

    try {
      for (const file of files) {
        created.push(await this.deps.videos.create(this.newVideo(user, file)));
      }

      return created;
    } catch (error) {
      await Promise.all(created.map((video) => this.deps.videos.remove(video.id)));
      await removeTempFiles(files);
      throw error;
    }
  }

  private newVideo(
    user: AuthenticatedUser,
    file: ReceivedFile,
  ): Parameters<VideoRepository['create']>[0] {
    const id = randomUUID();

    return {
      id,
      ownerId: user.id,
      title: stripExtension(file.originalName),
      originalFilename: file.originalName,
      contentType: file.contentType,
      sizeBytes: file.sizeBytes,
      originalKey: originalObjectKey(id, file.originalName),
    };
  }

  private track(work: Promise<void>): void {
    this.inFlight.add(work);
    void work.finally(() => this.inFlight.delete(work));
  }

  private async moveToStorage(video: Video, file: ReceivedFile): Promise<void> {
    const { logger, transfer, videos } = this.deps;

    try {
      await transfer.transfer(
        { path: file.path, sizeBytes: file.sizeBytes, contentType: file.contentType },
        video.originalKey,
      );
      await videos.setStatus(video.id, 'UPLOADED');
      await this.enqueue(video);
      logger.info({ videoId: video.id, sizeBytes: file.sizeBytes }, 'upload stored and queued');
    } catch (error) {
      logger.error({ err: error, videoId: video.id }, 'upload transfer failed');
      await videos.setStatus(video.id, 'FAILED').catch(() => undefined);
    } finally {
      await rm(file.path, { force: true });
    }
  }

  private async enqueue(video: Video): Promise<void> {
    const { videos, publisher } = this.deps;
    const jobs = await videos.ensureJobs(video.id);
    const probe = jobs.find((job) => job.type === 'PROBE');

    if (!probe) {
      throw new Error('PROBE job was not created');
    }

    await publisher.publishProbe({
      jobId: probe.id,
      videoId: video.id,
      objectKey: video.originalKey,
    });
    await videos.setStatus(video.id, 'QUEUED');
  }
}

export { UploadService };

export type { ReceivedFile, UploadServiceDeps };
