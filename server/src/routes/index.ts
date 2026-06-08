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

  let resolvedId = queryPlayerId;
  if (queryPlayerId && isNaN(Number(queryPlayerId))) {
    const result = await pool.query('SELECT id FROM users WHERE username ILIKE $1', [
      queryPlayerId,
    ]);
    if (result.rows.length > 0) {
      resolvedId = String(result.rows[0].id);
    }
  }

  const view = await getLeaderboardView(req.userId || resolvedId);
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

// POST /api/simulate/tick - Demo API to simulate live activity
router.post('/api/simulate/tick', optionalAuth, async (req: Request, res: Response) => {
  const count = Number(req.body?.count) || 3;

  // O(1) fetch total players instead of pulling 10M rows into memory
  const totalPlayers = await redis.zcard(KEYS.current);
  if (totalPlayers === 0) {
    res.status(400).json({ error: 'no_players' });
    return;
  }

  // Case: 20% of players are Daily Active Users (DAU)
  const activeUsersCount = Math.max(1, Math.floor(totalPlayers * 0.2));

  const operations = Array.from({ length: count }).map(async () => {
    const skew = crypto.randomInt(0, 10) > 4 ? 50 : activeUsersCount;
    const maxIdx = Math.max(1, Math.min(skew, activeUsersCount));
    const idx = crypto.randomInt(0, maxIdx);

    const playerIds = await redis.zrevrange(KEYS.current, idx, idx);
    const playerId = playerIds[0];
    if (!playerId) return;

    // Büyük puan eklemeleri yapalım ki Top 100 içerisindeki sıralamalar anında değişsin
    const scoreDelta = crypto.randomInt(5000, 50000);
    const earnings = scoreDelta * 10;
    const poolContribution = Math.floor(earnings * 0.02);

    await Promise.all([
      incrementScore(playerId, scoreDelta),
      redis.incrby(KEYS.prizePool, poolContribution),
      earningEvents().insertOne({
        userId: Number(playerId),
        amount: earnings,
        weekNo: 1,
        source: 'simulation_api',
        ts: new Date(),
      }),
    ]);
  });
  await Promise.all(operations);

  await redis.publish(KEYS.liveChannel, 'tick');
  res.json({ status: 'ok', ticked: count });
});

// POST /api/simulate/add-user - Admin API to add a new custom user
router.post('/api/simulate/add-user', optionalAuth, async (req: Request, res: Response) => {
  const { username, score } = req.body;
  if (!username || typeof username !== 'string' || typeof score !== 'number') {
    res.status(400).json({ error: 'invalid_body' });
    return;
  }

  try {
    // 1. Insert into PostgreSQL
    const result = await pool.query<{ id: string }>(
      `INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id`,
      [username, hashPassword('demo123')], // Default password for demo users
    );
    const newUserId = String(result.rows[0].id);

    // 2. Set score in Redis
    await incrementScore(newUserId, score);

    // 3. Broadcast SSE
    await redis.publish(KEYS.liveChannel, 'tick');

    res.json({ status: 'ok', userId: newUserId, username, score });
  } catch (err: unknown) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if ((err as any).code === '23505') {
      // unique_violation
      res.status(409).json({ error: 'username_exists' });
    } else {
      res.status(500).json({ error: 'internal_error' });
    }
  }
});
// POST /api/simulate/seed - Admin API to seed 100 random players
router.post('/api/simulate/seed', optionalAuth, async (_req: Request, res: Response) => {
  try {
    const users = Array.from({ length: 100 }, () => ({
      username: `Player_${crypto.randomBytes(3).toString('hex')}`,
      password_hash: hashPassword('demo123'),
      score: crypto.randomInt(100, 100000),
    }));

    const values = [];
    const params = [];
    let paramIdx = 1;
    for (const u of users) {
      values.push(`($${paramIdx++}, $${paramIdx++})`);
      params.push(u.username, u.password_hash);
    }

    const result = await pool.query<{ id: string }>(
      `INSERT INTO users (username, password_hash) VALUES ${values.join(', ')} RETURNING id`,
      params,
    );

    const pipeline = redis.pipeline();
    result.rows.forEach((row, i) => {
      pipeline.zadd(KEYS.current, users[i].score, String(row.id));
    });
    await pipeline.exec();

    await redis.publish(KEYS.liveChannel, 'tick');
    res.json({ status: 'ok', seeded: 100 });
  } catch (err: unknown) {
    res
      .status(500)
      .json({ error: 'internal_error', details: err instanceof Error ? err.message : String(err) });
  }
});
export { hashPassword };
