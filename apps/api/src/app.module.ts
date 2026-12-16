import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AbuseModule } from './abuse/abuse.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { validateEnv } from './config/env';
import { DatabaseModule } from './database/database.module';
import { DomainsModule } from './domains/domains.module';
import { HealthModule } from './health/health.module';
import { LinksModule } from './links/links.module';
import { ObservabilityModule } from './observability/observability.module';
import { RateLimitModule } from './rate-limit/rate-limit.module';
import { RedirectsModule } from './redirects/redirects.module';
import { WorkspacesModule } from './workspaces/workspaces.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ['.env.local', '.env', '../../.env'],
      validate: validateEnv,
    }),
    ObservabilityModule,
    RateLimitModule,
    DatabaseModule,
    AuthModule,
    WorkspacesModule,
    AuditModule,
    AbuseModule,
    AnalyticsModule,
    LinksModule,
    RedirectsModule,
    DomainsModule,
    HealthModule,
  ],
})
export class AppModule {}
