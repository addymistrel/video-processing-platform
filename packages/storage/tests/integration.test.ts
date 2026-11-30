import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { Storage } from '../src/index.js';
import { createStorage } from '../src/index.js';

const endpoint = process.env['S3_TEST_ENDPOINT'];
const MIN_PART_BYTES = 5 * 1024 * 1024;

describe.skipIf(!endpoint)('object storage (needs a running S3 service)', () => {
  let storage: Storage;
  let workDir: string;
  const videoId = randomUUID();

  beforeAll(async () => {
    workDir = await mkdtemp(join(tmpdir(), 'storage-test-'));
    storage = createStorage({
      endpoint: endpoint as string,
      publicEndpoint: endpoint as string,
      region: 'us-east-1',
      accessKey: process.env['S3_TEST_ACCESS_KEY'] ?? '',
      secretKey: process.env['S3_TEST_SECRET_KEY'] ?? '',
      forcePathStyle: true,
      buckets: { originals: 'originals', processed: 'processed', thumbnails: 'thumbnails' },
    });
  });

  afterAll(async () => {
    await storage.deletePrefix('originals', videoId);
    storage.close();
    await rm(workDir, { recursive: true, force: true });
  });

  it('reports the bucket as reachable', async () => {
    await expect(storage.ping()).resolves.toBeUndefined();
  });

  it('uploads a file, reads it back and deletes it', async () => {
    const source = join(workDir, 'source.txt');
    const target = join(workDir, 'target.txt');
    const key = `${videoId}/hello.txt`;

    await writeFile(source, 'hello storage');
    await storage.uploadFile('originals', key, source, 'text/plain');
    await storage.downloadToFile('originals', key, target);

    expect(await readFile(target, 'utf8')).toBe('hello storage');
    expect((await storage.headObject('originals', key))?.sizeBytes).toBe(13);

    await storage.deleteObject('originals', key);

    expect(await storage.headObject('originals', key)).toBeNull();
  });

  it('completes a multipart upload through presigned part urls', async () => {
    const key = `${videoId}/multipart.bin`;
    const uploadId = await storage.createMultipartUpload('originals', key, 'video/mp4');
    const parts = [];

    for (const partNumber of [1, 2]) {
      const url = await storage.presignUploadPart({
        bucket: 'originals',
        key,
        uploadId,
        partNumber,
      });
      const body = Buffer.alloc(partNumber === 1 ? MIN_PART_BYTES : 1024, partNumber);
      const response = await fetch(url, { method: 'PUT', body });
      const etag = response.headers.get('etag');

      expect(response.ok).toBe(true);
      parts.push({ partNumber, etag: etag as string });
    }

    await storage.completeMultipartUpload('originals', key, uploadId, parts);

    expect((await storage.headObject('originals', key))?.sizeBytes).toBe(MIN_PART_BYTES + 1024);
  });

  it('serves objects through a presigned download url', async () => {
    const key = `${videoId}/download.txt`;
    const source = join(workDir, 'download.txt');

    await writeFile(source, 'download me');
    await storage.uploadFile('originals', key, source, 'text/plain');

    const url = await storage.presignGetUrl({
      bucket: 'originals',
      key,
      downloadFilename: 'a b.txt',
    });
    const response = await fetch(url);

    expect(await response.text()).toBe('download me');
    expect(response.headers.get('content-disposition')).toContain('attachment');
  });
});
