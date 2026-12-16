import { Module } from '@nestjs/common';
import { AnalyticsModule } from '../analytics/analytics.module';
import { RedirectCacheService } from './redirect-cache.service';
import { RedirectRedisService } from './redirect-redis.service';
import { RedirectsController } from './redirects.controller';
import { RedirectsRepository } from './redirects.repository';
import { RedirectsService } from './redirects.service';

@Module({
  imports: [AnalyticsModule],
  controllers: [RedirectsController],
  providers: [RedirectRedisService, RedirectCacheService, RedirectsRepository, RedirectsService],
  exports: [RedirectCacheService],
})
export class RedirectsModule {}
