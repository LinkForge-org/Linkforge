import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedirectRedisService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(RedirectRedisService.name);
  private readonly client: Redis;
  private degraded = false;

  constructor(config: ConfigService) {
    this.client = new Redis(config.getOrThrow<string>('REDIS_URL'), {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      retryStrategy: (attempt) => Math.min(attempt * 250, 5000),
    });

    this.client.on('error', (error: Error) => {
      this.markDegraded(error);
    });

    this.client.on('ready', () => {
      if (this.degraded) {
        this.logger.log(JSON.stringify({ event: 'redirect.cache.recovered' }));
      }

      this.degraded = false;
    });
  }

  onModuleInit(): void {
    void this.client.connect().catch((error: unknown) => {
      this.markDegraded(error);
    });
  }

  async get(key: string): Promise<string | null> {
    try {
      return await this.client.get(key);
    } catch (error) {
      this.markDegraded(error);
      return null;
    }
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    try {
      await this.client.set(key, value, 'EX', ttlSeconds);
    } catch (error) {
      this.markDegraded(error);
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.client.del(key);
    } catch (error) {
      this.markDegraded(error);
    }
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.client.status === 'ready') {
      await this.client.quit();
      return;
    }

    this.client.disconnect();
  }

  private markDegraded(error: unknown): void {
    if (!this.degraded) {
      this.degraded = true;
      this.logger.warn(
        JSON.stringify({
          event: 'redirect.cache.unavailable',
          error: error instanceof Error ? error.message : 'unknown redis error',
        }),
      );
    }
  }
}
