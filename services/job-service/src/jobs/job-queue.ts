import { randomUUID } from 'node:crypto';

import type { ProcessVideoJob } from '@platform/contracts';
import { getQueueStats, publishJob, requeueDeadLetters } from '@platform/messaging';
import type { QueueStats, RabbitConnection } from '@platform/messaging';
import { getRequestId } from '@platform/request-context';

type JobPayload = ProcessVideoJob['payload'];

interface JobQueue {
  readonly requeueDead: (jobId: string) => Promise<number>;
  readonly publish: (payload: JobPayload) => Promise<void>;
  readonly stats: () => Promise<QueueStats>;
}

function createJobQueue(rabbit: RabbitConnection): JobQueue {
  return {
    requeueDead: (jobId) => requeueDeadLetters(rabbit, jobId),
    publish: async (payload) => {
      await publishJob(rabbit, { traceId: getRequestId() ?? randomUUID(), payload });
    },
    stats: () => getQueueStats(rabbit),
  };
}

export { createJobQueue };

export type { JobPayload, JobQueue };
