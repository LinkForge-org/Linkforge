import { BadRequestException, Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import {
  analyticsQuerySchema,
  type LinkAnalytics,
  type WorkspaceAnalytics,
} from '@linkforge/contracts';
import { z } from 'zod';
import { SessionGuard } from '../auth/session.guard';
import type { WorkspaceContext } from '../auth/auth.types';
import { CurrentWorkspace } from '../workspaces/current-workspace.decorator';
import { RequireWorkspacePermission } from '../workspaces/workspace-permission.decorator';
import { WorkspaceAccessGuard } from '../workspaces/workspace-access.guard';
import { AnalyticsService } from './analytics.service';

const linkIdSchema = z.uuid();

function requireLinkId(value: string): string {
  if (!linkIdSchema.safeParse(value).success) {
    throw new BadRequestException({
      code: 'INVALID_LINK_ID',
      message: 'A valid link ID is required',
    });
  }

  return value;
}

@ApiTags('analytics')
@ApiCookieAuth('better-auth.session_token')
@Controller('workspaces/:workspaceId/analytics')
@UseGuards(SessionGuard, WorkspaceAccessGuard)
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get()
  @RequireWorkspacePermission('analytics:read')
  @ApiOperation({ summary: 'Get workspace click totals and time series' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiQuery({ name: 'days', required: false, enum: [7, 30, 90] })
  @ApiOkResponse({ description: 'Workspace analytics for the selected UTC range' })
  async workspace(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Query() query: unknown,
  ): Promise<{ data: WorkspaceAnalytics }> {
    const { days } = analyticsQuerySchema.parse(query);

    return {
      data: await this.analytics.getWorkspaceAnalytics(workspace.workspaceId, days),
    };
  }

  @Get('links/:linkId')
  @RequireWorkspacePermission('analytics:read')
  @ApiOperation({ summary: 'Get click totals and time series for a link' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiParam({ name: 'linkId', description: 'Link UUID' })
  @ApiQuery({ name: 'days', required: false, enum: [7, 30, 90] })
  @ApiOkResponse({ description: 'Link analytics for the selected UTC range' })
  async link(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('linkId') rawLinkId: string,
    @Query() query: unknown,
  ): Promise<{ data: LinkAnalytics }> {
    const { days } = analyticsQuerySchema.parse(query);

    return {
      data: await this.analytics.getLinkAnalytics(
        workspace.workspaceId,
        requireLinkId(rawLinkId),
        days,
      ),
    };
  }
}
