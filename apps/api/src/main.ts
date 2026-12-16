import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { toNodeHandler } from 'better-auth/node';
import { AppModule } from './app.module';
import { AuthService } from './auth/auth.service';
import { ApiExceptionFilter } from './common/api-exception.filter';
import { requestIdMiddleware } from './common/request-id.middleware';
import { securityHeadersMiddleware } from './common/security-headers.middleware';
import { MetricsService } from './observability/metrics.service';
import { createHttpObservabilityMiddleware } from './observability/http-observability.middleware';
import { createRateLimitMiddleware } from './rate-limit/rate-limit.middleware';
import { RateLimitService } from './rate-limit/rate-limit.service';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });

  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('API_PORT');
  const webOrigin = config.getOrThrow<string>('WEB_ORIGIN');

  app.disable('x-powered-by');
  app.set('trust proxy', config.getOrThrow<boolean>('TRUST_PROXY'));
  app.use(securityHeadersMiddleware);
  app.use(requestIdMiddleware);
  app.enableCors({
    origin: webOrigin,
    credentials: true,
    exposedHeaders: [
      'x-request-id',
      'RateLimit-Limit',
      'RateLimit-Remaining',
      'RateLimit-Reset',
      'Retry-After',
    ],
  });

  const metrics = app.get(MetricsService);
  const rateLimit = app.get(RateLimitService);
  app.use(createHttpObservabilityMiddleware(metrics));
  app.use(createRateLimitMiddleware((policy, identifier) => rateLimit.consume(policy, identifier)));

  const auth = app.get(AuthService);
  app.use('/api/auth', toNodeHandler(auth.auth));

  app.useBodyParser('json', { limit: '1mb' });
  app.useBodyParser('urlencoded', { extended: true, limit: '1mb' });

  app.setGlobalPrefix('v1', {
    exclude: [
      { path: 'r/:shortCode', method: RequestMethod.GET },
      { path: 'r/:shortCode', method: RequestMethod.HEAD },
    ],
  });
  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableShutdownHooks();

  const swaggerConfig = new DocumentBuilder()
    .setTitle('LinkForge API')
    .setDescription('Versioned API for the LinkForge URL shortener platform')
    .setVersion('0.1.0')
    .addTag('health')
    .addTag('auth')
    .addTag('workspaces')
    .addTag('workspace-members')
    .addTag('invitations')
    .addTag('links')
    .addTag('analytics')
    .addTag('redirects')
    .addTag('abuse')
    .addTag('abuse-admin')
    .addTag('audit')
    .addCookieAuth('better-auth.session_token')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document, {
    jsonDocumentUrl: 'docs-json',
  });

  await app.listen(port);
}

bootstrap().catch((error: unknown) => {
  console.error(
    JSON.stringify({
      level: 'error',
      service: 'linkforge-api',
      message: 'API failed to start',
      error: error instanceof Error ? error.message : 'unknown error',
    }),
  );
  process.exitCode = 1;
});
