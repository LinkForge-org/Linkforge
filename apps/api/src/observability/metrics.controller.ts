import { createHash, timingSafeEqual } from 'node:crypto';
import {
  Controller,
  Get,
  Header,
  Headers,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { MetricsService } from './metrics.service';

function sha256(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  private readonly token: string | undefined;

  constructor(
    private readonly metrics: MetricsService,
    config: ConfigService,
  ) {
    this.token = config.get<string>('METRICS_TOKEN');
  }

  @Get()
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  getMetrics(@Headers('authorization') authorization?: string): string {
    if (!this.token) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Metrics are not enabled',
      });
    }

    const provided = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';

    if (provided.length === 0 || !timingSafeEqual(sha256(provided), sha256(this.token))) {
      throw new UnauthorizedException({
        code: 'METRICS_UNAUTHORIZED',
        message: 'A valid metrics bearer token is required',
      });
    }

    return this.metrics.render();
  }
}
