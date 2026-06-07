// AI-assisted (Copilot): idempotent seed script (RFC §7 Phase 2).
// Creates ~500 players so BOTH the Top-100 and the outside-Top-100 self-window
// paths are exercisable. Populates Postgres, Mongo earning_events, and the Redis ZSET.
import crypto from 'node:crypto';
import { runMigrations } from '../db/migrate.js';
import { pool, closePool } from '../db/postgres.js';
import { connectMongo, earningEvents, ensureIndexes, closeMongo } from '../db/mongo.js';
import { redis, KEYS } from '../redis/client.js';

const PLAYER_COUNT = 500;
const WEEK_NO = 1;

function hashPassword(password: string): string {
  return crypto.createHash('sha256').update(password).digest('hex');
}

async function seed(): Promise<void> {
  await runMigrations();
  await connectMongo();
  await ensureIndexes();

  console.log('🌱 Clearing previous seed data...');
  await pool.query(
    'TRUNCATE prize_distributions, transactions, wallets, weekly_snapshots RESTART IDENTITY CASCADE',
  );
  await pool.query('TRUNCATE users RESTART IDENTITY CASCADE');
  await earningEvents().deleteMany({});
  await redis.del(KEYS.current);
  await redis.set(KEYS.prizePool, '0');

  const pwHash = hashPassword('password');
  const zsetArgs: (string | number)[] = [];
  let totalEarningsCents = 0;

  const adjectives = [
    'Crazy',
    'Fast',
    'Dark',
    'Light',
    'Epic',
    'Pro',
    'Super',
    'Mega',
    'Ultra',
    'Giga',
    'Swift',
    'Silent',
    'Fierce',
    'Brave',
    'Smart',
    'Sly',
  ];
  const nouns = [
    'Gamer',
    'Eagle',
    'Tiger',
    'Wolf',
    'Dragon',
    'Phoenix',
    'Ninja',
    'Samurai',
    'Knight',
    'Wizard',
    'Mage',
    'Rogue',
    'Sniper',
    'Tank',
    'Healer',
  ];
  const countries = [
    'TR',
    'US',
    'GB',
    'DE',
    'FR',
    'JP',
    'BR',
    'IN',
    'KR',
    'CA',
    'AU',
    'IT',
    'ES',
    'MX',
  ];

  for (let i = 1; i <= PLAYER_COUNT; i++) {
    const adj = adjectives[crypto.randomInt(0, adjectives.length)];
    const noun = nouns[crypto.randomInt(0, nouns.length)];
    const username = `${adj}${noun}${crypto.randomInt(1, 9999)}`;
    const country = countries[crypto.randomInt(0, countries.length)];

    const userRes = await pool.query<{ id: string }>(
      'INSERT INTO users (username, password_hash, country) VALUES ($1, $2, $3) RETURNING id',
      [username, pwHash, country],
    );
    const userId = Number(userRes.rows[0].id);
    await pool.query('INSERT INTO wallets (user_id, balance) VALUES ($1, 0)', [userId]);

    // Close scores so the leaderboard is highly dynamic and ranks shift frequently
    const rank = i;
    const baseScore = 10000 - rank * 3;
    const score = baseScore + crypto.randomInt(0, 50);
    zsetArgs.push(score, String(userId));

    // Earning events feed the 2% pool aggregation.
    const earningCents = score * 10;
    totalEarningsCents += earningCents;
    await earningEvents().insertOne({
      userId,
      amount: earningCents,
      weekNo: WEEK_NO,
      source: 'seed',
      ts: new Date(),
    });
  }

  await redis.zadd(KEYS.current, ...zsetArgs);

  // Pre-seed the prize pool with the 2% contribution for immediate distribution testing.
  const poolCents = Math.floor(totalEarningsCents * 0.02);
  await redis.set(KEYS.prizePool, String(poolCents));

  // bearer:disable javascript_lang_logger_leak
  console.log(
    `✅ Seeded ${PLAYER_COUNT} players | earnings=${totalEarningsCents}c | prizePool=${poolCents}c\n` +
      `   Players generated with random realistic usernames / password\n` +
      `   Ranks use a tight score distribution for dynamic live updates.`,
  );
}

seed()
  .then(async () => {
    await closePool();
    await closeMongo();
    await redis.quit();
  })
  .catch(async (err) => {
    // bearer:disable javascript_lang_logger_leak
    console.error('Seed failed:', err);
    process.exit(1);
  });
