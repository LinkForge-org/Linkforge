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
} from '@nestjs/swagger';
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
import type { AuthenticatedUser, WorkspaceContext } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { SessionGuard } from '../auth/session.guard';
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
  constructor(private readonly links: LinksService) {}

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
  @RequireWorkspacePermission('links:create')
  @ApiOperation({ summary: 'Create a short link' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiBody({ description: 'Destination and optional link settings', required: true })
  @ApiCreatedResponse({ description: 'Created link' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() body: unknown,
  ): Promise<{ data: LinkSummary }> {
    const input: CreateLinkInput = createLinkSchema.parse(body);

    return {
      data: await this.links.create(workspace.workspaceId, user.id, input),
    };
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
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('linkId') rawLinkId: string,
    @Body() body: unknown,
  ): Promise<{ data: LinkSummary }> {
    const input: UpdateLinkInput = updateLinkSchema.parse(body);

    return {
      data: await this.links.update(workspace.workspaceId, requireLinkId(rawLinkId), input),
    };
  }

  @Delete(':linkId')
  @HttpCode(HttpStatus.OK)
  @RequireWorkspacePermission('links:delete')
  @ApiOperation({ summary: 'Soft-delete a link' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiParam({ name: 'linkId', description: 'Link UUID' })
  @ApiOkResponse({ description: 'Deleted link ID' })
  async remove(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('linkId') rawLinkId: string,
  ): Promise<{ data: DeleteLinkResult }> {
    return {
      data: await this.links.remove(workspace.workspaceId, requireLinkId(rawLinkId)),
    };
  }
}
