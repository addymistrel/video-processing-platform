import { randomUUID } from 'node:crypto';

import type { ProcessingJob, VideoRendition } from '@platform/db';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { STATS } from './fakes.js';
import { bearer, createTestContext, USERS } from './helpers.js';

const alice = USERS['alice']!;
const bob = USERS['bob']!;

describe('GET /api/v1/videos', () => {
  it('requires authentication', async () => {
    const { app } = createTestContext();

    expect((await request(app).get('/api/v1/videos')).status).toBe(401);
  });

  it('shows users only their own videos and admins every video', async () => {
    const context = createTestContext();

    context.videos.add({ ownerId: alice.id, title: 'Alice holiday' });
    context.videos.add({ ownerId: bob.id, title: 'Bob demo' });

    const mine = await request(context.app).get('/api/v1/videos').set(bearer('alice'));
    const all = await request(context.app).get('/api/v1/videos').set(bearer('admin'));

    expect(mine.status).toBe(200);
    expect(mine.body.items.map((item: { title: string }) => item.title)).toEqual(['Alice holiday']);
    expect(mine.body).toMatchObject({ page: 1, limit: 20, total: 1 });
    expect(all.body.total).toBe(2);
  });

  it('ignores ownerId for normal users', async () => {
    const context = createTestContext();

    context.videos.add({ ownerId: bob.id });

    const response = await request(context.app)
      .get(`/api/v1/videos?ownerId=${bob.id}`)
      .set(bearer('alice'));

    expect(response.body.total).toBe(0);
  });

  it('applies search, filters and pages', async () => {
    const context = createTestContext();

    context.videos.add({ ownerId: alice.id, title: 'Cat 1080', height: 1080 });
    context.videos.add({ ownerId: alice.id, title: 'Cat 480', height: 480 });
    context.videos.add({ ownerId: alice.id, title: 'Dog 1080', height: 1080 });

    const response = await request(context.app)
      .get('/api/v1/videos?q=cat&minHeight=720&limit=1')
      .set(bearer('alice'));

    expect(response.body.total).toBe(1);
    expect(response.body.items[0]).toMatchObject({
      title: 'Cat 1080',
      thumbnailUrl: expect.stringMatching(/^\/thumbnails\/.+\.jpg$/),
      streamUrl: expect.stringMatching(/^\/streams\/.+\/master\.m3u8$/),
    });
  });

  it('rejects invalid filters', async () => {
    const { app } = createTestContext();
    const response = await request(app)
      .get('/api/v1/videos?minHeight=1080&maxHeight=720&sort=nope')
      .set(bearer('alice'));

    expect(response.status).toBe(400);
  });
});

describe('GET /api/v1/videos/:id', () => {
  it('returns details with renditions and jobs in pipeline order', async () => {
    const context = createTestContext();
    const video = context.videos.add({ ownerId: alice.id });
    const job = (type: string): ProcessingJob =>
      ({
        id: randomUUID(),
        videoId: video.id,
        type,
        status: 'SUCCEEDED',
        progress: 100,
      }) as ProcessingJob;

    context.videos.jobs.push(job('HLS'), job('PROBE'));
    context.videos.renditions.push({
      videoId: video.id,
      rendition: '720p',
      width: 1280,
      height: 720,
      bitrate: 2_928_000,
      sizeBytes: 500,
    } as VideoRendition);

    const response = await request(context.app)
      .get(`/api/v1/videos/${video.id}`)
      .set(bearer('alice'));

    expect(response.status).toBe(200);
    expect(response.body.jobs.map((item: { type: string }) => item.type)).toEqual(['PROBE', 'HLS']);
    expect(response.body.renditions).toEqual([
      { rendition: '720p', width: 1280, height: 720, bitrate: 2_928_000, sizeBytes: 500 },
    ]);
  });

  it('hides other users videos and has no stream until ready', async () => {
    const context = createTestContext();
    const video = context.videos.add({ ownerId: alice.id, status: 'PROCESSING' });

    expect(
      (await request(context.app).get(`/api/v1/videos/${video.id}`).set(bearer('bob'))).status,
    ).toBe(404);

    const response = await request(context.app)
      .get(`/api/v1/videos/${video.id}`)
      .set(bearer('admin'));

    expect(response.body.streamUrl).toBeNull();
    expect(
      (await request(context.app).get('/api/v1/videos/not-a-uuid').set(bearer('alice'))).status,
    ).toBe(400);
  });
});

