import type { Channel } from 'amqplib';

const EXCHANGES = {
  jobs: 'video.jobs',
  retry: 'video.jobs.retry',
  dead: 'video.jobs.dead',
} as const;

const QUEUES = {
  process: 'video.process',
  retry: 'video.process.retry',
  dead: 'video.process.dlq',
} as const;

const PROCESS_ROUTING_KEY = 'process';

const DEFAULT_RETRY_DELAY_MS = 15_000;

interface TopologyOptions {
  readonly retryDelayMs?: number;
}

async function assertTopology(channel: Channel, options: TopologyOptions = {}): Promise<void> {
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;

  await Promise.all(
    Object.values(EXCHANGES).map((name) =>
      channel.assertExchange(name, 'direct', { durable: true }),
    ),
  );

  await channel.assertQueue(QUEUES.process, { durable: true });
  await channel.assertQueue(QUEUES.retry, {
    durable: true,
    arguments: {
      'x-message-ttl': retryDelayMs,
      'x-dead-letter-exchange': EXCHANGES.jobs,
      'x-dead-letter-routing-key': PROCESS_ROUTING_KEY,
    },
  });
  await channel.assertQueue(QUEUES.dead, { durable: true });

  await channel.bindQueue(QUEUES.process, EXCHANGES.jobs, PROCESS_ROUTING_KEY);
  await channel.bindQueue(QUEUES.retry, EXCHANGES.retry, PROCESS_ROUTING_KEY);
  await channel.bindQueue(QUEUES.dead, EXCHANGES.dead, PROCESS_ROUTING_KEY);
}

export { assertTopology, DEFAULT_RETRY_DELAY_MS, EXCHANGES, PROCESS_ROUTING_KEY, QUEUES };

export type { TopologyOptions };
