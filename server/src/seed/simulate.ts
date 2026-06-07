import crypto from 'node:crypto';
import { redis, KEYS } from '../redis/client.js';
import { incrementScore } from '../leaderboard/leaderboard.js';
import { connectMongo, earningEvents, closeMongo } from '../db/mongo.js';

async function simulate() {
  console.log('🎮 Starting live leaderboard simulation...');
  await connectMongo();

  // Get all player IDs from Redis
  const playerIds = await redis.zrevrange(KEYS.current, 0, -1);
  if (playerIds.length === 0) {
    console.error('No players found in Redis. Please run seed script first.');
    process.exit(1);
  }

  // bearer:disable javascript_lang_logger_leak
  console.log(`Loaded ${playerIds.length} players for simulation. Updating randomly...`);

  // Infinite loop
  while (true) {
    // Pick 3 random players per tick to make it very active
    for (let i = 0; i < 3; i++) {
      const skew = crypto.randomInt(0, 10) > 4 ? 50 : playerIds.length;
      const idx = crypto.randomInt(0, Math.min(skew, playerIds.length));
      const playerId = playerIds[idx];

      // Score delta (5 to 100)
      const scoreDelta = crypto.randomInt(5, 100);
      const earnings = scoreDelta * 10;
      const poolContribution = Math.floor(earnings * 0.02);

      // Update score
      await incrementScore(playerId, scoreDelta);

      // Update prize pool
      await redis.incrby(KEYS.prizePool, poolContribution);

      // Insert into earning_events for RFC compliance
      await earningEvents().insertOne({
        userId: Number(playerId),
        amount: earnings,
        weekNo: 1,
        source: 'simulation',
        ts: new Date(),
      });
    }

    // Trigger SSE so clients refresh instantly
    await redis.publish(KEYS.liveChannel, 'tick');

    // Wait 200ms for a very dynamic, fast-updating board
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

simulate().catch(async (err) => {
  // bearer:disable javascript_lang_logger_leak
  console.error('Simulation failed:', err);
  await closeMongo();
  process.exit(1);
});
