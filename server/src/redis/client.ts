// AI-assisted (Copilot): ioredis singleton used by the API hot path.
//
// BullMQ v5 bundles its own ioredis internally. To avoid the dual-ioredis
// type conflict, Worker and Queue instances are created with a plain
// ConnectionOptions (URL string) so BullMQ manages its own connection.
// This singleton is used ONLY by the application's non-BullMQ code paths
// (leaderboard reads, auth token store, SSE pub/sub).
import { Redis } from 'ioredis';
import { config } from '../config/index.js';

export const redis = new Redis(config.REDIS_URL);

export const KEYS = {
  current: 'leaderboard:current',
  next: 'leaderboard:next',
  prizePool: 'prizepool:current',
  refreshJti: (jti: string) => `refresh:${jti}`,
  liveChannel: 'leaderboard:events',
} as const;
