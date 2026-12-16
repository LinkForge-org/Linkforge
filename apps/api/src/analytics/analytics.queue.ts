import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CLICK_EVENT_JOB_NAME,
  CLICK_EVENTS_QUEUE_NAME,
  type ClickEventJob,
} from '@linkforge/contracts';
import { Queue } from 'bullmq';
import Redis from 'ioredis';

@Injectable()
export class AnalyticsQueueService implements OnApplicationShutdown {
  private readonly logger = new Logger(AnalyticsQueueService.name);
  private readonly connection: Redis;
  private readonly queue: Queue<ClickEventJob>;
  private degraded = false;

  constructor(config: ConfigService) {
    this.connection = new Redis(config.getOrThrow<string>('REDIS_URL'), {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      retryStrategy: (attempt) => Math.min(attempt * 250, 5000),
    });

    this.connection.on('error', (error: Error) => {
      this.markDegraded(error);
    });

    this.connection.on('ready', () => {
      if (this.degraded) {
        this.logger.log(JSON.stringify({ event: 'analytics.queue.recovered' }));
      }

      this.degraded = false;
    });

    this.queue = new Queue<ClickEventJob>(CLICK_EVENTS_QUEUE_NAME, {
      connection: this.connection,
      defaultJobOptions: {
        attempts: 5,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
        removeOnComplete: {
          age: 3600,
          count: 1000,
        },
        removeOnFail: {
          age: 7 * 24 * 3600,
          count: 5000,
        },
      },
    });

    this.queue.on('error', (error: Error) => {
      this.markDegraded(error);
    });
  }

  async enqueue(job: ClickEventJob): Promise<void> {
    await this.queue.add(CLICK_EVENT_JOB_NAME, job, {
      jobId: job.eventId,
    });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.queue.close();

    if (this.connection.status !== 'end') {
      this.connection.disconnect();
    }
  }

  private markDegraded(error: unknown): void {
    if (!this.degraded) {
      this.degraded = true;
      this.logger.warn(
        JSON.stringify({
          event: 'analytics.queue.unavailable',
          error: error instanceof Error ? error.message : 'unknown redis error',
        }),
      );
    }
  }
}
