import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  baseEnvSchema,
  databaseEnvSchema,
  httpEnvSchema,
  objectStorageEnvSchema,
  rabbitEnvSchema,
} from '@platform/config';
import { z } from 'zod';

const SIX_HOURS_SECONDS = 6 * 60 * 60;
const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;
const X264_PRESETS = [
  'ultrafast',
  'superfast',
  'veryfast',
  'faster',
  'fast',
  'medium',
  'slow',
  'slower',
] as const;

const workerEnvSchema = z.object({
  WORKER_TEMP_DIR: z.string().min(1).default(join(tmpdir(), 'video-worker')),
  WORKER_SOURCE_URL_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(60)
    .max(SEVEN_DAYS_SECONDS)
    .default(SIX_HOURS_SECONDS),
  WORKER_PROBE_TIMEOUT_MS: z.coerce.number().int().min(1000).default(60_000),
  WORKER_THUMBNAIL_TIMEOUT_MS: z.coerce.number().int().min(1000).default(60_000),
  WORKER_THUMBNAIL_WIDTH: z.coerce.number().int().min(64).max(1920).default(640),
  WORKER_TRANSCODE_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(60_000)
    .default(2 * 60 * 60 * 1000),
  WORKER_HLS_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(10_000)
    .default(30 * 60 * 1000),
  WORKER_X264_PRESET: z.enum(X264_PRESETS).default('veryfast'),
  FFMPEG_PATH: z.string().min(1).default('ffmpeg'),
  FFPROBE_PATH: z.string().min(1).default('ffprobe'),
});

const workerServiceEnvSchema = baseEnvSchema
  .extend(httpEnvSchema.shape)
  .extend(databaseEnvSchema.shape)
  .extend(objectStorageEnvSchema.shape)
  .extend(rabbitEnvSchema.shape)
  .extend(workerEnvSchema.shape);

type WorkerConfig = z.output<typeof workerServiceEnvSchema>;

export { workerServiceEnvSchema };

export type { WorkerConfig };
