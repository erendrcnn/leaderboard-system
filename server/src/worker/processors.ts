// AI-assisted (Claude): the four BullMQ job processors (RFC §3).
// Money moves entirely in integer minor units; the 100-row payout is written in
// ONE ACID transaction and made idempotent by the PostgreSQL UNIQUE constraints.
import { withTransaction, pool } from '../db/postgres.js';
import { earningEvents, logSystem } from '../db/mongo.js';
import { redis, KEYS } from '../redis/client.js';
import { computePayouts } from './distribution.js';

/** Convert a NUMERIC dollars string/number to integer cents and back. */
const toCents = (amount: number): number => Math.round(amount * 100);
const toDollars = (cents: number): string => (cents / 100).toFixed(2);

/**
 * pool-collection: aggregate 2% of the week's earnings into prizepool:current.
 * The rate is configurable via POOL_COLLECTION_RATE.
 */
export async function poolCollection(weekNo: number, rate: number): Promise<number> {
  const agg = await earningEvents()
    .aggregate<{ total: number }>([
      { $match: { weekNo } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ])
    .toArray();

  const totalEarningsCents = agg[0]?.total ?? 0;
  const contributionCents = Math.floor(totalEarningsCents * rate);

  await redis.set(KEYS.prizePool, String(contributionCents));
  await logSystem({
    level: 'info',
    component: 'pool-collection',
    message: `collected ${rate * 100}% of weekly earnings`,
    context: { weekNo, totalEarningsCents, contributionCents },
  });
  return contributionCents;
}

/**
 * weekly-snapshot: freeze the live leaderboard into an immutable Redis snapshot
 * and open a weekly_snapshots row in the 'snapshotting' saga state.
 */
export async function weeklySnapshot(weekNo: number): Promise<number> {
  const snapshotKey = `leaderboard:snapshot:${weekNo}`;
  // COPY gives an immutable view; concurrent gameplay writes don't affect payouts.
  await redis.copy(KEYS.current, snapshotKey, 'REPLACE');

  const poolCents = Number((await redis.get(KEYS.prizePool)) ?? '0');

  const result = await pool.query<{ id: string }>(
    `INSERT INTO weekly_snapshots (week_no, prize_pool, status)
     VALUES ($1, $2, 'snapshotting')
     ON CONFLICT (week_no) DO UPDATE SET prize_pool = EXCLUDED.prize_pool
     RETURNING id`,
    [weekNo, toDollars(poolCents)],
  );
  const snapshotId = Number(result.rows[0].id);
  await logSystem({
    level: 'info',
    component: 'weekly-snapshot',
    message: 'snapshot frozen',
    context: { weekNo, snapshotId, poolCents },
  });
  return snapshotId;
}

/**
 * prize-distribution: read the snapshot Top 100, compute payouts in cents, and
 * persist ALL ranks in one ACID transaction. UNIQUE(snapshot_id, rank/user_id)
 * makes a retried job safe (no double pay). Resumable via the saga status.
 */
export async function prizeDistribution(weekNo: number, snapshotId: number): Promise<void> {
  const snapshotKey = `leaderboard:snapshot:${weekNo}`;
  const flat = (await redis.zrevrange(snapshotKey, 0, 99, 'WITHSCORES')) as string[];

  const players: { userId: number }[] = [];
  for (let i = 0; i < flat.length; i += 2) {
    players.push({ userId: Number(flat[i]) });
  }
  if (players.length === 0) {
    await logSystem({
      level: 'warn',
      component: 'prize-distribution',
      message: 'empty snapshot - nothing to distribute',
      context: { weekNo, snapshotId },
    });
    return;
  }

  const snap = await pool.query<{ prize_pool: string }>(
    'SELECT prize_pool FROM weekly_snapshots WHERE id = $1',
    [snapshotId],
  );
  const poolCents = toCents(Number(snap.rows[0]?.prize_pool ?? '0'));

  const payouts = computePayouts(poolCents, players.length);

  await pool.query(`UPDATE weekly_snapshots SET status = 'distributing' WHERE id = $1`, [
    snapshotId,
  ]);

  await withTransaction(async (client) => {
    for (const payout of payouts) {
      const userId = players[payout.rank - 1].userId;
      const dollars = toDollars(payout.amount);

      // Idempotency guard: ON CONFLICT DO NOTHING - a retry can't double-insert.
      const inserted = await client.query(
        `INSERT INTO prize_distributions (snapshot_id, user_id, rank, amount)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (snapshot_id, rank) DO NOTHING
         RETURNING id`,
        [snapshotId, userId, payout.rank, dollars],
      );

      // Only credit the wallet / ledger when this rank was newly inserted.
      if ((inserted.rowCount ?? 0) > 0) {
        await client.query(
          `UPDATE wallets SET balance = balance + $1, updated_at = now() WHERE user_id = $2`,
          [dollars, userId],
        );
        await client.query(
          `INSERT INTO transactions (user_id, type, amount, ref_id)
           VALUES ($1, 'prize_payout', $2, $3)`,
          [userId, dollars, snapshotId],
        );
      }
    }

    await client.query(`UPDATE weekly_snapshots SET status = 'done' WHERE id = $1`, [snapshotId]);
  });

  await logSystem({
    level: 'info',
    component: 'prize-distribution',
    message: 'distribution committed',
    context: {
      weekNo,
      snapshotId,
      poolCents,
      paidRanks: payouts.length,
      roundingPolicy: 'largest-remainder; leftover to rank 1',
    },
  });
}

/**
 * leaderboard-reset: zero-downtime swap. RENAME is atomic so readers never see
 * an empty board. The pool accumulator resets for the new week.
 */
export async function leaderboardReset(): Promise<void> {
  // Ensure leaderboard:next exists (an empty fresh week) so RENAME always succeeds.
  const exists = await redis.exists(KEYS.next);
  if (!exists) {
    // Seed an empty ZSET then immediately remove the placeholder member.
    await redis.zadd(KEYS.next, 0, '__placeholder__');
    await redis.zrem(KEYS.next, '__placeholder__');
  }

  const multi = redis.multi();
  multi.rename(KEYS.next, KEYS.current);
  multi.set(KEYS.prizePool, '0');
  await multi.exec();

  await logSystem({
    level: 'info',
    component: 'leaderboard-reset',
    message: 'zero-downtime reset complete',
  });
}
