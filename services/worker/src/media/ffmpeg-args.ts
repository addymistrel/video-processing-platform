import { join } from 'node:path';

import type { RenditionPlan } from './rendition-ladder.js';
import { AUDIO_BITRATE_KBPS } from './rendition-ladder.js';

const KEYFRAME_INTERVAL_SECONDS = 2;
const HLS_SEGMENT_SECONDS = 6;
const HLS_PLAYLIST_NAME = 'index.m3u8';
const MAX_RATE_FACTOR = 1.07;
const BUFFER_FACTOR = 1.5;

interface RenditionOutput {
  readonly plan: RenditionPlan;
  readonly path: string;
}

interface TranscodeArgsOptions {
  readonly source: string;
  readonly outputs: readonly RenditionOutput[];
  readonly preset: string;
}

const QUIET_ARGS = ['-hide_banner', '-loglevel', 'error', '-y'];

function renditionOutputArgs(output: RenditionOutput, preset: string): string[] {
  const { width, height, videoBitrateKbps: kbps } = output.plan;

  return [
    ...['-map', '0:v:0', '-map', '0:a:0?'],
    ...['-vf', `scale=${width}:${height}`, '-c:v', 'libx264', '-preset', preset],
    ...['-profile:v', 'high', '-pix_fmt', 'yuv420p'],
    ...['-b:v', `${kbps}k`, '-maxrate', `${Math.round(kbps * MAX_RATE_FACTOR)}k`],
    ...['-bufsize', `${Math.round(kbps * BUFFER_FACTOR)}k`],
    ...[
      '-force_key_frames',
      `expr:gte(t,n_forced*${KEYFRAME_INTERVAL_SECONDS})`,
      '-sc_threshold',
      '0',
    ],
    ...['-c:a', 'aac', '-b:a', `${AUDIO_BITRATE_KBPS}k`, '-ac', '2'],
    ...['-movflags', '+faststart', output.path],
  ];
}

function transcodeArgs(options: TranscodeArgsOptions): string[] {
  return [
    ...QUIET_ARGS,
    ...['-nostats', '-progress', 'pipe:1', '-i', options.source],
    ...options.outputs.flatMap((output) => renditionOutputArgs(output, options.preset)),
  ];
}

function segmentArgs(source: string, outputDir: string): string[] {
  return [
    ...QUIET_ARGS,
    ...['-i', source, '-map', '0', '-c', 'copy', '-f', 'hls'],
    ...['-hls_time', String(HLS_SEGMENT_SECONDS), '-hls_playlist_type', 'vod'],
    ...['-hls_segment_filename', join(outputDir, 'segment-%04d.ts')],
    join(outputDir, HLS_PLAYLIST_NAME),
  ];
}

function parseProgressSeconds(line: string): number | null {
  const match = /^out_time_us=(\d+)$/.exec(line);

  return match ? Number(match[1]) / 1_000_000 : null;
}

export { HLS_PLAYLIST_NAME, parseProgressSeconds, segmentArgs, transcodeArgs };

export type { RenditionOutput, TranscodeArgsOptions };
