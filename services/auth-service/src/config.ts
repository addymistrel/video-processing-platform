import {
  baseEnvSchema,
  databaseEnvSchema,
  httpEnvSchema,
  jwtVerifyEnvSchema,
} from '@platform/config';
import { z } from 'zod';

const DEFAULT_ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const DEFAULT_REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

const authServiceEnvSchema = baseEnvSchema
  .extend(httpEnvSchema.shape)
  .extend(databaseEnvSchema.shape)
  .extend(jwtVerifyEnvSchema.pick({ JWT_ISSUER: true, JWT_AUDIENCE: true }).shape)
  .extend({
    AUTH_JWT_PRIVATE_KEY: z.string().min(1),
    AUTH_JWT_KEY_ID: z.string().min(1).default('auth-key-1'),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(DEFAULT_ACCESS_TOKEN_TTL_SECONDS),
    REFRESH_TOKEN_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(DEFAULT_REFRESH_TOKEN_TTL_SECONDS),
    ADMIN_EMAIL: z.email().optional(),
    ADMIN_PASSWORD: z.string().min(8).optional(),
    ADMIN_NAME: z.string().min(1).default('Administrator'),
  });

type AuthServiceConfig = z.output<typeof authServiceEnvSchema>;

export { authServiceEnvSchema };

export type { AuthServiceConfig };
