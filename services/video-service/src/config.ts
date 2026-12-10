import {
  baseEnvSchema,
  databaseEnvSchema,
  httpEnvSchema,
  jwtVerifyEnvSchema,
  objectStorageEnvSchema,
} from '@platform/config';
import { z } from 'zod';

const videoEnvSchema = z.object({
  VIDEO_DOWNLOAD_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(86_400).default(900),
});

const videoServiceEnvSchema = baseEnvSchema
  .extend(httpEnvSchema.shape)
  .extend(databaseEnvSchema.shape)
  .extend(objectStorageEnvSchema.shape)
  .extend(jwtVerifyEnvSchema.shape)
  .extend(videoEnvSchema.shape);

type VideoServiceConfig = z.output<typeof videoServiceEnvSchema>;

export { videoServiceEnvSchema };

export type { VideoServiceConfig };
