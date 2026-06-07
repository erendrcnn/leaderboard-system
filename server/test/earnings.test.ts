// AI-assisted (Gemini): unit tests for the /earnings route.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response, RequestHandler } from 'express';
import { router } from '../src/routes/index.js';
import { pool } from '../src/db/postgres.js';
import { redis } from '../src/redis/client.js';
import { earningEvents } from '../src/db/mongo.js';
import { incrementScore } from '../src/leaderboard/leaderboard.js';

// Mock all external connections & functions
vi.mock('../src/db/postgres.js', () => ({
  pool: {
    query: vi.fn(),
  },
  closePool: vi.fn(),
}));

vi.mock('../src/redis/client.js', () => ({
  redis: {
    incrby: vi.fn(),
    publish: vi.fn(),
    call: vi.fn(),
  },
  KEYS: {
    prizePool: 'prizepool:current',
    liveChannel: 'leaderboard:events',
  },
}));

vi.mock('../src/db/mongo.js', () => {
  const insertOne = vi.fn();
  return {
    earningEvents: vi.fn(() => ({
      insertOne,
    })),
    ensureIndexes: vi.fn(),
    closeMongo: vi.fn(),
  };
});

vi.mock('../src/leaderboard/leaderboard.js', () => ({
  incrementScore: vi.fn(),
  getLeaderboardView: vi.fn(),
}));

function mockResponse() {
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };
  return res as unknown as Response;
}

describe('POST /earnings endpoint route handler', () => {
  // Find the exact handler for /earnings
  const earningsRoute = router.stack.find((s) => s.route?.path === '/earnings');
  const handler = earningsRoute?.route?.stack[earningsRoute.route.stack.length - 1]
    .handle as RequestHandler;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fails if idempotency-key header is missing', async () => {
    const req = {
      header: vi.fn().mockReturnValue(undefined),
      body: { amount: 100, source: 'game' },
      userId: '123',
    } as unknown as Request;
    const res = mockResponse();

    await handler(req, res, () => {});

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'missing_idempotency_key' });
  });

  it('fails if request body is invalid (amount is negative)', async () => {
    const req = {
      header: vi.fn().mockReturnValue('key-123'),
      body: { amount: -50, source: 'game' },
      userId: '123',
    } as unknown as Request;
    const res = mockResponse();

    await handler(req, res, () => {});

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: 'invalid_body' }));
  });

  it('detects duplicate request due to idempotency conflict', async () => {
    const req = {
      header: vi.fn().mockReturnValue('key-123'),
      body: { amount: 100, source: 'game' },
      userId: '123',
    } as unknown as Request;
    const res = mockResponse();

    // Mock pg query to return rowCount = 0 (conflict DO NOTHING)
    vi.mocked(pool.query).mockResolvedValueOnce({ rowCount: 0, rows: [] } as never);

    await handler(req, res, () => {});

    expect(pool.query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO transactions'), [
      '123',
      100,
      'key-123',
    ]);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ status: 'ok', duplicated: true });
  });

  it('successfully processes new earning transaction', async () => {
    const req = {
      header: vi.fn().mockReturnValue('key-123'),
      body: { amount: 100, source: 'game' },
      userId: '123',
    } as unknown as Request;
    const res = mockResponse();

    // Mock pg query to return rowCount = 1 (inserted successfully)
    vi.mocked(pool.query).mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'tx-1' }] } as never);

    await handler(req, res, () => {});

    expect(pool.query).toHaveBeenCalled();
    expect(incrementScore).toHaveBeenCalledWith('123', 100);
    expect(redis.incrby).toHaveBeenCalledWith('prizepool:current', 2); // 2% of 100

    const mongoInsert = earningEvents().insertOne;
    expect(mongoInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 123,
        amount: 100,
        source: 'game',
      }),
    );

    expect(redis.publish).toHaveBeenCalledWith('leaderboard:events', 'tick');
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ status: 'ok', amount: 100 });
  });
});
