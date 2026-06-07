// AI-assisted (Copilot): Express auth middleware. Verifies the Bearer access token
// locally and attaches req.userId. `requireAuth` 401s on failure; `optionalAuth`
// silently continues so public endpoints can still personalize when a token exists.
import type { Request, Response, NextFunction } from 'express';
import { verifyAccess } from './jwt.js';

declare module 'express-serve-static-core' {
  interface Request {
    userId?: string;
  }
}

function extractBearer(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice('Bearer '.length).trim();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'missing_token' });
    return;
  }
  try {
    req.userId = verifyAccess(token).sub;
    next();
  } catch {
    res.status(401).json({ error: 'invalid_token' });
  }
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (token) {
    try {
      req.userId = verifyAccess(token).sub;
    } catch {
      // ignore — treat as anonymous
    }
  }
  next();
}
