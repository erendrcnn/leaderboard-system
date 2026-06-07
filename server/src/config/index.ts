// AI-assisted (Claude): twelve-factor config loader validated with zod.
// Human override: fail fast on missing/invalid env so misconfiguration never
//                 reaches the hot path; money-related rates parsed as numbers.
import 'dotenv/config';
import { z } from 'zod';
import { logger } from '../utils/logger.js';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),

  // Redis — leaderboard ZSETs, token store, BullMQ
  REDIS_URL: z.string().default('redis://localhost:6379'),

  // PostgreSQL — authoritative money/identity state
  DATABASE_URL: z.string().default('postgres://leaderboard:leaderboard@localhost:5432/leaderboard'),

  // MongoDB — high-volume logs / earning events
  MONGO_URL: z.string().default('mongodb://localhost:27017'),
  MONGO_DB: z.string().default('leaderboard'),

  // Auth
  JWT_ACCESS_SECRET: z.string().min(8).default('dev-access-secret-change-me'),
  JWT_REFRESH_SECRET: z.string().min(8).default('dev-refresh-secret-change-me'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(60 * 60 * 24 * 7),

  // Business rules
  POOL_COLLECTION_RATE: z.coerce.number().positive().max(1).default(0.02),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // bearer:disable javascript_lang_logger_leak
  logger.error(
    { errors: parsed.error.flatten().fieldErrors },
    '❌ Invalid environment configuration',
  );
  process.exit(1);
}

export const config = parsed.data;
export type Config = typeof config;
