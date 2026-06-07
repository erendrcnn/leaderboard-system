// AI-assisted (Claude): stateless Express API entrypoint (RFC §1.3).
// My override: I made the app fully stateless by storing all shared state in Redis, preventing in-memory session leakage.
import type { Server } from 'node:http';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import RedisStore, { type RedisReply } from 'rate-limit-redis';
import { config } from './config/index.js';
import { router } from './routes/index.js';
import { eventsRouter } from './routes/events.js';
import { ensureIndexes, closeMongo } from './db/mongo.js';
import { closePool } from './db/postgres.js';
import { redis } from './redis/client.js';
import { logger } from './utils/logger.js';
import { docsRouter } from './docs/swagger.js';

export function createApp() {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.disable('x-powered-by');
  app.use(express.json());

  // Rate limiting on auth + leaderboard surfaces (the LB also rate-limits at the edge).
  const authLimiter = rateLimit({
    windowMs: 60_000,
    limit: 30,
    standardHeaders: true,
    store: new RedisStore({
      sendCommand: (...args: string[]) =>
        redis.call(args[0], ...args.slice(1)) as Promise<RedisReply>,
      prefix: 'rl:auth:',
    }),
  });
  const readLimiter = rateLimit({
    windowMs: 60_000,
    limit: 240,
    standardHeaders: true,
    store: new RedisStore({
      sendCommand: (...args: string[]) =>
        redis.call(args[0], ...args.slice(1)) as Promise<RedisReply>,
      prefix: 'rl:read:',
    }),
  });

  app.get('/healthz', (_req: Request, res: Response) => res.json({ status: 'ok' }));

  app.use('/auth', authLimiter);
  app.use('/leaderboard', readLimiter);
  app.use('/docs', docsRouter);

  app.use(router);
  app.use(eventsRouter);

  // Centralized error handler - never leak internals.

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    // bearer:disable javascript_lang_logger_leak
    logger.error({ err }, 'Unhandled error');
    res.status(500).json({ error: 'internal_error' });
  });

  return app;
}

let isShuttingDown = false;

function setupGracefulShutdown(server: Server) {
  const shutdown = async (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    // bearer:disable javascript_lang_logger_leak
    logger.info(`Received ${signal}. Starting graceful shutdown...`);

    // 1. Stop accepting new connections
    server.close(async (err?: Error) => {
      if (err) {
        // bearer:disable javascript_lang_logger_leak
        logger.error({ err }, 'Error during server close');
      } else {
        // bearer:disable javascript_lang_logger_leak
        logger.info('HTTP server closed.');
      }

      try {
        // 2. Close database and Redis connections
        // bearer:disable javascript_lang_logger_leak
        logger.info('Closing database and cache connections...');
        await Promise.all([
          closePool().catch((e) => {
            // bearer:disable javascript_lang_logger_leak
            logger.error({ err: e }, 'Error closing PG pool');
          }),
          redis.quit().catch((e) => {
            // bearer:disable javascript_lang_logger_leak
            logger.error({ err: e }, 'Error quitting Redis');
          }),
          closeMongo().catch((e) => {
            // bearer:disable javascript_lang_logger_leak
            logger.error({ err: e }, 'Error closing Mongo client');
          }),
        ]);
        // bearer:disable javascript_lang_logger_leak
        logger.info('All database connections closed.');
        process.exit(0);
      } catch (error) {
        // bearer:disable javascript_lang_logger_leak
        logger.error({ err: error }, 'Error during connection cleanup');
        process.exit(1);
      }
    });

    // Fallback: Force shutdown after 10s
    setTimeout(() => {
      // bearer:disable javascript_lang_logger_leak
      logger.error('Force shutting down due to timeout');
      process.exit(1);
    }, 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

async function main(): Promise<void> {
  await ensureIndexes();
  const app = createApp();
  const server = app.listen(config.PORT, () => {
    // bearer:disable javascript_lang_logger_leak
    logger.info(`🚀 API listening on :${config.PORT}`);
  });
  setupGracefulShutdown(server);
}

const isMain = process.argv[1]?.endsWith('api.ts') || process.argv[1]?.endsWith('api.js');
if (isMain) {
  main().catch((err) => {
    // bearer:disable javascript_lang_logger_leak
    logger.error({ err }, 'Fatal API boot error');
    process.exit(1);
  });
}
