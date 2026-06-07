// AI-assisted (Cursor): API route handlers. All input is zod-validated; the
// leaderboard endpoint returns Top 100 plus a conditional self-window in one shot.
import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { pool } from '../db/postgres.js';
import { issueTokens, rotateRefresh } from '../auth/jwt.js';
import { optionalAuth } from '../auth/middleware.js';
import { getLeaderboardView } from '../leaderboard/leaderboard.js';
import { loginSchema, refreshSchema } from './schemas.js';

export const router = Router();

/** Constant-time-ish password check against the users table. */
function hashPassword(password: string): string {
  return crypto.createHash('sha256').update(password).digest('hex');
}

/** Constant-time comparison to prevent timing attacks. */
function safeCompare(a: string, b: string): boolean {
  try {
    return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  } catch {
    return false;
  }
}

// POST /auth/login
router.post('/auth/login', async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'invalid_body', details: parsed.error.flatten().fieldErrors });
    return;
  }

  const { username, password } = parsed.data;
  const result = await pool.query<{ id: string; password_hash: string }>(
    'SELECT id, password_hash FROM users WHERE username = $1',
    [username],
  );

  const user = result.rows[0];
  if (!user || !safeCompare(user.password_hash, hashPassword(password))) {
    res.status(401).json({ error: 'invalid_credentials' });
    return;
  }

  const tokens = await issueTokens(String(user.id));
  res.json(tokens);
});

// POST /auth/refresh
router.post('/auth/refresh', async (req: Request, res: Response) => {
  const parsed = refreshSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'invalid_body' });
    return;
  }

  try {
    const tokens = await rotateRefresh(parsed.data.refreshToken);
    res.json(tokens);
  } catch {
    res.status(401).json({ error: 'invalid_refresh_token' });
  }
});

// GET /leaderboard/top — Top 100 + conditional self-window for the authed user.
router.get('/leaderboard/top', optionalAuth, async (req: Request, res: Response) => {
  const queryPlayerId = typeof req.query.playerId === 'string' ? req.query.playerId : undefined;
  const view = await getLeaderboardView(req.userId || queryPlayerId);
  res.json(view);
});

export { hashPassword };
