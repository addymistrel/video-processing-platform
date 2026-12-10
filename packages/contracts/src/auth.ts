import { z } from 'zod';

import { userRoleSchema } from './enums.js';

const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

const registerUserRequestSchema = z.object({
  email: emailSchema,
  name: z.string().trim().min(1).max(100),
  password: z.string().min(8).max(128),
});

const createSessionRequestSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

const createTokenRequestSchema = z.object({
  refreshToken: z.string().min(1).max(512),
});

const userResponseSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  name: z.string(),
  role: userRoleSchema,
  createdAt: z.iso.datetime(),
});

const authTokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  tokenType: z.literal('Bearer'),
  expiresIn: z.number().int().positive(),
});

const sessionResponseSchema = z.object({
  user: userResponseSchema,
  tokens: authTokensSchema,
});

type RegisterUserRequest = z.infer<typeof registerUserRequestSchema>;
type CreateSessionRequest = z.infer<typeof createSessionRequestSchema>;
type CreateTokenRequest = z.infer<typeof createTokenRequestSchema>;
type UserResponse = z.infer<typeof userResponseSchema>;
type AuthTokens = z.infer<typeof authTokensSchema>;
type SessionResponse = z.infer<typeof sessionResponseSchema>;

export {
  authTokensSchema,
  createSessionRequestSchema,
  createTokenRequestSchema,
  registerUserRequestSchema,
  sessionResponseSchema,
  userResponseSchema,
};

export type {
  AuthTokens,
  CreateSessionRequest,
  CreateTokenRequest,
  RegisterUserRequest,
  SessionResponse,
  UserResponse,
};
