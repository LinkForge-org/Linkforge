import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';
import {
  createLinkSchema,
  linkListQuerySchema,
  updateLinkSchema,
  type CreateLinkInput,
  type DeleteLinkResult,
  type LinkListPage,
  type LinkSummary,
  type UpdateLinkInput,
} from '@linkforge/contracts';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser, WorkspaceContext } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { SessionGuard } from '../auth/session.guard';
import { getClientIp } from '../common/client-ip';
import { LinkCreationThrottleGuard } from '../rate-limit/link-creation-throttle.guard';
import { CurrentWorkspace } from '../workspaces/current-workspace.decorator';
import { RequireWorkspacePermission } from '../workspaces/workspace-permission.decorator';
import { WorkspaceAccessGuard } from '../workspaces/workspace-access.guard';
import { LinksService } from './links.service';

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

@ApiTags('links')
@ApiCookieAuth('better-auth.session_token')
@Controller('workspaces/:workspaceId/links')
@UseGuards(SessionGuard, WorkspaceAccessGuard)
export class LinksController {
  constructor(
    private readonly links: LinksService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @RequireWorkspacePermission('links:read')
  @ApiOperation({ summary: 'List, search and filter workspace links' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiQuery({ name: 'search', required: false, description: 'Alias, destination or title' })
  @ApiQuery({
    name: 'state',
    required: false,
    enum: ['all', 'active', 'paused', 'disabled', 'expired'],
  })
  @ApiQuery({ name: 'cursor', required: false, description: 'Opaque pagination cursor' })
  @ApiQuery({ name: 'limit', required: false, description: 'Page size, 1-100' })
  @ApiOkResponse({ description: 'Cursor-paginated links' })
  async list(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Query() query: unknown,
  ): Promise<LinkListPage> {
    return this.links.list(workspace.workspaceId, linkListQuerySchema.parse(query));
  }

  @Post()
  @UseGuards(LinkCreationThrottleGuard)
  @RequireWorkspacePermission('links:create')
  @ApiOperation({ summary: 'Create a short link' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiBody({ description: 'Destination and optional link settings', required: true })
  @ApiCreatedResponse({ description: 'Created link' })
  @ApiTooManyRequestsResponse({ description: 'Per-user link creation throttle reached' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<{ data: LinkSummary }> {
    const input: CreateLinkInput = createLinkSchema.parse(body);
    const created = await this.links.create(workspace.workspaceId, user.id, input);

    await this.audit.record({
      workspaceId: workspace.workspaceId,
      actorUserId: user.id,
      action: 'link.created',
      resourceType: 'link',
      resourceId: created.id,
      metadata: {
        shortCode: created.shortCode,
        hasExpiry: created.expiresAt !== null,
        hasClickLimit: created.maxClicks !== null,
      },
      ipAddress: getClientIp(request),
    });

    return { data: created };
  }

  @Get(':linkId')
  @RequireWorkspacePermission('links:read')
  @ApiOperation({ summary: 'Get a workspace link' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiParam({ name: 'linkId', description: 'Link UUID' })
  @ApiOkResponse({ description: 'Link details' })
  async get(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('linkId') rawLinkId: string,
  ): Promise<{ data: LinkSummary }> {
    return {
      data: await this.links.get(workspace.workspaceId, requireLinkId(rawLinkId)),
    };
  }

  @Patch(':linkId')
  @RequireWorkspacePermission('links:update')
  @ApiOperation({ summary: 'Update link metadata, destination or state' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiParam({ name: 'linkId', description: 'Link UUID' })
  @ApiBody({ description: 'Fields to update', required: true })
  @ApiOkResponse({ description: 'Updated link' })
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('linkId') rawLinkId: string,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<{ data: LinkSummary }> {
    const linkId = requireLinkId(rawLinkId);
    const input: UpdateLinkInput = updateLinkSchema.parse(body);
    const updated = await this.links.update(workspace.workspaceId, linkId, input);

    await this.audit.record({
      workspaceId: workspace.workspaceId,
      actorUserId: user.id,
      action: 'link.updated',
      resourceType: 'link',
      resourceId: linkId,
      metadata: {
        fields: Object.keys(input).sort(),
      },
      ipAddress: getClientIp(request),
    });

    return { data: updated };
  }

  @Delete(':linkId')
  @HttpCode(HttpStatus.OK)
  @RequireWorkspacePermission('links:delete')
  @ApiOperation({ summary: 'Soft-delete a link' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiParam({ name: 'linkId', description: 'Link UUID' })
  @ApiOkResponse({ description: 'Deleted link ID' })
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('linkId') rawLinkId: string,
    @Req() request: Request,
  ): Promise<{ data: DeleteLinkResult }> {
    const linkId = requireLinkId(rawLinkId);
    const deleted = await this.links.remove(workspace.workspaceId, linkId);

    await this.audit.record({
      workspaceId: workspace.workspaceId,
      actorUserId: user.id,
      action: 'link.deleted',
      resourceType: 'link',
      resourceId: linkId,
      ipAddress: getClientIp(request),
    });

    return { data: deleted };
  }
}
