import type { MediaTools } from '../../media/media-tools.js';
import type { StepHandler } from '../step.js';
import type { VideoRepository } from '../video-repository.js';

interface ProbeStepDependencies {
  readonly tools: MediaTools;
  readonly videos: VideoRepository;
}

function createProbeStep(deps: ProbeStepDependencies): StepHandler {
  return async ({ video, sourceUrl }) => {
    const info = await deps.tools.probe(sourceUrl);

    await deps.videos.saveMediaInfo(video.id, info);
  };
}

export { createProbeStep };

export type { ProbeStepDependencies };
