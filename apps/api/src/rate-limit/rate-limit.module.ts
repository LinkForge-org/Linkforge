import { Global, Module } from '@nestjs/common';
import { LinkCreationThrottleGuard } from './link-creation-throttle.guard';
import { RateLimitService } from './rate-limit.service';

@Global()
@Module({
  providers: [RateLimitService, LinkCreationThrottleGuard],
  exports: [RateLimitService, LinkCreationThrottleGuard],
})
export class RateLimitModule {}
