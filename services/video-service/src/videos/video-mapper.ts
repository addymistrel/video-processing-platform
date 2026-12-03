import { JOB_TYPES } from '@platform/contracts';
import type { VideoDetails, VideoSummary } from '@platform/contracts';
import type { ProcessingJob, Video, VideoRendition } from '@platform/db';

function isoOrNull(date: Date | null): string | null {
  return date ? date.toISOString() : null;
}

function thumbnailPath(video: Video): string | null {
  return video.thumbnailKey ? `/thumbnails/${video.id}.jpg` : null;
}

function streamPath(video: Video): string | null {
  return video.status === 'READY' && video.masterPlaylistKey
    ? `/streams/${video.id}/master.m3u8`
    : null;
}

function toSummary(video: Video): VideoSummary {
  return {
    id: video.id,
    ownerId: video.ownerId,
    title: video.title,
    status: video.status,
    sizeBytes: video.sizeBytes,
    durationSeconds: video.durationSeconds,
    width: video.width,
    height: video.height,
    viewCount: video.viewCount,
    downloadCount: video.downloadCount,
    thumbnailUrl: thumbnailPath(video),
    streamUrl: streamPath(video),
    createdAt: video.createdAt.toISOString(),
  };
}

function toJob(job: ProcessingJob): VideoDetails['jobs'][number] {
  return {
    id: job.id,
    type: job.type,
    status: job.status,
    progress: job.progress,
    attempts: job.attempts,
    lastError: job.lastError,
    startedAt: isoOrNull(job.startedAt),
    finishedAt: isoOrNull(job.finishedAt),
  };
}

function toRendition(rendition: VideoRendition): VideoDetails['renditions'][number] {
  return {
    rendition: rendition.rendition,
    width: rendition.width,
    height: rendition.height,
    bitrate: rendition.bitrate,
    sizeBytes: rendition.sizeBytes,
  };
}

function toDetails(
  video: Video,
  renditions: readonly VideoRendition[],
  jobs: readonly ProcessingJob[],
): VideoDetails {
  const ordered = [...jobs].sort((a, b) => JOB_TYPES.indexOf(a.type) - JOB_TYPES.indexOf(b.type));

  return {
    ...toSummary(video),
    originalFilename: video.originalFilename,
    contentType: video.contentType,
    videoCodec: video.videoCodec,
    audioCodec: video.audioCodec,
    bitrate: video.bitrate,
    processingStartedAt: isoOrNull(video.processingStartedAt),
    processedAt: isoOrNull(video.processedAt),
    updatedAt: video.updatedAt.toISOString(),
    renditions: renditions.map(toRendition),
    jobs: ordered.map(toJob),
  };
}

export { toDetails, toSummary };
