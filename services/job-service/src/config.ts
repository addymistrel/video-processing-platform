import {
  baseEnvSchema,
  databaseEnvSchema,
  httpEnvSchema,
  jwtVerifyEnvSchema,
  rabbitEnvSchema,
} from '@platform/config';
import type { z } from 'zod';

const jobServiceEnvSchema = baseEnvSchema
  .extend(httpEnvSchema.shape)
  .extend(databaseEnvSchema.shape)
  .extend(rabbitEnvSchema.pick({ RABBITMQ_URL: true, RABBITMQ_RETRY_DELAY_MS: true }).shape)
  .extend(jwtVerifyEnvSchema.shape);

type JobServiceConfig = z.output<typeof jobServiceEnvSchema>;

export { jobServiceEnvSchema };

export type { JobServiceConfig };
