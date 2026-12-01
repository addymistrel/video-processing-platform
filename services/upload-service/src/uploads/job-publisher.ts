import { randomUUID } from 'node:crypto';

import type { RabbitConnection } from '@platform/messaging';
import { publishJob } from '@platform/messaging';
import { getRequestId } from '@platform/request-context';

interface ProbeJobInput {
  readonly jobId: string;
  readonly videoId: string;
  readonly objectKey: string;
}

interface JobPublisher {
  readonly publishProbe: (input: ProbeJobInput) => Promise<void>;
}

function createJobPublisher(rabbit: RabbitConnection): JobPublisher {
  return {
    publishProbe: async (input) => {
      await publishJob(rabbit, {
        traceId: getRequestId() ?? randomUUID(),
        payload: { ...input, jobType: 'PROBE' },
      });
    },
  };
}

export { createJobPublisher };

export type { JobPublisher, ProbeJobInput };
