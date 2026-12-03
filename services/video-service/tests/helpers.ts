import { randomUUID } from 'node:crypto';

import type { AuthenticatedUser, JwtVerifier } from '@platform/auth';
import { AuthError } from '@platform/errors';
import { createLogger } from '@platform/logger';
import type { Express } from 'express';

import { buildApp } from '../src/app.js';
import { VideoService } from '../src/videos/video-service.js';
import type { FakeStorage } from './fakes.js';
import { createFakeStorage, fakeStats, InMemoryVideos } from './fakes.js';

const USERS: Readonly<Record<string, AuthenticatedUser>> = {
  alice: { id: randomUUID(), email: 'alice@example.com', role: 'user', sessionId: 's1' },
  bob: { id: randomUUID(), email: 'bob@example.com', role: 'user', sessionId: 's2' },
  admin: { id: randomUUID(), email: 'admin@example.com', role: 'admin', sessionId: 's3' },
};

const verifier: JwtVerifier = {
  verify: async (token) => {
    const user = USERS[token];

    if (!user) {
      throw new AuthError({ message: 'Invalid access token' });
    }

    return user;
  },
};

interface TestContext {
  readonly app: Express;
  readonly videos: InMemoryVideos;
  readonly files: FakeStorage;
}

function createTestContext(): TestContext {
  const logger = createLogger({ service: 'video-test', level: 'silent' });
  const videos = new InMemoryVideos();
  const files = createFakeStorage();
  const videoService = new VideoService({
    videos,
    storage: files.storage,
    logger,
    downloadUrlTtlSeconds: 600,
  });
  const app = buildApp({
    logger,
    videoService,
    stats: fakeStats,
    verifier,
    trustProxyHops: 0,
    checks: {},
    isShuttingDown: () => false,
  });

  return { app, videos, files };
}

function bearer(name: string): Record<string, string> {
  return { Authorization: `Bearer ${name}` };
}

export { bearer, createTestContext, USERS };

export type { TestContext };
