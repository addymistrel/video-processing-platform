import type { JwtVerifier } from '@platform/auth';
import { authenticate, requireUser } from '@platform/auth';
import { createSessionRequestSchema } from '@platform/contracts';
import { parseOrThrow } from '@platform/http';
import { Router } from 'express';

import type { SessionService } from './session-service.js';

function createSessionRouter(sessionService: SessionService, verifier: JwtVerifier): Router {
  const router = Router();

  router.post('/', async (req, res) => {
    const { email, password } = parseOrThrow(createSessionRequestSchema, req.body);

    res.status(201).json(await sessionService.login(email, password));
  });

  router.delete('/current', authenticate(verifier), async (req, res) => {
    await sessionService.logout(requireUser(req).sessionId);

    res.status(204).end();
  });

  return router;
}

export { createSessionRouter };
