import type { ProcessVideoJob } from '@platform/contracts';
import type { GetMessage } from 'amqplib';

import type { RabbitConnection } from './connection.js';
import { parseJobMessage } from './parse-job.js';
import { publishToExchange } from './publisher.js';
import { EXCHANGES, QUEUES } from './topology.js';

interface QueueStats {
  readonly pending: number;
  readonly retrying: number;
  readonly dead: number;
  readonly consumers: number;
}

async function getQueueStats(rabbit: RabbitConnection): Promise<QueueStats> {
  const channel = rabbit.publishChannel;
  const [process, retry, dead] = await Promise.all([
    channel.checkQueue(QUEUES.process),
    channel.checkQueue(QUEUES.retry),
    channel.checkQueue(QUEUES.dead),
  ]);

  return {
    pending: process.messageCount,
    retrying: retry.messageCount,
    dead: dead.messageCount,
    consumers: process.consumerCount,
  };
}

async function republishFresh(rabbit: RabbitConnection, job: ProcessVideoJob): Promise<void> {
  const fresh = { ...job, attempt: 0 };

  await publishToExchange(
    rabbit.publishChannel,
    EXCHANGES.jobs,
    Buffer.from(JSON.stringify(fresh)),
    {
      messageId: job.messageId,
    },
  );
}

async function requeueDeadLetters(rabbit: RabbitConnection, jobId?: string): Promise<number> {
  const channel = await rabbit.createConsumerChannel(1);
  const skipped: GetMessage[] = [];
  let moved = 0;

  try {
    const { messageCount } = await channel.checkQueue(QUEUES.dead);

    for (let seen = 0; seen < messageCount; seen += 1) {
      const message = await channel.get(QUEUES.dead, { noAck: false });

      if (!message) {
        break;
      }

      const job = parseJobMessage(message);

      if (job && (!jobId || job.payload.jobId === jobId)) {
        await republishFresh(rabbit, job);
        channel.ack(message);
        moved += 1;
      } else {
        skipped.push(message);
      }
    }

    skipped.forEach((message) => channel.nack(message, false, true));
  } finally {
    await channel.close().catch(() => undefined);
  }

  return moved;
}

export { getQueueStats, requeueDeadLetters };

export type { QueueStats };
