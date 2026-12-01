import { randomUUID } from 'node:crypto';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Readable } from 'node:stream';

import type { AuthenticatedUser, JwtVerifier } from '@platform/auth';
import { JOB_TYPES } from '@platform/contracts';
import type { VideoStatus } from '@platform/contracts';
import type { NewVideo, ProcessingJob, Video } from '@platform/db';
import { AuthError, NotFoundError } from '@platform/errors';
import { createLogger } from '@platform/logger';
import type { Storage } from '@platform/storage';
import type { Express } from 'express';

import { buildApp } from '../src/app.js';
import { StorageTransfer } from '../src/transfers/storage-transfer.js';
import { WorkerPool } from '../src/transfers/worker-pool.js';
import type { JobPublisher, ProbeJobInput } from '../src/uploads/job-publisher.js';
import { UploadService } from '../src/uploads/upload-service.js';
import type { VideoRepository } from '../src/uploads/video-repository.js';

const USERS: Readonly<Record<string, AuthenticatedUser>> = {
  alice: { id: randomUUID(), email: 'alice@example.com', role: 'user', sessionId: 's1' },
  bob: { id: randomUUID(), email: 'bob@example.com', role: 'user', sessionId: 's2' },
};

const verifier: JwtVerifier = {
  verify: async (token) => {
    const user = USERS[token];

    if (!user) {
      throw new AuthError({ message: 'Invalid access token' });
    }

    return user;
  },
};

class InMemoryVideoRepository implements VideoRepository {
  public readonly rows = new Map<string, Video>();
  public readonly jobs = new Map<string, ProcessingJob>();

  public async create(input: NewVideo): Promise<Video> {
    const now = new Date();
    const video = {
      ...input,
      id: input.id ?? randomUUID(),
      status: input.status ?? 'UPLOADING',
      uploadId: null,
      createdAt: now,
      updatedAt: now,
    } as Video;

    this.rows.set(video.id, video);

    return video;
  }

  public async findById(id: string): Promise<Video | null> {
    return this.rows.get(id) ?? null;
  }

  public async setStatus(id: string, status: VideoStatus): Promise<Video> {
    const video = this.rows.get(id);

    if (!video) {
      throw new NotFoundError({ message: 'Video not found' });
    }

    const updated = { ...video, status };

    this.rows.set(id, updated);

    return updated;
  }

  public async ensureJobs(videoId: string): Promise<readonly ProcessingJob[]> {
    for (const type of JOB_TYPES) {
      const key = `${videoId}:${type}`;

      if (!this.jobs.has(key)) {
        this.jobs.set(key, { id: randomUUID(), videoId, type, status: 'PENDING' } as ProcessingJob);
      }
    }

    return [...this.jobs.values()].filter((job) => job.videoId === videoId);
  }

  public async remove(id: string): Promise<void> {
    this.rows.delete(id);
  }
}

async function readAll(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];

  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk as Buffer));
  }

  return Buffer.concat(chunks);
}

interface StorageLog {
  readonly objects: Map<string, Buffer>;
  readonly parts: Map<string, Map<number, Buffer>>;
  readonly aborted: string[];
  failPart?: number;
}

function unused(): never {
  throw new Error('not used in upload tests');
}

const UNUSED_METHODS = {
  presignUploadPart: unused,
  presignGetUrl: unused,
  headObject: unused,
  getObjectStream: unused,
  downloadToFile: unused,
  uploadFile: unused,
  deleteObject: unused,
  deletePrefix: unused,
  listKeys: unused,
  ping: async (): Promise<void> => undefined,
  close: (): void => undefined,
};

function multipartMethods(log: StorageLog): Partial<Storage> {
  return {
    createMultipartUpload: async (_bucket, key) => {
      log.parts.set(key, new Map());
      return `upload-${key}`;
    },
    uploadPart: async ({ key, partNumber, body }) => {
      const data = await readAll(body);

      if (log.failPart === partNumber) {
        throw new Error(`part ${partNumber} failed`);
      }

      log.parts.get(key)?.set(partNumber, data);
      return `"etag-${partNumber}"`;
    },
    completeMultipartUpload: async (_bucket, key, _uploadId, parts) => {
      const stored = log.parts.get(key) ?? new Map<number, Buffer>();
      const ordered = [...parts].sort((a, b) => a.partNumber - b.partNumber);

      log.objects.set(
        key,
        Buffer.concat(ordered.map((part) => stored.get(part.partNumber) ?? Buffer.alloc(0))),
      );
    },
    abortMultipartUpload: async (_bucket, key) => {
      log.aborted.push(key);
    },
  };
}

function createFakeStorage(log: StorageLog): Storage {
  return {
    ...UNUSED_METHODS,
    ...multipartMethods(log),
    buckets: { originals: 'originals', processed: 'processed', thumbnails: 'thumbnails' },
    putObject: async ({ key, body }) => {
      log.objects.set(key, await readAll(body));
    },
  } as Storage;
}

interface ContextOptions {
  readonly chunkThresholdBytes?: number;
  readonly partSizeBytes?: number;
  readonly maxFiles?: number;
  readonly maxFileBytes?: number;
}

interface TestContext {
  readonly app: Express;
  readonly videos: InMemoryVideoRepository;
  readonly storage: StorageLog;
  readonly published: ProbeJobInput[];
  readonly uploadService: UploadService;
  readonly pool: WorkerPool;
  readonly tempDir: string;
  readonly tempFiles: () => string[];
}

const LOGGER = createLogger({ service: 'upload-test', level: 'silent' });

function buildTestApp(
  uploadService: UploadService,
  tempDir: string,
  options: ContextOptions,
): Express {
  return buildApp({
    logger: LOGGER,
    uploadService,
    verifier,
    receive: {
      tempDir,
      maxFiles: options.maxFiles ?? 3,
      maxFileBytes: options.maxFileBytes ?? 4096,
      chunkThresholdBytes: options.chunkThresholdBytes ?? 1024,
    },
    trustProxyHops: 0,
    checks: {},
    isShuttingDown: () => false,
  });
}

function createTestContext(options: ContextOptions = {}): TestContext {
  const videos = new InMemoryVideoRepository();
  const storage: StorageLog = { objects: new Map(), parts: new Map(), aborted: [] };
  const published: ProbeJobInput[] = [];
  const publisher: JobPublisher = { publishProbe: async (input) => void published.push(input) };
  const pool = new WorkerPool({ minWorkers: 1, maxWorkers: 3, idleTimeoutMs: 1000 });
  const transfer = new StorageTransfer({
    storage: createFakeStorage(storage),
    pool,
    chunkThresholdBytes: options.chunkThresholdBytes ?? 1024,
    partSizeBytes: options.partSizeBytes ?? 400,
  });
  const uploadService = new UploadService({ videos, transfer, publisher, logger: LOGGER });
  const tempDir = mkdtempSync(join(tmpdir(), 'upload-test-'));
  const app = buildTestApp(uploadService, tempDir, options);

  return {
    app,
    videos,
    storage,
    published,
    uploadService,
    pool,
    tempDir,
    tempFiles: () => readdirSync(tempDir),
  };
}

export { createTestContext, USERS };

export type { TestContext };
