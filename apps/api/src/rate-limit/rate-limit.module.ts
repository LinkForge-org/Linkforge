import { Global, Module } from '@nestjs/common';
import { LinkCreationThrottleGuard } from './link-creation-throttle.guard';
import { MemberInvitationThrottleGuard } from './member-invitation-throttle.guard';
import { RateLimitService } from './rate-limit.service';

@Global()
@Module({
  providers: [RateLimitService, LinkCreationThrottleGuard, MemberInvitationThrottleGuard],
  exports: [RateLimitService, LinkCreationThrottleGuard, MemberInvitationThrottleGuard],
})
export class RateLimitModule {}
