import type { ChannelModel, ConfirmChannel } from 'amqplib';
import amqp from 'amqplib';

import type { TopologyOptions } from './topology.js';
import { assertTopology } from './topology.js';

interface ConnectOptions extends TopologyOptions {
  readonly url: string;
  readonly onUnexpectedClose?: (error?: Error) => void;
}

interface RabbitConnection {
  readonly publishChannel: ConfirmChannel;
  readonly createConsumerChannel: (prefetch: number) => Promise<ConfirmChannel>;
  readonly ping: () => Promise<void>;
  readonly close: () => Promise<void>;
}

async function connectRabbit(options: ConnectOptions): Promise<RabbitConnection> {
  const connection = await amqp.connect(options.url);
  let closing = false;

  connection.on('error', () => undefined);
  connection.on('close', (error?: Error) => {
    if (!closing) {
      options.onUnexpectedClose?.(error);
    }
  });

  const publishChannel = await connection.createConfirmChannel();

  await assertTopology(publishChannel, options);

  return buildHandle(connection, publishChannel, () => {
    closing = true;
  });
}

function buildHandle(
  connection: ChannelModel,
  publishChannel: ConfirmChannel,
  markClosing: () => void,
): RabbitConnection {
  return {
    publishChannel,
    createConsumerChannel: async (prefetch) => {
      const channel = await connection.createConfirmChannel();

      await channel.prefetch(prefetch);

      return channel;
    },
    ping: async () => {
      const probe = await connection.createChannel();

      await probe.close();
    },
    close: async () => {
      markClosing();
      await publishChannel.close().catch(() => undefined);
      await connection.close().catch(() => undefined);
    },
  };
}

export { connectRabbit };

export type { ConnectOptions, RabbitConnection };
