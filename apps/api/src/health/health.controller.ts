import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { sql } from 'drizzle-orm';
import type { Response } from 'express';
import type { HealthStatus, ReadinessStatus } from '@linkforge/contracts';
import { DatabaseService } from '../database/database.service';

const SERVICE_NAME = 'linkforge-api';
const SERVICE_VERSION = '0.1.0';

function createHealthStatus(): HealthStatus {
  return {
    status: 'ok',
    service: SERVICE_NAME,
    version: SERVICE_VERSION,
    timestamp: new Date().toISOString(),
  };
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  @ApiOperation({ summary: 'Report API liveness' })
  @ApiOkResponse({ description: 'The API process is alive' })
  getHealth(): HealthStatus {
    return createHealthStatus();
  }

  @Get('live')
  @ApiOperation({ summary: 'Report API liveness for orchestrators' })
  @ApiOkResponse({ description: 'The API process is alive' })
  getLiveness(): HealthStatus {
    return createHealthStatus();
  }

  @Get('ready')
  @ApiOperation({ summary: 'Report whether the API can serve traffic' })
  @ApiOkResponse({ description: 'The API and its required dependencies are ready' })
  @ApiServiceUnavailableResponse({ description: 'A required dependency is unavailable' })
  async getReadiness(@Res({ passthrough: true }) response: Response): Promise<ReadinessStatus> {
    let databaseReady = true;

    try {
      await this.database.db.execute(sql`select 1`);
    } catch {
      databaseReady = false;
    }

    if (!databaseReady) {
      response.status(HttpStatus.SERVICE_UNAVAILABLE);
    }

    return {
      status: databaseReady ? 'ready' : 'not_ready',
      service: SERVICE_NAME,
      version: SERVICE_VERSION,
      timestamp: new Date().toISOString(),
      checks: {
        database: databaseReady ? 'ok' : 'error',
      },
    };
  }
}
