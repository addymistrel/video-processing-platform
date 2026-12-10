import { createReadStream } from 'node:fs';

import type { CompletedPart, Storage } from '@platform/storage';

import { planUpload } from './upload-planner.js';
import type { WorkerPool } from './worker-pool.js';

interface TransferOptions {
  readonly storage: Storage;
  readonly pool: WorkerPool;
  readonly chunkThresholdBytes: number;
  readonly partSizeBytes: number;
}

interface LocalFile {
  readonly path: string;
  readonly sizeBytes: number;
  readonly contentType: string;
}

interface MultipartTarget {
  readonly key: string;
  readonly uploadId: string;
  readonly partSize: number;
  readonly failed: { value: boolean };
}

class StorageTransfer {
  public constructor(private readonly options: TransferOptions) {}

  public async transfer(file: LocalFile, key: string): Promise<void> {
    if (file.sizeBytes <= this.options.chunkThresholdBytes) {
      await this.options.pool.run(() => this.putWhole(file, key));
      return;
    }

    await this.putInChunks(file, key);
  }

  private putWhole(file: LocalFile, key: string): Promise<void> {
    const { storage } = this.options;

    return storage.putObject({
      bucket: storage.buckets.originals,
      key,
      body: createReadStream(file.path),
      contentLength: file.sizeBytes,
      contentType: file.contentType,
    });
  }

  private async putInChunks(file: LocalFile, key: string): Promise<void> {
    const { storage } = this.options;
    const bucket = storage.buckets.originals;
    const plan = planUpload(file.sizeBytes, this.options.partSizeBytes);
    const uploadId = await storage.createMultipartUpload(bucket, key, file.contentType);
    const target = { key, uploadId, partSize: plan.partSize, failed: { value: false } };

    try {
      const parts = await this.sendParts(file, target, plan.partCount);

      await storage.completeMultipartUpload(bucket, key, uploadId, parts);
    } catch (error) {
      await storage.abortMultipartUpload(bucket, key, uploadId).catch(() => undefined);
      throw error;
    }
  }

  private async sendParts(
    file: LocalFile,
    target: MultipartTarget,
    partCount: number,
  ): Promise<CompletedPart[]> {
    const partNumbers = Array.from({ length: partCount }, (_, index) => index + 1);
    const results = await Promise.allSettled(
      partNumbers.map((partNumber) =>
        this.options.pool.run(() => this.sendPart(file, target, partNumber)),
      ),
    );
    const failure = results.find((result) => result.status === 'rejected');

    if (failure) {
      throw failure.reason;
    }

    return results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
  }

  private async sendPart(
    file: LocalFile,
    target: MultipartTarget,
    partNumber: number,
  ): Promise<CompletedPart> {
    if (target.failed.value) {
      throw new Error(`Skipped part ${partNumber} after an earlier part failed`);
    }

    const start = (partNumber - 1) * target.partSize;
    const end = Math.min(start + target.partSize, file.sizeBytes);
    const { storage } = this.options;

    try {
      const etag = await storage.uploadPart({
        bucket: storage.buckets.originals,
        key: target.key,
        uploadId: target.uploadId,
        partNumber,
        body: createReadStream(file.path, { start, end: end - 1 }),
        contentLength: end - start,
      });

      return { partNumber, etag };
    } catch (error) {
      target.failed.value = true;
      throw error;
    }
  }
}

export { StorageTransfer };

export type { LocalFile, TransferOptions };
