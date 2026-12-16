import { Body, Controller, Get, Param, Patch, Req, UseGuards } from '@nestjs/common';
import {
  ApiBody,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import {
  updateWorkspaceSchema,
  type UpdateWorkspaceInput,
  type WorkspaceDetail,
  type WorkspaceMember,
  type WorkspaceSummary,
} from '@linkforge/contracts';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { SessionGuard } from '../auth/session.guard';
import { getClientIp } from '../common/client-ip';
import { CurrentWorkspace } from './current-workspace.decorator';
import type { WorkspaceContext } from '../auth/auth.types';
import { RequireWorkspacePermission } from './workspace-permission.decorator';
import { WorkspaceAccessGuard } from './workspace-access.guard';
import { WorkspacesService } from './workspaces.service';

@ApiTags('workspaces')
@ApiCookieAuth('better-auth.session_token')
@Controller('workspaces')
@UseGuards(SessionGuard)
export class WorkspacesController {
  constructor(
    private readonly workspaces: WorkspacesService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List workspaces for the authenticated user' })
  @ApiOkResponse({ description: 'Workspaces the user belongs to' })
  async list(@CurrentUser() user: AuthenticatedUser): Promise<{ data: WorkspaceSummary[] }> {
    return {
      data: await this.workspaces.listForUser(user),
    };
  }

  @Get(':workspaceId')
  @UseGuards(WorkspaceAccessGuard)
  @RequireWorkspacePermission('workspace:read')
  @ApiOperation({ summary: 'Get a workspace the authenticated user belongs to' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiOkResponse({ description: 'Workspace details and members' })
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
  ): Promise<{ data: WorkspaceDetail }> {
    return {
      data: await this.workspaces.getWorkspace(user, workspaceId),
    };
  }

  @Patch(':workspaceId')
  @UseGuards(WorkspaceAccessGuard)
  @RequireWorkspacePermission('workspace:update')
  @ApiOperation({ summary: 'Rename a workspace' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiBody({ description: 'Workspace name', required: true })
  @ApiOkResponse({ description: 'Updated workspace summary' })
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<{ data: WorkspaceSummary }> {
    const input: UpdateWorkspaceInput = updateWorkspaceSchema.parse(body);
    const updated = await this.workspaces.updateWorkspaceName(user, workspaceId, input.name);

    await this.audit.record({
      workspaceId,
      actorUserId: user.id,
      action: 'workspace.updated',
      resourceType: 'workspace',
      resourceId: workspaceId,
      ipAddress: getClientIp(request),
    });

    return { data: updated };
  }

  @Get(':workspaceId/members')
  @UseGuards(WorkspaceAccessGuard)
  @RequireWorkspacePermission('members:read')
  @ApiOperation({ summary: 'List members of a workspace' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiOkResponse({ description: 'Workspace members' })
  async members(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
  ): Promise<{ data: WorkspaceMember[] }> {
    return {
      data: await this.workspaces.listMembers(user, workspace.workspaceId),
    };
  }
}
