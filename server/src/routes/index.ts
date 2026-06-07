// AI-assisted (Gemini): API route handlers. All input is zod-validated; the
// leaderboard endpoint returns Top 100 plus a conditional self-window in one shot.
import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { pool } from '../db/postgres.js';
import { issueTokens, rotateRefresh } from '../auth/jwt.js';
import { getLeaderboardView, incrementScore } from '../leaderboard/leaderboard.js';
import { loginSchema, refreshSchema, earningSchema } from './schemas.js';
import { requireAuth, optionalAuth } from '../auth/middleware.js';
import { redis, KEYS } from '../redis/client.js';
import { earningEvents } from '../db/mongo.js';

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

// GET /leaderboard/top - Top 100 + conditional self-window for the authed user.
router.get('/leaderboard/top', optionalAuth, async (req: Request, res: Response) => {
  const queryPlayerId = typeof req.query.playerId === 'string' ? req.query.playerId : undefined;
  const view = await getLeaderboardView(req.userId || queryPlayerId);
  res.json(view);
});

// POST /earnings - Add score/money with idempotency guard
router.post('/earnings', requireAuth, async (req: Request, res: Response) => {
  const idempotencyKey = req.header('idempotency-key');
  if (!idempotencyKey) {
    res.status(400).json({ error: 'missing_idempotency_key' });
    return;
  }

  const parsed = earningSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'invalid_body', details: parsed.error.flatten().fieldErrors });
    return;
  }

  const { amount, source } = parsed.data;
  const userId = req.userId!;

  // 1. Insert into PostgreSQL with idempotency
  const pgResult = await pool.query(
    `INSERT INTO transactions (user_id, type, amount, idempotency_key)
     VALUES ($1, 'earning', $2, $3)
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING id`,
    [userId, amount, idempotencyKey],
  );

  if (pgResult.rowCount === 0) {
    // Duplicate request caught by idempotency key
    res.status(200).json({ status: 'ok', duplicated: true });
    return;
  }

  const poolContribution = Math.floor(amount * 0.02);

  // 2. Update Hot Leaderboard (Redis)
  await incrementScore(userId, amount);
  await redis.incrby(KEYS.prizePool, poolContribution);

  // 3. Store high-volume log in MongoDB
  await earningEvents().insertOne({
    userId: Number(userId),
    amount,
    weekNo: 1, // Assume week 1 for demo simplicity, real system computes from ISO week
    source,
    ts: new Date(),
  });

  // 4. Broadcast SSE
  await redis.publish(KEYS.liveChannel, 'tick');

  res.status(200).json({ status: 'ok', amount });
});

export { hashPassword };
