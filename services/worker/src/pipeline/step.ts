import type { JobType } from '@platform/contracts';
import type { Video } from '@platform/db';

interface StepInput {
  readonly video: Video;
  /** Presigned URL ffmpeg/ffprobe read the original from (range requests, no full download). */
  readonly sourceUrl: string;
  /** Private scratch folder for this job; removed when the step ends. */
  readonly workDir: string;
  readonly reportProgress: (percent: number) => Promise<void>;
}

type StepHandler = (input: StepInput) => Promise<void>;

type StepHandlers = ReadonlyMap<JobType, StepHandler>;

export type { StepHandler, StepHandlers, StepInput };
