import { MAX_PART_COUNT } from '@platform/contracts';

interface UploadPlan {
  readonly partSize: number;
  readonly partCount: number;
}

function planUpload(sizeBytes: number, preferredPartSize: number): UploadPlan {
  const minimumPartSize = Math.ceil(sizeBytes / MAX_PART_COUNT);
  const partSize = Math.max(preferredPartSize, minimumPartSize);

  return { partSize, partCount: Math.ceil(sizeBytes / partSize) };
}

export { planUpload };

export type { UploadPlan };
