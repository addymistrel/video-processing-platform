import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { Video, VideoRendition } from '@platform/db';
import { NonRetryableJobError } from '@platform/messaging';
import type { Storage } from '@platform/storage';
import { hlsPrefix, masterPlaylistKey, renditionFileKey, renditionPrefix } from '@platform/storage';

import { HLS_PLAYLIST_NAME } from '../../media/ffmpeg-args.js';
import { buildMasterPlaylist } from '../../media/master-playlist.js';
import type { MediaTools } from '../../media/media-tools.js';
import type { RenditionRepository } from '../rendition-repository.js';
import type { StepHandler } from '../step.js';
import { uploadDirectory } from '../upload-directory.js';
import type { VideoRepository } from '../video-repository.js';

const MASTER_PLAYLIST_NAME = 'master.m3u8';

interface HlsStepDependencies {
  readonly tools: MediaTools;
  readonly storage: Storage;
  readonly videos: VideoRepository;
  readonly renditions: RenditionRepository;
  readonly sourceUrlTtlSeconds: number;
}

async function segmentRendition(
  deps: HlsStepDependencies,
  video: Video,
  rendition: VideoRendition,
  workDir: string,
): Promise<void> {
  const { storage } = deps;
  const outputDir = join(workDir, rendition.rendition);
  const source = await storage.presignGetUrl({
    bucket: storage.buckets.processed,
    key: renditionFileKey(video.id, rendition.rendition),
    expiresInSeconds: deps.sourceUrlTtlSeconds,
  });

  await mkdir(outputDir, { recursive: true });
  await deps.tools.segment({ source, outputDir });
  await uploadDirectory({
    storage,
    bucket: storage.buckets.processed,
    prefix: renditionPrefix(video.id, rendition.rendition),
    directory: outputDir,
  });
}

async function storeMasterPlaylist(
  deps: HlsStepDependencies,
  video: Video,
  renditions: readonly VideoRendition[],
  workDir: string,
): Promise<void> {
  const path = join(workDir, MASTER_PLAYLIST_NAME);
  const playlist = buildMasterPlaylist(
    renditions.map((rendition) => ({
      ...rendition,
      bandwidth: rendition.bitrate,
      playlistPath: `${rendition.rendition}/${HLS_PLAYLIST_NAME}`,
    })),
  );
  const key = masterPlaylistKey(video.id);

  await writeFile(path, playlist);
  await deps.storage.uploadFile(
    deps.storage.buckets.processed,
    key,
    path,
    'application/vnd.apple.mpegurl',
  );
  await deps.videos.saveMasterPlaylist(video.id, key);
}

function createHlsStep(deps: HlsStepDependencies): StepHandler {
  return async ({ video, workDir, reportProgress }) => {
    const renditions = await deps.renditions.listByVideo(video.id);

    if (renditions.length === 0) {
      throw new NonRetryableJobError('Video has no renditions; the transcode step did not run');
    }

    await deps.storage.deletePrefix(deps.storage.buckets.processed, `${hlsPrefix(video.id)}/`);

    for (const [index, rendition] of renditions.entries()) {
      await segmentRendition(deps, video, rendition, workDir);
      await reportProgress(((index + 1) / (renditions.length + 1)) * 100);
    }

    await storeMasterPlaylist(deps, video, renditions, workDir);
  };
}

export { createHlsStep };

export type { HlsStepDependencies };
