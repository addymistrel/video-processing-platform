import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  baseEnvSchema,
  databaseEnvSchema,
  httpEnvSchema,
  jwtVerifyEnvSchema,
  objectStorageEnvSchema,
  rabbitEnvSchema,
} from '@platform/config';
import { z } from 'zod';

const MIB = 1024 * 1024;
const GIB = 1024 * MIB;
const MIN_PART_BYTES = 5 * MIB;
const MAX_SINGLE_PUT_BYTES = 5 * GIB;

const uploadEnvSchema = z.object({
  UPLOAD_MAX_FILES: z.coerce.number().int().min(1).max(100).default(10),
  UPLOAD_MAX_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(10 * GIB),
  UPLOAD_TEMP_DIR: z.string().min(1).default(join(tmpdir(), 'video-uploads')),
  UPLOAD_CHUNK_THRESHOLD_BYTES: z.coerce
    .number()
    .int()
    .min(MIN_PART_BYTES)
    .max(MAX_SINGLE_PUT_BYTES)
    .default(64 * MIB),
  UPLOAD_PART_SIZE_BYTES: z.coerce
    .number()
    .int()
    .min(MIN_PART_BYTES)
    .default(16 * MIB),
  UPLOAD_WORKERS_MIN: z.coerce.number().int().min(1).default(2),
  UPLOAD_WORKERS_MAX: z.coerce.number().int().min(1).default(8),
  UPLOAD_WORKER_IDLE_MS: z.coerce.number().int().min(1000).default(30_000),
});

const uploadServiceEnvSchema = baseEnvSchema
  .extend(httpEnvSchema.shape)
  .extend(databaseEnvSchema.shape)
  .extend(objectStorageEnvSchema.shape)
  .extend(rabbitEnvSchema.pick({ RABBITMQ_URL: true, RABBITMQ_RETRY_DELAY_MS: true }).shape)
  .extend(jwtVerifyEnvSchema.shape)
  .extend(uploadEnvSchema.shape)
  .refine((env) => env.UPLOAD_WORKERS_MAX >= env.UPLOAD_WORKERS_MIN, {
    message: 'UPLOAD_WORKERS_MAX must be greater than or equal to UPLOAD_WORKERS_MIN',
    path: ['UPLOAD_WORKERS_MAX'],
  });

type UploadServiceConfig = z.output<typeof uploadServiceEnvSchema>;

export { uploadServiceEnvSchema };

export type { UploadServiceConfig };
