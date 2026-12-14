import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { HealthStatus } from '@linkforge/contracts';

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
}
