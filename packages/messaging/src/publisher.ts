import { randomUUID } from 'node:crypto';

import type { ProcessVideoJob } from '@platform/contracts';
import { EVENT_TYPES } from '@platform/contracts';
import type { ConfirmChannel } from 'amqplib';

import type { RabbitConnection } from './connection.js';
import { EXCHANGES, PROCESS_ROUTING_KEY } from './topology.js';

type NewJobInput = Pick<ProcessVideoJob, 'payload'> & { readonly traceId: string };

function publishToExchange(
  channel: ConfirmChannel,
  exchange: string,
  body: Buffer,
  options: { readonly messageId: string; readonly headers?: Record<string, string> },
): Promise<void> {
  return new Promise((resolve, reject) => {
    channel.publish(
      exchange,
      PROCESS_ROUTING_KEY,
      body,
      {
        persistent: true,
        contentType: 'application/json',
        messageId: options.messageId,
        headers: options.headers,
      },
      (error) => (error ? reject(error) : resolve()),
    );
  });
}

function buildJob(input: NewJobInput): ProcessVideoJob {
  return {
    type: EVENT_TYPES.videoProcess,
    messageId: randomUUID(),
    traceId: input.traceId,
    occurredAt: new Date().toISOString(),
    schemaVersion: 1,
    attempt: 0,
    payload: input.payload,
  };
}

async function publishJob(rabbit: RabbitConnection, input: NewJobInput): Promise<ProcessVideoJob> {
  const job = buildJob(input);

  await publishToExchange(rabbit.publishChannel, EXCHANGES.jobs, Buffer.from(JSON.stringify(job)), {
    messageId: job.messageId,
  });

  return job;
}

export { buildJob, publishJob, publishToExchange };

export type { NewJobInput };
