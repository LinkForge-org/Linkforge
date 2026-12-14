import path from 'node:path';
import { config as loadEnv } from 'dotenv';
import Redis from 'ioredis';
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
  const redis = new Redis(env.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  });

  redis.on('error', (error: Error) => {
    const code = (error as NodeJS.ErrnoException).code;
    log('error', 'redis connection error', {
      error: error.message || error.name || 'unknown redis error',
      ...(code ? { code } : {}),
    });
  });

  try {
    await redis.connect();
    await redis.ping();
  } catch (error) {
    redis.disconnect();
    throw error;
  }

  log('info', 'worker runtime ready', { environment: env.NODE_ENV });

  let shuttingDown = false;

  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    log('info', 'worker shutting down', { signal });
    await redis.quit();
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
