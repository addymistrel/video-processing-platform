import type { Channel } from 'amqplib';
import { describe, expect, it, vi } from 'vitest';

import { assertTopology, EXCHANGES, QUEUES } from '../src/index.js';

function createFakeChannel(): {
  readonly channel: Channel;
  readonly assertQueue: ReturnType<typeof vi.fn>;
  readonly bindQueue: ReturnType<typeof vi.fn>;
} {
  const assertQueue = vi.fn().mockResolvedValue({});
  const bindQueue = vi.fn().mockResolvedValue({});
  const assertExchange = vi.fn().mockResolvedValue({});

  return {
    channel: { assertQueue, bindQueue, assertExchange } as unknown as Channel,
    assertQueue,
    bindQueue,
  };
}

describe('assertTopology', () => {
  it('routes expired retry messages back to the work exchange', async () => {
    const { channel, assertQueue } = createFakeChannel();

    await assertTopology(channel, { retryDelayMs: 5000 });

    expect(assertQueue).toHaveBeenCalledWith(QUEUES.retry, {
      durable: true,
      arguments: {
        'x-message-ttl': 5000,
        'x-dead-letter-exchange': EXCHANGES.jobs,
        'x-dead-letter-routing-key': 'process',
      },
    });
  });

  it('binds the work, retry and dead-letter queues to their own exchanges', async () => {
    const { channel, bindQueue } = createFakeChannel();

    await assertTopology(channel);

    expect(bindQueue).toHaveBeenCalledWith(QUEUES.process, EXCHANGES.jobs, 'process');
    expect(bindQueue).toHaveBeenCalledWith(QUEUES.retry, EXCHANGES.retry, 'process');
    expect(bindQueue).toHaveBeenCalledWith(QUEUES.dead, EXCHANGES.dead, 'process');
  });
});
