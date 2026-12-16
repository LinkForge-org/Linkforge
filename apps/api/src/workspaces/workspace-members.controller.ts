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
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import {
  createWorkspaceInvitationSchema,
  updateWorkspaceMemberSchema,
  type CreateWorkspaceInvitationInput,
  type UpdateWorkspaceMemberInput,
  type WorkspaceInvitation,
  type WorkspaceInvitationCreated,
  type WorkspaceInvitationRevocationResult,
  type WorkspaceMember,
  type WorkspaceMemberRemovalResult,
} from '@linkforge/contracts';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser, WorkspaceContext } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { SessionGuard } from '../auth/session.guard';
import { getClientIp } from '../common/client-ip';
import { MemberInvitationThrottleGuard } from '../rate-limit/member-invitation-throttle.guard';
import { CurrentWorkspace } from './current-workspace.decorator';
import { RequireWorkspacePermission } from './workspace-permission.decorator';
import { WorkspaceAccessGuard } from './workspace-access.guard';
import { WorkspaceMembersService } from './workspace-members.service';

const invitationIdSchema = z.uuid();
const memberUserIdSchema = z.string().trim().min(1).max(200);

function requireInvitationId(value: string): string {
  if (!invitationIdSchema.safeParse(value).success) {
    throw new BadRequestException({
      code: 'INVALID_INVITATION_ID',
      message: 'A valid invitation ID is required',
    });
  }

  return value;
}

function requireMemberUserId(value: string): string {
  if (!memberUserIdSchema.safeParse(value).success) {
    throw new BadRequestException({
      code: 'INVALID_MEMBER_ID',
      message: 'A valid member ID is required',
    });
  }

  return value;
}

@ApiTags('workspace-members')
@ApiCookieAuth('better-auth.session_token')
@Controller('workspaces/:workspaceId')
@UseGuards(SessionGuard, WorkspaceAccessGuard)
export class WorkspaceMembersController {
  constructor(
    private readonly members: WorkspaceMembersService,
    private readonly audit: AuditService,
  ) {}

  @Get('invitations')
  @RequireWorkspacePermission('members:manage')
  @ApiOperation({ summary: 'List pending workspace invitations' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiOkResponse({ description: 'Pending invitations' })
  async listInvitations(
    @CurrentWorkspace() workspace: WorkspaceContext,
  ): Promise<{ data: WorkspaceInvitation[] }> {
    return {
      data: await this.members.listInvitations(workspace.workspaceId),
    };
  }

  @Post('invitations')
  @UseGuards(MemberInvitationThrottleGuard)
  @RequireWorkspacePermission('members:manage')
  @ApiOperation({ summary: 'Invite an email address to the workspace' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiBody({ description: 'Invitee email and role', required: true })
  @ApiCreatedResponse({ description: 'Created invitation and acceptance URL' })
  @ApiTooManyRequestsResponse({ description: 'Per-user invitation throttle reached' })
  async createInvitation(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<{ data: WorkspaceInvitationCreated }> {
    const input: CreateWorkspaceInvitationInput = createWorkspaceInvitationSchema.parse(body);
    const created = await this.members.createInvitation(user, workspace, input);

    await this.audit.record({
      workspaceId: workspace.workspaceId,
      actorUserId: user.id,
      action: 'workspace_member.invited',
      resourceType: 'workspace_invitation',
      resourceId: created.invitation.id,
      metadata: {
        email: created.invitation.email,
        role: created.invitation.role,
      },
      ipAddress: getClientIp(request),
    });

    return { data: created };
  }

  @Delete('invitations/:invitationId')
  @HttpCode(HttpStatus.OK)
  @RequireWorkspacePermission('members:manage')
  @ApiOperation({ summary: 'Revoke a pending workspace invitation' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiParam({ name: 'invitationId', description: 'Invitation UUID' })
  @ApiOkResponse({ description: 'Revoked invitation ID' })
  async revokeInvitation(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('invitationId') rawInvitationId: string,
    @Req() request: Request,
  ): Promise<{ data: WorkspaceInvitationRevocationResult }> {
    const invitationId = requireInvitationId(rawInvitationId);
    const revoked = await this.members.revokeInvitation(workspace.workspaceId, invitationId);

    await this.audit.record({
      workspaceId: workspace.workspaceId,
      actorUserId: user.id,
      action: 'workspace_member.invitation_revoked',
      resourceType: 'workspace_invitation',
      resourceId: invitationId,
      ipAddress: getClientIp(request),
    });

    return { data: revoked };
  }

  @Patch('members/:userId')
  @RequireWorkspacePermission('members:manage')
  @ApiOperation({ summary: 'Change a workspace member role' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiParam({ name: 'userId', description: 'Member user ID' })
  @ApiBody({ description: 'New member role', required: true })
  @ApiOkResponse({ description: 'Updated workspace member' })
  async updateMember(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('userId') rawUserId: string,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<{ data: WorkspaceMember }> {
    const userId = requireMemberUserId(rawUserId);
    const input: UpdateWorkspaceMemberInput = updateWorkspaceMemberSchema.parse(body);
    const updated = await this.members.updateMemberRole(user, workspace, userId, input);

    await this.audit.record({
      workspaceId: workspace.workspaceId,
      actorUserId: user.id,
      action: 'workspace_member.role_changed',
      resourceType: 'workspace_member',
      resourceId: userId,
      metadata: {
        role: updated.role,
      },
      ipAddress: getClientIp(request),
    });

    return { data: updated };
  }

  @Delete('members/:userId')
  @HttpCode(HttpStatus.OK)
  @RequireWorkspacePermission('members:manage')
  @ApiOperation({ summary: 'Remove a member from the workspace' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiParam({ name: 'userId', description: 'Member user ID' })
  @ApiOkResponse({ description: 'Removed member user ID' })
  async removeMember(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('userId') rawUserId: string,
    @Req() request: Request,
  ): Promise<{ data: WorkspaceMemberRemovalResult }> {
    const userId = requireMemberUserId(rawUserId);
    const removed = await this.members.removeMember(user, workspace, userId);

    await this.audit.record({
      workspaceId: workspace.workspaceId,
      actorUserId: user.id,
      action: 'workspace_member.removed',
      resourceType: 'workspace_member',
      resourceId: userId,
      ipAddress: getClientIp(request),
    });

    return { data: removed };
  }
}
