import type { JwtVerifier } from '@platform/auth';
import { authenticate, requireUser } from '@platform/auth';
import { registerUserRequestSchema } from '@platform/contracts';
import { parseOrThrow } from '@platform/http';
import { Router } from 'express';

import type { UserService } from './user-service.js';

function createUserRouter(userService: UserService, verifier: JwtVerifier): Router {
  const router = Router();

  router.post('/', async (req, res) => {
    const input = parseOrThrow(registerUserRequestSchema, req.body);

    res.status(201).json(await userService.register(input));
  });

  router.get('/me', authenticate(verifier), async (req, res) => {
    res.json(await userService.getById(requireUser(req).id));
  });

  return router;
}

export { createUserRouter };
