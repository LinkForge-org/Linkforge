import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import type { RequestWithId } from '../common/request-id.middleware';
import type { MetricsService } from './metrics.service';

export function resolveRouteLabel(request: Pick<Request, 'baseUrl' | 'route'>): string {
  const route = request.route as { path?: unknown } | undefined;
  const routePath = route?.path;

  if (typeof routePath !== 'string' || routePath.length === 0) {
    return 'unmatched';
  }

  const baseUrl = request.baseUrl ?? '';

  if (!baseUrl || routePath === baseUrl || routePath.startsWith(`${baseUrl}/`)) {
    return routePath;
  }

  return `${baseUrl}${routePath}`;
}

function isQuietPath(path: string): boolean {
  return path === '/v1/health' || path.startsWith('/v1/health/') || path === '/v1/metrics';
}

export function createHttpObservabilityMiddleware(metrics: MetricsService) {
  const logger = new Logger('HttpRequest');

  return (request: RequestWithId, response: Response, next: NextFunction): void => {
    const startedAt = process.hrtime.bigint();
    let recorded = false;

    metrics.requestStarted();

    const finish = (): void => {
      if (recorded) {
        return;
      }

      recorded = true;

      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      const method = request.method.toUpperCase();
      const route = resolveRouteLabel(request);
      const status = response.statusCode;

      metrics.requestFinished();
      metrics.observe({
        method,
        route,
        status,
        durationSeconds: durationMs / 1000,
      });

      if (isQuietPath(request.path)) {
        return;
      }

      const line = JSON.stringify({
        event: 'http.request',
        timestamp: new Date().toISOString(),
        requestId: request.requestId,
        method,
        path: request.path,
        route,
        status,
        durationMs: Number(durationMs.toFixed(2)),
      });

      if (status >= 500) {
        logger.error(line);
      } else if (status >= 400) {
        logger.warn(line);
      } else {
        logger.log(line);
      }
    };

    response.once('finish', finish);
    response.once('close', finish);
    next();
  };
}
