// AI-assisted (Copilot): idempotent seed script (RFC §7 Phase 2).
// Creates ~500 players so BOTH the Top-100 and the outside-Top-100 self-window
// paths are exercisable. Populates Postgres, Mongo earning_events, and the Redis ZSET.
import crypto from 'node:crypto';
import { runMigrations } from '../db/migrate.js';
import { pool, closePool } from '../db/postgres.js';
import { connectMongo, earningEvents, ensureIndexes, closeMongo } from '../db/mongo.js';
import { redis, KEYS } from '../redis/client.js';

const PLAYER_COUNT = 10_000_000;
const CHUNK_SIZE = 50_000;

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
    'Cool',
    'Hot',
    'Cold',
    'Warm',
    'Bold',
    'Shy',
    'Calm',
    'Wild',
    'Mild',
    'Harsh',
    'Soft',
    'Hard',
    'Smooth',
    'Rough',
    'Sharp',
    'Dull',
    'Bright',
    'Dim',
    'Clear',
    'Misty',
    'Foggy',
    'Cloudy',
    'Sunny',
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
    'Warrior',
    'Archer',
    'Paladin',
    'Cleric',
    'Bard',
    'Druid',
    'Monk',
    'Sorcerer',
    'Warlock',
    'Necromancer',
    'Assassin',
    'Thief',
    'Pirate',
    'Sailor',
    'Captain',
    'Commander',
    'General',
    'Soldier',
    'Mercenary',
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

  console.log('🚀 Starting generation of players...');

  for (let start = 0; start < PLAYER_COUNT; start += CHUNK_SIZE) {
    const chunkCount = Math.min(CHUNK_SIZE, PLAYER_COUNT - start);

    const usernames = [];
    const passwordHashes = [];
    const userCountries = [];
    const scores = [];

    for (let i = 1; i <= chunkCount; i++) {
      const globalI = start + i;
      const adj = adjectives[crypto.randomInt(0, adjectives.length)];
      const noun = nouns[crypto.randomInt(0, nouns.length)];

      // Guaranteed unique username to prevent collisions
      const username = `${adj}${noun}_${globalI}`;
      const country = countries[crypto.randomInt(0, countries.length)];

      usernames.push(username);
      passwordHashes.push(pwHash);
      userCountries.push(country);

      // Standard Normal Distribution (Box-Muller transform)
      // Mean: 5,000,000, StdDev: 2,500,000
      let u = 0,
        v = 0;
      while (u === 0) u = crypto.randomBytes(4).readUInt32LE(0) / 0xffffffff;
      while (v === 0) v = crypto.randomBytes(4).readUInt32LE(0) / 0xffffffff;
      const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
      const normalScore = Math.floor(z * 2500000 + 5000000);

      // Clamp score to positive integers
      const score = Math.max(0, normalScore);
      scores.push(score);

      totalEarningsCents += score * 10;
    }

    // 1. Bulk Insert Users
    const userRes = await pool.query<{ id: string }>(
      `INSERT INTO users (username, password_hash, country)
       SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[])
       RETURNING id`,
      [usernames, passwordHashes, userCountries],
    );

    // 2. Bulk Insert Wallets
    const userIds = userRes.rows.map((r) => r.id); // array of strings
    const zeroBalances = new Array(chunkCount).fill(0);
    await pool.query(
      `INSERT INTO wallets (user_id, balance)
       SELECT * FROM UNNEST($1::bigint[], $2::numeric[])`,
      [userIds, zeroBalances],
    );

    // 3. Bulk Insert Redis (sub-chunked to avoid Upstash 1MB payload limit)
    for (let i = 0; i < chunkCount; i += 10_000) {
      const subChunkEnd = Math.min(i + 10_000, chunkCount);
      const zaddArgs: (string | number)[] = [];
      for (let j = i; j < subChunkEnd; j++) {
        zaddArgs.push(scores[j], userIds[j]);
      }
      await redis.zadd(KEYS.current, ...zaddArgs);
    }

    // 4. Bulk Insert Mongo Earning Events
    const mongoEvents = [];
    for (let i = 0; i < chunkCount; i++) {
      mongoEvents.push({
        userId: Number(userIds[i]),
        amount: scores[i] * 10,
        weekNo: 1, // Default week
        source: 'seed',
        ts: new Date(),
      });
    }
    await earningEvents().insertMany(mongoEvents, { ordered: false });

    // bearer:disable javascript_lang_logger_leak
    console.log(
      `⏳ Seeded chunk: ${(start + chunkCount).toLocaleString()} / ${PLAYER_COUNT.toLocaleString()}`,
    );
  }

  // Pre-seed the prize pool
  const poolCents = Math.floor(totalEarningsCents * 0.02);
  await redis.set(KEYS.prizePool, String(poolCents));

  // bearer:disable javascript_lang_logger_leak
  console.log(
    `✅ Successfully seeded ${PLAYER_COUNT.toLocaleString()} players | prizePool=${poolCents}c\n` +
      `   Players generated with random realistic usernames + index to prevent collisions.\n` +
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
