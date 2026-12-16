import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { createAbuseReportSchema, type AbuseReportReceipt } from '@linkforge/contracts';
import { getClientIp } from '../common/client-ip';
import { AbuseService } from './abuse.service';

@ApiTags('abuse')
@Controller('abuse-reports')
export class AbuseController {
  constructor(private readonly abuse: AbuseService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Report a LinkForge short link for abuse' })
  @ApiBody({ description: 'Reported URL, reason, and optional details', required: true })
  @ApiCreatedResponse({ description: 'The abuse report receipt' })
  @ApiTooManyRequestsResponse({ description: 'Too many submissions; retry later' })
  async create(
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<{ data: AbuseReportReceipt }> {
    const input = createAbuseReportSchema.parse(body);

    return {
      data: await this.abuse.create(input, getClientIp(request)),
    };
  }
}
