// AI-assisted (Copilot): BullMQ queue definitions with bounded exponential-backoff
// retries. All four queues share one Redis connection options object.
//
// Human fix (dual-ioredis): BullMQ v5 bundles its own ioredis internally.
// Passing a Redis *instance* from the app's top-level ioredis causes a
// TypeScript structural mismatch between the two ioredis copies.
// The fix: pass a plain RedisOptions object (url + maxRetriesPerRequest:null)
// so BullMQ creates and manages its own connection with its bundled ioredis.
import { Queue, type JobsOptions, type RedisOptions } from 'bullmq';
import { config } from '../config/index.js';

export const QUEUE_NAMES = {
  poolCollection: 'pool-collection',
  weeklySnapshot: 'weekly-snapshot',
  prizeDistribution: 'prize-distribution',
  leaderboardReset: 'leaderboard-reset',
} as const;

export const defaultJobOptions: JobsOptions = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 5_000 },
  removeOnComplete: 1000,
  removeOnFail: false, // keep failed jobs for dead-letter inspection / replay
};

// Plain RedisOptions object — BullMQ uses its own bundled ioredis to connect.
// maxRetriesPerRequest: null is required by BullMQ; enableReadyCheck: false
// avoids boot failures when Redis isn't ready at startup.
const connection: RedisOptions = {
  url: config.REDIS_URL,
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
};

export const poolCollectionQueue = new Queue(QUEUE_NAMES.poolCollection, {
  connection,
  defaultJobOptions,
});
export const weeklySnapshotQueue = new Queue(QUEUE_NAMES.weeklySnapshot, {
  connection,
  defaultJobOptions,
});
export const prizeDistributionQueue = new Queue(QUEUE_NAMES.prizeDistribution, {
  connection,
  defaultJobOptions,
});
export const leaderboardResetQueue = new Queue(QUEUE_NAMES.leaderboardReset, {
  connection,
  defaultJobOptions,
});
