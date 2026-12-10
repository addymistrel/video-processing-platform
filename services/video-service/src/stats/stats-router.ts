import type { JwtVerifier } from '@platform/auth';
import { authenticate, requireRole } from '@platform/auth';
import { Router } from 'express';

import type { StatsRepository } from './stats-repository.js';

function createStatsRouter(stats: StatsRepository, verifier: JwtVerifier): Router {
  const router = Router();

  router.use(authenticate(verifier), requireRole('admin'));

  router.get('/', async (_req, res) => {
    res.json(await stats.videoStats());
  });

  return router;
}

export { createStatsRouter };
