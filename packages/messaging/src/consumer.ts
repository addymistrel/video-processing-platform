import type { ProcessVideoJob } from '@platform/contracts';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';

import type { RabbitConnection } from './connection.js';
import { parseJobMessage } from './parse-job.js';
import { publishToExchange } from './publisher.js';
import { DEFAULT_MAX_ATTEMPTS, decideRetry, describeError } from './retry-policy.js';
import { EXCHANGES, QUEUES } from './topology.js';

interface ConsumerLogger {
  readonly info: (data: object, message?: string) => void;
  readonly warn: (data: object, message?: string) => void;
  readonly error: (data: object, message?: string) => void;
}

interface JobContext {
  readonly attempt: number;
  readonly maxAttempts: number;
  readonly isLastAttempt: boolean;
}

interface ConsumeJobsOptions {
  readonly prefetch?: number;
  readonly maxAttempts?: number;
  readonly handler: (job: ProcessVideoJob, context: JobContext) => Promise<void>;
  readonly onRetry?: (job: ProcessVideoJob, error: unknown) => Promise<void>;
  readonly onDead?: (job: ProcessVideoJob, error: unknown) => Promise<void>;
  readonly logger?: ConsumerLogger;
}

interface JobConsumer {
  readonly stop: () => Promise<void>;
}

const DEFAULT_PREFETCH = 1;

async function runHook(
  hook: ((job: ProcessVideoJob, error: unknown) => Promise<void>) | undefined,
  job: ProcessVideoJob,
  error: unknown,
  logger: ConsumerLogger | undefined,
): Promise<void> {
  try {
    await hook?.(job, error);
  } catch (hookError) {
    logger?.error({ jobId: job.payload.jobId, err: describeError(hookError) }, 'job hook failed');
  }
}

async function sendToDeadLetters(
  channel: ConfirmChannel,
  body: Buffer,
  messageId: string | undefined,
  reason: string,
): Promise<void> {
  await publishToExchange(channel, EXCHANGES.dead, body, {
    messageId: messageId ?? 'unparseable',
    headers: { 'x-failure-reason': reason.slice(0, 500) },
  });
}

function toBuffer(job: ProcessVideoJob): Buffer {
  return Buffer.from(JSON.stringify(job));
}

async function handleFailure(
  rabbit: RabbitConnection,
  job: ProcessVideoJob,
  error: unknown,
  options: ConsumeJobsOptions,
): Promise<void> {
  const decision = decideRetry({
    attempt: job.attempt,
    maxAttempts: options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS,
    error,
  });
  const { publishChannel } = rabbit;

  if (decision.action === 'retry') {
    const next = { ...job, attempt: decision.nextAttempt };

    await publishToExchange(publishChannel, EXCHANGES.retry, toBuffer(next), {
      messageId: job.messageId,
    });
    await runHook(options.onRetry, job, error, options.logger);

    return;
  }

  await sendToDeadLetters(publishChannel, toBuffer(job), job.messageId, decision.reason);
  await runHook(options.onDead, job, error, options.logger);
}

async function processMessage(
  _channel: ConfirmChannel,
  rabbit: RabbitConnection,
  message: ConsumeMessage,
  options: ConsumeJobsOptions,
): Promise<void> {
  const job = parseJobMessage(message);

  if (!job) {
    await sendToDeadLetters(rabbit.publishChannel, message.content, undefined, 'invalid message');
    options.logger?.warn(
      { messageId: message.properties.messageId },
      'dead-lettered invalid message',
    );

    return;
  }

  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const context = {
    attempt: job.attempt,
    maxAttempts,
    isLastAttempt: job.attempt + 1 >= maxAttempts,
  };

  try {
    await options.handler(job, context);
  } catch (error) {
    options.logger?.warn({ jobId: job.payload.jobId, err: describeError(error) }, 'job failed');
    await handleFailure(rabbit, job, error, options);
  }
}

async function consumeJobs(
  rabbit: RabbitConnection,
  options: ConsumeJobsOptions,
): Promise<JobConsumer> {
  const channel = await rabbit.createConsumerChannel(options.prefetch ?? DEFAULT_PREFETCH);
  const inFlight = new Set<Promise<void>>();

  const { consumerTag } = await channel.consume(QUEUES.process, (message) => {
    if (!message) {
      return;
    }

    const task = processMessage(channel, rabbit, message, options)
      .then(() => channel.ack(message))
      // Publishing the retry/dead copy failed: put the original back so it is not lost.
      .catch(() => channel.nack(message, false, true))
      .finally(() => inFlight.delete(task));

    inFlight.add(task);
  });

  return {
    stop: async () => {
      await channel.cancel(consumerTag);
      await Promise.allSettled([...inFlight]);
      await channel.close().catch(() => undefined);
    },
  };
}

export { consumeJobs };

export type { ConsumeJobsOptions, ConsumerLogger, JobConsumer, JobContext };
