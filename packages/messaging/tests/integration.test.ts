import { randomUUID } from 'node:crypto';

import type { ProcessVideoJob } from '@platform/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JobConsumer, RabbitConnection } from '../src/index.js';
import {
  connectRabbit,
  consumeJobs,
  getQueueStats,
  NonRetryableJobError,
  publishJob,
  QUEUES,
  requeueDeadLetters,
} from '../src/index.js';

const url = process.env['RABBITMQ_TEST_URL'];
const RETRY_DELAY_MS = 1000;
const WAIT_MS = 15_000;

function newJob(): { readonly traceId: string; readonly payload: ProcessVideoJob['payload'] } {
  return {
    traceId: 'test-trace',
    payload: {
      jobId: randomUUID(),
      videoId: randomUUID(),
      jobType: 'PROBE',
      objectKey: 'video/original.mp4',
    },
  };
}

async function waitFor(check: () => boolean | Promise<boolean>): Promise<void> {
  const deadline = Date.now() + WAIT_MS;

  while (Date.now() < deadline) {
    if (await check()) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  throw new Error('Timed out waiting for condition');
}

describe.skipIf(!url)('RabbitMQ job flow (needs a running broker)', () => {
  let rabbit: RabbitConnection;
  let consumer: JobConsumer | undefined;

  beforeAll(async () => {
    rabbit = await connectRabbit({ url: url as string, retryDelayMs: RETRY_DELAY_MS });
    await rabbit.publishChannel.purgeQueue(QUEUES.process);
    await rabbit.publishChannel.purgeQueue(QUEUES.retry);
    await rabbit.publishChannel.purgeQueue(QUEUES.dead);
  });

  afterAll(async () => {
    await consumer?.stop();
    await rabbit.close();
  });

  it('delivers a job, retries a failure, then succeeds', async () => {
    const attempts: number[] = [];

    consumer = await consumeJobs(rabbit, {
      maxAttempts: 3,
      handler: async (job) => {
        attempts.push(job.attempt);

        if (job.attempt === 0) {
          throw new Error('transient failure');
        }
      },
    });

    await publishJob(rabbit, newJob());
    await waitFor(() => attempts.length === 2);
    await consumer.stop();
    consumer = undefined;

    expect(attempts).toEqual([0, 1]);
  });

  it('moves a job to the dead-letter queue after the last attempt and can requeue it', async () => {
    const deadJobs: string[] = [];
    let handled = 0;

    consumer = await consumeJobs(rabbit, {
      maxAttempts: 2,
      handler: async () => {
        handled += 1;
        throw new Error('always fails');
      },
      onDead: async (job) => {
        deadJobs.push(job.payload.jobId);
      },
    });

    const job = await publishJob(rabbit, newJob());

    await waitFor(() => deadJobs.length === 1);

    expect(handled).toBe(2);
    expect(deadJobs).toEqual([job.payload.jobId]);
    expect((await getQueueStats(rabbit)).dead).toBe(1);

    expect(await requeueDeadLetters(rabbit, randomUUID())).toBe(0);
    expect(await requeueDeadLetters(rabbit, job.payload.jobId)).toBe(1);
    await waitFor(() => handled === 4);
    await waitFor(() => deadJobs.length === 2);
    await consumer.stop();
    consumer = undefined;
  });

  it('dead-letters non-retryable failures without retrying', async () => {
    await rabbit.publishChannel.purgeQueue(QUEUES.dead);
    let handled = 0;

    consumer = await consumeJobs(rabbit, {
      maxAttempts: 5,
      handler: async () => {
        handled += 1;
        throw new NonRetryableJobError('corrupt file');
      },
    });

    await publishJob(rabbit, newJob());
    await waitFor(async () => (await getQueueStats(rabbit)).dead === 1);
    await consumer.stop();
    consumer = undefined;

    expect(handled).toBe(1);
  });
});
