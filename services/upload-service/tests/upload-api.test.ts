import request from 'supertest';
import type { Test } from 'supertest';
import { describe, expect, it } from 'vitest';

import type { TestContext } from './helpers.js';
import { createTestContext } from './helpers.js';
import { planUpload } from '../src/transfers/upload-planner.js';

function bytes(size: number, fill = 1): Buffer {
  return Buffer.alloc(size, fill);
}

function upload(context: TestContext, files: readonly [string, Buffer][], token = 'alice'): Test {
  const call = request(context.app).post('/api/v1/uploads').set('Authorization', `Bearer ${token}`);

  for (const [name, data] of files) {
    call.attach('files', data, { filename: name, contentType: 'video/mp4' });
  }

  return call;
}

describe('planUpload', () => {
  it('grows the part size so the part count never exceeds 10000', () => {
    expect(planUpload(100, 16)).toEqual({ partSize: 16, partCount: 7 });
    expect(planUpload(1_000_000, 16).partCount).toBeLessThanOrEqual(10_000);
  });
});

describe('POST /api/v1/uploads', () => {
  it('requires authentication', async () => {
    const context = createTestContext();

    expect((await request(context.app).post('/api/v1/uploads')).status).toBe(401);
  });

  it('accepts several videos, stores them and queues one probe job each', async () => {
    const context = createTestContext();
    const response = await upload(context, [
      ['first.mp4', bytes(300, 1)],
      ['second.mp4', bytes(500, 2)],
    ]);

    expect(response.status).toBe(202);
    expect(response.body.uploads).toHaveLength(2);
    expect(response.body.uploads[0]).toMatchObject({ title: 'first', status: 'UPLOADING' });

    await context.uploadService.drain();

    expect(context.storage.objects.size).toBe(2);
    expect(context.published).toHaveLength(2);
    expect([...context.videos.rows.values()].map((video) => video.status)).toEqual([
      'QUEUED',
      'QUEUED',
    ]);
    expect(context.tempFiles()).toEqual([]);
  });

  it('sends files above the threshold in chunks and reassembles them in order', async () => {
    const context = createTestContext({ chunkThresholdBytes: 1024, partSizeBytes: 400 });
    const data = Buffer.from(Array.from({ length: 2000 }, (_, index) => index % 251));
    const { body } = await upload(context, [['big.mp4', data]]);

    await context.uploadService.drain();

    const key = `${body.uploads[0].id}/big.mp4`;

    expect(context.storage.parts.get(key)?.size).toBe(5);
    expect(context.storage.objects.get(key)?.equals(data)).toBe(true);
  });

  it('marks the video FAILED and aborts the multipart upload when a chunk fails', async () => {
    const context = createTestContext();

    context.storage.failPart = 2;

    const { body } = await upload(context, [['big.mp4', bytes(2000)]]);

    await context.uploadService.drain();

    expect(context.videos.rows.get(body.uploads[0].id)?.status).toBe('FAILED');
    expect(context.storage.aborted).toHaveLength(1);
    expect(context.published).toHaveLength(0);
    expect(context.tempFiles()).toEqual([]);
  });

  it('rejects requests over the file count or file size limits', async () => {
    const context = createTestContext({ maxFiles: 2, maxFileBytes: 1000 });
    const tooMany = await upload(context, [
      ['a.mp4', bytes(10)],
      ['b.mp4', bytes(10)],
      ['c.mp4', bytes(10)],
    ]);
    const tooLarge = await upload(context, [['big.mp4', bytes(1500)]]);

    expect(tooMany.status).toBe(400);
    expect(tooLarge.status).toBe(413);
    expect(context.videos.rows.size).toBe(0);
  });

  it('rejects non-video files and empty requests', async () => {
    const context = createTestContext();
    const notVideo = await request(context.app)
      .post('/api/v1/uploads')
      .set('Authorization', 'Bearer alice')
      .attach('files', bytes(10), { filename: 'notes.txt', contentType: 'text/plain' });
    const empty = await request(context.app)
      .post('/api/v1/uploads')
      .set('Authorization', 'Bearer alice')
      .field('title', 'nothing attached');

    expect(notVideo.status).toBe(400);
    expect(empty.status).toBe(400);
  });
});

describe('GET /api/v1/uploads/:id', () => {
  it('returns the status to the owner and hides it from others', async () => {
    const context = createTestContext();
    const { body } = await upload(context, [['clip.mp4', bytes(100)]]);
    const id = body.uploads[0].id;

    await context.uploadService.drain();

    const own = await request(context.app)
      .get(`/api/v1/uploads/${id}`)
      .set('Authorization', 'Bearer alice');
    const other = await request(context.app)
      .get(`/api/v1/uploads/${id}`)
      .set('Authorization', 'Bearer bob');

    expect(own.body).toMatchObject({ id, status: 'QUEUED', sizeBytes: 100 });
    expect(other.status).toBe(404);
  });
});

describe('API documentation', () => {
  it('documents a multi-file form upload', async () => {
    const context = createTestContext();
    const { body } = await request(context.app).get('/openapi.json');
    const form = body.paths['/api/v1/uploads'].post.requestBody.content['multipart/form-data'];

    expect(form.schema.properties.files.items.format).toBe('binary');
    expect(form.schema.properties.files.maxItems).toBe(3);
  });
});
