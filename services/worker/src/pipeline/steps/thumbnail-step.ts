import { join } from 'node:path';

import type { Storage } from '@platform/storage';
import { thumbnailObjectKey } from '@platform/storage';

import type { MediaTools } from '../../media/media-tools.js';
import { thumbnailOffset } from '../../media/media-tools.js';
import type { StepHandler } from '../step.js';
import type { VideoRepository } from '../video-repository.js';

const CAPTURED_PERCENT = 50;

interface ThumbnailStepDependencies {
  readonly tools: MediaTools;
  readonly storage: Storage;
  readonly videos: VideoRepository;
  readonly width: number;
}

function createThumbnailStep(deps: ThumbnailStepDependencies): StepHandler {
  return async ({ video, sourceUrl, workDir, reportProgress }) => {
    const outputPath = join(workDir, 'thumbnail.jpg');
    const key = thumbnailObjectKey(video.id);

    await deps.tools.captureFrame({
      source: sourceUrl,
      atSeconds: thumbnailOffset(video.durationSeconds),
      width: deps.width,
      outputPath,
    });
    await reportProgress(CAPTURED_PERCENT);
    await deps.storage.uploadFile(deps.storage.buckets.thumbnails, key, outputPath, 'image/jpeg');
    await deps.videos.saveThumbnail(video.id, key);
  };
}

export { createThumbnailStep };

export type { ThumbnailStepDependencies };