describe('PATCH /api/v1/videos/:id', () => {
  it('renames a video and validates the title', async () => {
    const context = createTestContext();
    const video = context.videos.add({ ownerId: alice.id });
    const path = `/api/v1/videos/${video.id}`;

    const renamed = await request(context.app)
      .patch(path)
      .set(bearer('alice'))
      .send({ title: ' Trip ' });
    const blank = await request(context.app).patch(path).set(bearer('alice')).send({ title: '' });
    const extra = await request(context.app)
      .patch(path)
      .set(bearer('alice'))
      .send({ title: 'a', x: 1 });

    expect(renamed.status).toBe(200);
    expect(renamed.body.title).toBe('Trip');
    expect(blank.status).toBe(400);
    expect(extra.status).toBe(400);
  });
});

describe('DELETE /api/v1/videos/:id', () => {
  it('deletes the files in every bucket and then the record', async () => {
    const context = createTestContext();
    const video = context.videos.add({ ownerId: alice.id });
    const response = await request(context.app)
      .delete(`/api/v1/videos/${video.id}`)
      .set(bearer('alice'));

    expect(response.status).toBe(204);
    expect(context.videos.rows.has(video.id)).toBe(false);
    expect(context.files.deletedPrefixes.sort()).toEqual(
      ['originals', 'processed', 'thumbnails'].map((bucket) => `${bucket}/${video.id}/`),
    );
  });

  it('refuses while the video is uploading or processing', async () => {
    const context = createTestContext();
    const video = context.videos.add({ ownerId: alice.id, status: 'PROCESSING' });
    const response = await request(context.app)
      .delete(`/api/v1/videos/${video.id}`)
      .set(bearer('admin'));

    expect(response.status).toBe(409);
    expect(context.files.deletedPrefixes).toEqual([]);
  });
});

describe('POST /api/v1/videos/:id/views', () => {
  it('counts views of ready videos only', async () => {
    const context = createTestContext();
    const ready = context.videos.add({ ownerId: alice.id });
    const queued = context.videos.add({ ownerId: alice.id, status: 'QUEUED' });

    expect(
      (await request(context.app).post(`/api/v1/videos/${ready.id}/views`).set(bearer('alice')))
        .status,
    ).toBe(204);
    expect(
      (await request(context.app).post(`/api/v1/videos/${queued.id}/views`).set(bearer('alice')))
        .status,
    ).toBe(409);
    expect(context.videos.rows.get(ready.id)?.viewCount).toBe(1);
  });
});

describe('POST /api/v1/videos/:id/downloads', () => {
  it('signs a link to the original and counts the download', async () => {
    const context = createTestContext();
    const video = context.videos.add({ ownerId: alice.id });

    context.files.existing.add(`originals/${video.originalKey}`);

    const response = await request(context.app)
      .post(`/api/v1/videos/${video.id}/downloads`)
      .set(bearer('alice'));

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      url: `http://storage/originals/${video.originalKey}?name=clip.mp4`,
      filename: 'clip.mp4',
    });
    expect(Date.parse(response.body.expiresAt)).toBeGreaterThan(Date.now());
    expect(context.videos.rows.get(video.id)?.downloadCount).toBe(1);
  });

  it('signs a link to a rendition MP4 and 404s for a missing one', async () => {
    const context = createTestContext();
    const video = context.videos.add({ ownerId: alice.id, title: 'My trip' });
    const path = `/api/v1/videos/${video.id}/downloads`;

    context.videos.renditions.push({ videoId: video.id, rendition: '480p' } as VideoRendition);
    context.files.existing.add(`processed/${video.id}/renditions/480p.mp4`);

    const found = await request(context.app)
      .post(path)
      .set(bearer('alice'))
      .send({ rendition: '480p' });
    const missing = await request(context.app)
      .post(path)
      .set(bearer('alice'))
      .send({ rendition: '1080p' });

    expect(found.status).toBe(201);
    expect(found.body.filename).toBe('My-trip-480p.mp4');
    expect(missing.status).toBe(404);
    expect(context.videos.rows.get(video.id)?.downloadCount).toBe(1);
  });

  it('returns 404 when the file is gone from storage', async () => {
    const context = createTestContext();
    const video = context.videos.add({ ownerId: alice.id });
    const response = await request(context.app)
      .post(`/api/v1/videos/${video.id}/downloads`)
      .set(bearer('alice'));

    expect(response.status).toBe(404);
  });
});

describe('GET /api/v1/video-stats', () => {
  it('is for admins only', async () => {
    const { app } = createTestContext();

    expect((await request(app).get('/api/v1/video-stats').set(bearer('alice'))).status).toBe(403);

    const response = await request(app).get('/api/v1/video-stats').set(bearer('admin'));

    expect(response.status).toBe(200);
    expect(response.body).toEqual(STATS);
  });
});

describe('docs', () => {
  it('serves the OpenAPI document', async () => {
    const { app } = createTestContext();
    const response = await request(app).get('/openapi.json');

    expect(Object.keys(response.body.paths)).toContain('/api/v1/videos/{id}/downloads');
  });
});
