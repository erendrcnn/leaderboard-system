// AI-assisted (Claude): stateless Express API entrypoint (RFC §1.3).
// Human override: nothing per-request is stored in process memory — Redis holds
//                 only *shared* state (tokens, ZSETs, queues), preserving the
//                 statelessness invariant required for horizontal scaling.
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config/index.js';
import { router } from './routes/index.js';
import { eventsRouter } from './routes/events.js';
import { ensureIndexes } from './db/mongo.js';
import { logger } from './utils/logger.js';
import { docsRouter } from './docs/swagger.js';

export function createApp() {
  const app = express();
  app.use(helmet());
  app.disable('x-powered-by');
  app.use(express.json());

  // Rate limiting on auth + leaderboard surfaces (the LB also rate-limits at the edge).
  const authLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true });
  const readLimiter = rateLimit({ windowMs: 60_000, limit: 240, standardHeaders: true });

  app.get('/healthz', (_req: Request, res: Response) => res.json({ status: 'ok' }));

  app.use('/auth', authLimiter);
  app.use('/leaderboard', readLimiter);
  app.use('/docs', docsRouter);

  app.use(router);
  app.use(eventsRouter);

  // Centralized error handler — never leak internals.

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    // bearer:disable javascript_lang_logger_leak
    logger.error({ err }, 'Unhandled error');
    res.status(500).json({ error: 'internal_error' });
  });

  return app;
}

async function main(): Promise<void> {
  await ensureIndexes();
  const app = createApp();
  app.listen(config.PORT, () => {
    // bearer:disable javascript_lang_logger_leak
    logger.info(`🚀 API listening on :${config.PORT}`);
  });
}

const isMain = process.argv[1]?.endsWith('api.ts') || process.argv[1]?.endsWith('api.js');
if (isMain) {
  main().catch((err) => {
    // bearer:disable javascript_lang_logger_leak
    logger.error({ err }, 'Fatal API boot error');
    process.exit(1);
  });
}
