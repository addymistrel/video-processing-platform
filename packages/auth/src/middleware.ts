import type { UserRole } from '@platform/contracts';
import { AuthError, ForbiddenError } from '@platform/errors';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

import type { AuthenticatedUser, JwtVerifier } from './verifier.js';

declare global {
  // Express request augmentation can only be expressed through a namespace.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

const BEARER_PREFIX = 'Bearer ';

function extractBearerToken(header: string | undefined): string {
  if (!header?.startsWith(BEARER_PREFIX)) {
    throw new AuthError({ message: 'Missing bearer token' });
  }

  const token = header.slice(BEARER_PREFIX.length).trim();

  if (token.length === 0) {
    throw new AuthError({ message: 'Missing bearer token' });
  }

  return token;
}

function authenticate(verifier: JwtVerifier): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      req.user = await verifier.verify(extractBearerToken(req.headers.authorization));
      next();
    } catch (error) {
      next(error);
    }
  };
}

function requireRole(...roles: readonly UserRole[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AuthError());
      return;
    }

    next(roles.includes(req.user.role) ? undefined : new ForbiddenError());
  };
}

function requireUser(req: Request): AuthenticatedUser {
  if (!req.user) {
    throw new AuthError();
  }

  return req.user;
}

export { authenticate, requireRole, requireUser };
