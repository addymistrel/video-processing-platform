import { NonRetryableJobError } from '@platform/messaging';

import type { MediaInfo } from './probe-output.js';
import { parseProbeOutput } from './probe-output.js';
import { ProcessError, runProcess } from './run-process.js';

const UNREADABLE_MEDIA_PATTERN = /Invalid data found|moov atom not found|no streams/i;
const THUMBNAIL_POSITION = 0.1;
const MAX_THUMBNAIL_OFFSET_SECONDS = 10;
const JPEG_QUALITY = '3';

interface CaptureFrameOptions {
  readonly source: string;
  readonly atSeconds: number;
  readonly width: number;
  readonly outputPath: string;
}

interface MediaTools {
  readonly probe: (source: string) => Promise<MediaInfo>;
  readonly captureFrame: (options: CaptureFrameOptions) => Promise<void>;
}

interface FfmpegToolsOptions {
  readonly ffmpegPath: string;
  readonly ffprobePath: string;
  readonly probeTimeoutMs: number;
  readonly thumbnailTimeoutMs: number;
}

function thumbnailOffset(durationSeconds: number | null): number {
  if (!durationSeconds) {
    return 0;
  }

  return Math.min(durationSeconds * THUMBNAIL_POSITION, MAX_THUMBNAIL_OFFSET_SECONDS);
}

function rejectUnreadableMedia(error: unknown): never {
  if (error instanceof ProcessError && UNREADABLE_MEDIA_PATTERN.test(error.stderr)) {
    throw new NonRetryableJobError(`Unreadable video file: ${error.stderr}`, { cause: error });
  }

  throw error;
}

function probeArgs(source: string): string[] {
  return ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', source];
}

function captureFrameArgs(options: CaptureFrameOptions): string[] {
  return [
    ...['-hide_banner', '-loglevel', 'error', '-y'],
    ...['-ss', options.atSeconds.toFixed(3), '-i', options.source],
    ...['-frames:v', '1', '-vf', `scale=${options.width}:-2`, '-q:v', JPEG_QUALITY],
    options.outputPath,
  ];
}

function createFfmpegTools(options: FfmpegToolsOptions): MediaTools {
  return {
    probe: async (source) => {
      const { stdout } = await runProcess({
        command: options.ffprobePath,
        args: probeArgs(source),
        timeoutMs: options.probeTimeoutMs,
        redact: [source],
      }).catch(rejectUnreadableMedia);

      return parseProbeOutput(stdout);
    },
    captureFrame: async (frame) => {
      await runProcess({
        command: options.ffmpegPath,
        args: captureFrameArgs(frame),
        timeoutMs: options.thumbnailTimeoutMs,
        redact: [frame.source],
      });
    },
  };
}

export { captureFrameArgs, createFfmpegTools, probeArgs, thumbnailOffset };

export type { CaptureFrameOptions, FfmpegToolsOptions, MediaTools };
