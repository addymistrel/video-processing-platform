import { createTokenRequestSchema } from '@platform/contracts';
import { parseOrThrow } from '@platform/http';
import { Router } from 'express';

import type { SessionService } from './session-service.js';

function createTokenRouter(sessionService: SessionService): Router {
  const router = Router();

  router.post('/', async (req, res) => {
    const { refreshToken } = parseOrThrow(createTokenRequestSchema, req.body);

    res.status(201).json(await sessionService.refresh(refreshToken));
  });

  return router;
}

export { createTokenRouter };
