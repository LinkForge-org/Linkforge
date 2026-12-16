import path from 'node:path';
import { config as loadEnv } from 'dotenv';
import Redis from 'ioredis';
import { Worker } from 'bullmq';
import {
  CLICK_EVENT_JOB_NAME,
  CLICK_EVENTS_QUEUE_NAME,
  clickEventJobSchema,
  type ClickEventJob,
} from '@linkforge/contracts';
import { createDatabaseClient } from '@linkforge/database';
import { processClickEvent } from './click-processor';
import { loadWorkerEnv } from './config/env';

loadEnv({ path: path.resolve(process.cwd(), '../../.env'), quiet: true });
loadEnv({ path: path.resolve(process.cwd(), '.env'), quiet: true });

function log(level: 'info' | 'error', message: string, extra?: Record<string, unknown>): void {
  const payload = JSON.stringify({
    level,
    service: 'linkforge-worker',
    message,
    ...extra,
  });

  if (level === 'error') {
    console.error(payload);
    return;
  }

  console.log(payload);
}

async function main(): Promise<void> {
  const env = loadWorkerEnv();
  const database = createDatabaseClient({
    connectionString: env.DATABASE_URL,
    max: env.ANALYTICS_CLICK_CONCURRENCY + 2,
  });
  const redis = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  });
  let shuttingDown = false;

  redis.on('error', (error: Error) => {
    const code = (error as NodeJS.ErrnoException).code;
    log('error', 'redis connection error', {
      error: error.message || error.name || 'unknown redis error',
      ...(code ? { code } : {}),
    });
  });

  const worker = new Worker<ClickEventJob>(
    CLICK_EVENTS_QUEUE_NAME,
    async (job) => {
      if (job.name !== CLICK_EVENT_JOB_NAME) {
        throw new Error(`Unsupported job name: ${job.name}`);
      }

      const payload = clickEventJobSchema.parse(job.data);

      await processClickEvent(database.db, payload);
    },
    {
      connection: redis,
      concurrency: env.ANALYTICS_CLICK_CONCURRENCY,
    },
  );

  worker.on('failed', (job, error) => {
    log('error', 'click event processing failed', {
      jobId: job?.id ?? null,
      eventId: typeof job?.data?.eventId === 'string' ? job.data.eventId : null,
      error: error.message || error.name,
    });
  });

  worker.on('error', (error: Error) => {
    log('error', 'worker queue error', {
      error: error.message || error.name,
    });
  });

  try {
    await database.pool.query('select 1');
    await worker.waitUntilReady();
  } catch (error) {
    await worker.close();
    await database.close();
    redis.disconnect();
    throw error;
  }

  log('info', 'worker runtime ready', {
    environment: env.NODE_ENV,
    queue: CLICK_EVENTS_QUEUE_NAME,
    concurrency: env.ANALYTICS_CLICK_CONCURRENCY,
  });

  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    log('info', 'worker shutting down', { signal });

    await worker.close();
    await database.close();

    if (redis.status === 'ready') {
      await redis.quit();
    } else {
      redis.disconnect();
    }

    process.exit(0);
  };

  process.once('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

main().catch((error: unknown) => {
  log('error', 'worker failed to start', {
    error: error instanceof Error ? error.message || error.name : 'unknown error',
  });
  process.exit(1);
});
