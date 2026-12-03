import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { bearer, createTestContext, USERS } from './helpers.js';

describe('GET /api/v1/jobs', () => {
  it('is for admins only', async () => {
    const { app } = createTestContext();

    expect((await request(app).get('/api/v1/jobs')).status).toBe(401);
    expect((await request(app).get('/api/v1/jobs').set(bearer('alice'))).status).toBe(403);
  });

  it('lists jobs with filters and the video title', async () => {
    const context = createTestContext();

    context.jobs.add('PROBE', 'SUCCEEDED');
    context.jobs.add('TRANSCODE', 'DEAD', { title: 'Broken clip' });

    const response = await request(context.app)
      .get('/api/v1/jobs?status=DEAD')
      .set(bearer('admin'));

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ page: 1, limit: 20, total: 1 });
    expect(response.body.items[0]).toMatchObject({
      type: 'TRANSCODE',
      status: 'DEAD',
      videoTitle: 'Broken clip',
      lastError: 'ffmpeg exited with code 1',
    });
  });

  it('rejects unknown filters', async () => {
    const { app } = createTestContext();

    expect((await request(app).get('/api/v1/jobs?status=LOST').set(bearer('admin'))).status).toBe(
      400,
    );
  });
});

describe('GET /api/v1/jobs/:id', () => {
  it('lets the video owner and admins read a job', async () => {
    const context = createTestContext();
    const job = context.jobs.add('HLS', 'RUNNING');
    const path = `/api/v1/jobs/${job.id}`;

    expect((await request(context.app).get(path).set(bearer('alice'))).status).toBe(200);
    expect((await request(context.app).get(path).set(bearer('admin'))).status).toBe(200);
    expect((await request(context.app).get(path).set(bearer('bob'))).status).toBe(404);
  });
});

describe('POST /api/v1/jobs/:id/retries', () => {
  it('moves the dead-lettered message back and resets the job and video', async () => {
    const context = createTestContext();
    const job = context.jobs.add('TRANSCODE', 'DEAD');

    context.queue.dead.add(job.id);

    const response = await request(context.app)
      .post(`/api/v1/jobs/${job.id}/retries`)
      .set(bearer('alice'));

    expect(response.status).toBe(202);
    expect(response.body).toMatchObject({
      source: 'dead-letter-queue',
      job: { status: 'PENDING', progress: 0, lastError: null },
    });
    expect(context.queue.published).toEqual([]);
    expect(context.jobs.videoStatus.get(job.videoId)).toBe('QUEUED');
  });

  it('publishes a new message when the dead letter is gone', async () => {
    const context = createTestContext();
    const job = context.jobs.add('HLS', 'DEAD');
    const response = await request(context.app)
      .post(`/api/v1/jobs/${job.id}/retries`)
      .set(bearer('admin'));

    expect(response.body.source).toBe('new-message');
    expect(context.queue.published).toEqual([
      { jobId: job.id, videoId: job.videoId, jobType: 'HLS', objectKey: 'k/clip.mp4' },
    ]);
  });

  it('only retries dead jobs', async () => {
    const context = createTestContext();
    const job = context.jobs.add('PROBE', 'FAILED');
    const response = await request(context.app)
      .post(`/api/v1/jobs/${job.id}/retries`)
      .set(bearer('admin'));

    expect(response.status).toBe(409);
    expect(response.body.error.message).toContain('FAILED');
  });

  it('puts the job back to DEAD when it cannot be queued', async () => {
    const context = createTestContext();
    const job = context.jobs.add('HLS', 'DEAD');

    context.queue.failPublish = true;

    const response = await request(context.app)
      .post(`/api/v1/jobs/${job.id}/retries`)
      .set(bearer('admin'));

    expect(response.status).toBe(500);
    expect(context.jobs.rows.get(job.id)?.job.status).toBe('DEAD');
    expect(context.jobs.videoStatus.get(job.videoId)).toBe('FAILED');
  });

  it('hides other users jobs', async () => {
    const context = createTestContext();
    const job = context.jobs.add('HLS', 'DEAD', { ownerId: USERS['bob']!.id });
    const response = await request(context.app)
      .post(`/api/v1/jobs/${job.id}/retries`)
      .set(bearer('alice'));

    expect(response.status).toBe(404);
  });
});

describe('GET /api/v1/job-stats', () => {
  it('combines table counts with queue depth for admins', async () => {
    const context = createTestContext();

    context.queue.dead.add('x');

    const response = await request(context.app).get('/api/v1/job-stats').set(bearer('admin'));

    expect(response.status).toBe(200);
    expect(response.body.byStatus.DEAD).toBe(1);
    expect(response.body.queue).toEqual({ pending: 2, retrying: 1, dead: 1, consumers: 4 });
    expect((await request(context.app).get('/api/v1/job-stats').set(bearer('bob'))).status).toBe(
      403,
    );
  });
});

describe('docs', () => {
  it('serves the OpenAPI document', async () => {
    const { app } = createTestContext();
    const response = await request(app).get('/openapi.json');

    expect(Object.keys(response.body.paths)).toContain('/api/v1/jobs/{id}/retries');
  });
});
