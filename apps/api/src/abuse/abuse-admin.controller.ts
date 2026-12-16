import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import {
  abuseReportListQuerySchema,
  updateAbuseReportSchema,
  type AbuseReport,
  type AbuseReportListPage,
} from '@linkforge/contracts';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { SessionGuard } from '../auth/session.guard';
import { getClientIp } from '../common/client-ip';
import type { AbuseService } from './abuse.service';

const reportIdSchema = z.uuid();

function requireReportId(value: string): string {
  if (!reportIdSchema.safeParse(value).success) {
    throw new BadRequestException({
      code: 'INVALID_ABUSE_REPORT_ID',
      message: 'A valid abuse report ID is required',
    });
  }

  return value;
}

@ApiTags('abuse-admin')
@ApiCookieAuth('better-auth.session_token')
@Controller('admin/abuse-reports')
@UseGuards(SessionGuard, PlatformAdminGuard)
export class AbuseAdminController {
  constructor(private readonly abuse: AbuseService) {}

  @Get()
  @ApiOperation({ summary: 'List abuse reports for platform administrators' })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['open', 'reviewing', 'resolved', 'dismissed'],
  })
  @ApiQuery({ name: 'cursor', required: false, description: 'Opaque pagination cursor' })
  @ApiQuery({ name: 'limit', required: false, description: 'Page size, 1-100' })
  @ApiOkResponse({ description: 'Cursor-paginated abuse reports' })
  async list(@Query() query: unknown): Promise<AbuseReportListPage> {
    return this.abuse.list(abuseReportListQuerySchema.parse(query));
  }

  @Patch(':reportId')
  @ApiOperation({ summary: 'Update an abuse report status and resolution notes' })
  @ApiParam({ name: 'reportId', description: 'Abuse report UUID' })
  @ApiBody({ description: 'New status and optional resolution notes', required: true })
  @ApiOkResponse({ description: 'Updated abuse report' })
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reportId') rawReportId: string,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<{ data: AbuseReport }> {
    const reportId = requireReportId(rawReportId);
    const input = updateAbuseReportSchema.parse(body);

    return {
      data: await this.abuse.update(reportId, user.id, input, getClientIp(request)),
    };
  }
}
