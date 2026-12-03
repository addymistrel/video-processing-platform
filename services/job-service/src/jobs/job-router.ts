import type { JwtVerifier } from '@platform/auth';
import { authenticate, requireRole, requireUser } from '@platform/auth';
import { listJobsQuerySchema } from '@platform/contracts';
import { parseOrThrow } from '@platform/http';
import type { Request } from 'express';
import { Router } from 'express';
import { z } from 'zod';

import type { JobService } from './job-service.js';

const jobIdSchema = z.uuid();

function jobId(req: Request): string {
  return parseOrThrow(jobIdSchema, req.params['id']);
}

function createJobRouter(jobService: JobService, verifier: JwtVerifier): Router {
  const router = Router();

  router.use(authenticate(verifier));

  router.get('/', requireRole('admin'), async (req, res) => {
    res.json(await jobService.list(parseOrThrow(listJobsQuerySchema, req.query)));
  });

  router.get('/:id', async (req, res) => {
    res.json(await jobService.get(requireUser(req), jobId(req)));
  });

  router.post('/:id/retries', async (req, res) => {
    res.status(202).json(await jobService.retry(requireUser(req), jobId(req)));
  });

  return router;
}

function createJobStatsRouter(jobService: JobService, verifier: JwtVerifier): Router {
  const router = Router();

  router.use(authenticate(verifier), requireRole('admin'));

  router.get('/', async (_req, res) => {
    res.json(await jobService.stats());
  });

  return router;
}

export { createJobRouter, createJobStatsRouter };
