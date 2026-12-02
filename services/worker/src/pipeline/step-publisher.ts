import type { JobType } from '@platform/contracts';
import type { RabbitConnection } from '@platform/messaging';
import { publishJob } from '@platform/messaging';

interface NextStepInput {
  readonly traceId: string;
  readonly jobId: string;
  readonly videoId: string;
  readonly jobType: JobType;
  readonly objectKey: string;
}

interface StepPublisher {
  readonly publishStep: (input: NextStepInput) => Promise<void>;
}

function createStepPublisher(rabbit: RabbitConnection): StepPublisher {
  return {
    publishStep: async ({ traceId, ...payload }) => {
      await publishJob(rabbit, { traceId, payload });
    },
  };
}

export { createStepPublisher };

export type { NextStepInput, StepPublisher };
