// AI-assisted (Gemini): BullMQ worker entrypoint. SAME Docker image as the API,
// started with `node dist/worker.js` instead of `node dist/api.js` (RFC §6.1).
import { Worker, type Job, type RedisOptions } from 'bullmq';
import { config } from './config/index.js';
import { connectMongo, logSystem, closeMongo } from './db/mongo.js';
import { QUEUE_NAMES } from './worker/queues.js';
import {
  poolCollection,
  weeklySnapshot,
  prizeDistribution,
  leaderboardReset,
} from './worker/processors.js';
import { logger } from './utils/logger.js';

interface WeekJob {
  weekNo: number;
}
interface DistributionJob {
  weekNo: number;
  snapshotId: number;
}

async function main(): Promise<void> {
  await connectMongo();
  // Plain RedisOptions so BullMQ uses its own bundled ioredis - avoids the
  // dual-ioredis type conflict (see src/worker/queues.ts for full explanation).
  const connection: RedisOptions = {
    url: config.REDIS_URL,
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  };

  const workers: Worker[] = [
    new Worker<WeekJob>(
      QUEUE_NAMES.poolCollection,
      async (job: Job<WeekJob>) => poolCollection(job.data.weekNo, config.POOL_COLLECTION_RATE),
      { connection },
    ),
    new Worker<WeekJob>(
      QUEUE_NAMES.weeklySnapshot,
      async (job: Job<WeekJob>) => weeklySnapshot(job.data.weekNo),
      { connection },
    ),
    new Worker<DistributionJob>(
      QUEUE_NAMES.prizeDistribution,
      async (job: Job<DistributionJob>) => prizeDistribution(job.data.weekNo, job.data.snapshotId),
      { connection },
    ),
    new Worker(QUEUE_NAMES.leaderboardReset, async () => leaderboardReset(), { connection }),
  ];

  for (const w of workers) {
    w.on('failed', (job, err) => {
      void logSystem({
        level: 'error',
        component: `worker:${w.name}`,
        message: 'job failed',
        context: { jobId: job?.id, attemptsMade: job?.attemptsMade, error: err.message },
      });
    });
  }

  logger.info('👷 Worker tier online - consuming all four queues');

  const shutdown = async (): Promise<void> => {
    await Promise.all(workers.map((w) => w.close()));
    await closeMongo();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

const isMain = process.argv[1]?.endsWith('worker.ts') || process.argv[1]?.endsWith('worker.js');
if (isMain) {
  main().catch((err) => {
    // bearer:disable javascript_lang_logger_leak
    logger.error({ err }, 'Fatal worker boot error');
    process.exit(1);
  });
}
