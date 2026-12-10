import { stat } from 'node:fs/promises';
import { join } from 'node:path';

import type { Video } from '@platform/db';
import { NonRetryableJobError } from '@platform/messaging';
import type { Storage } from '@platform/storage';
import { renditionFileKey, renditionPlaylistKey } from '@platform/storage';

import type { RenditionOutput } from '../../media/ffmpeg-args.js';
import type { MediaTools } from '../../media/media-tools.js';
import type { RenditionPlan } from '../../media/rendition-ladder.js';
import { planRenditions } from '../../media/rendition-ladder.js';
import type { RenditionRepository } from '../rendition-repository.js';
import type { StepHandler } from '../step.js';

const ENCODE_SHARE = 90;

interface TranscodeStepDependencies {
  readonly tools: MediaTools;
  readonly storage: Storage;
  readonly renditions: RenditionRepository;
}

function plansFor(video: Video): RenditionPlan[] {
  if (!video.width || !video.height) {
    throw new NonRetryableJobError('Video has no resolution; the probe step did not run');
  }

  return planRenditions(video.width, video.height);
}

async function storeRendition(
  deps: TranscodeStepDependencies,
  video: Video,
  output: RenditionOutput,
): Promise<void> {
  const { plan, path } = output;
  const { size } = await stat(path);

  await deps.storage.uploadFile(
    deps.storage.buckets.processed,
    renditionFileKey(video.id, plan.rendition),
    path,
    'video/mp4',
  );
  await deps.renditions.save({
    videoId: video.id,
    rendition: plan.rendition,
    width: plan.width,
    height: plan.height,
    bitrate: plan.bandwidth,
    playlistKey: renditionPlaylistKey(video.id, plan.rendition),
    sizeBytes: size,
  });
}

function createTranscodeStep(deps: TranscodeStepDependencies): StepHandler {
  return async ({ video, sourceUrl, workDir, reportProgress }) => {
    const outputs = plansFor(video).map((plan) => ({
      plan,
      path: join(workDir, `${plan.rendition}.mp4`),
    }));

    await deps.tools.transcode({
      source: sourceUrl,
      outputs,
      durationSeconds: video.durationSeconds,
      onProgress: (percent) => void reportProgress((percent * ENCODE_SHARE) / 100).catch(() => {}),
    });
    await reportProgress(ENCODE_SHARE);

    for (const output of outputs) {
      await storeRendition(deps, video, output);
    }
  };
}

export { createTranscodeStep };

export type { TranscodeStepDependencies };
