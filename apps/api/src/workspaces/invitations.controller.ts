import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import type {
  AcceptWorkspaceInvitationResult,
  WorkspaceInvitationPreview,
} from '@linkforge/contracts';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { SessionGuard } from '../auth/session.guard';
import { getClientIp } from '../common/client-ip';
import { WorkspaceMembersService } from '../workspaces/workspace-members.service';

const invitationTokenSchema = z
  .string()
  .min(32)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/);

function requireInvitationToken(value: string): string {
  if (!invitationTokenSchema.safeParse(value).success) {
    throw new NotFoundException({
      code: 'INVITATION_NOT_FOUND',
      message: 'Invitation not found',
    });
  }

  return value;
}

@ApiTags('invitations')
@Controller('invitations')
export class InvitationsController {
  constructor(
    private readonly members: WorkspaceMembersService,
    private readonly audit: AuditService,
  ) {}

  @Get(':token')
  @ApiOperation({ summary: 'Preview a workspace invitation' })
  @ApiParam({ name: 'token', description: 'Invitation token' })
  @ApiOkResponse({ description: 'Invitation details without authentication' })
  async preview(@Param('token') rawToken: string): Promise<{ data: WorkspaceInvitationPreview }> {
    return {
      data: await this.members.previewInvitation(requireInvitationToken(rawToken)),
    };
  }

  @Post(':token/accept')
  @UseGuards(SessionGuard)
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({ summary: 'Accept a workspace invitation' })
  @ApiParam({ name: 'token', description: 'Invitation token' })
  @ApiOkResponse({ description: 'Joined workspace and assigned role' })
  async accept(
    @CurrentUser() user: AuthenticatedUser,
    @Param('token') rawToken: string,
    @Req() request: Request,
  ): Promise<{ data: AcceptWorkspaceInvitationResult }> {
    const token = requireInvitationToken(rawToken);
    const outcome = await this.members.acceptInvitation(user, token);

    if (outcome.newlyAccepted) {
      await this.audit.record({
        workspaceId: outcome.workspaceId,
        actorUserId: user.id,
        action: 'workspace_member.invitation_accepted',
        resourceType: 'workspace_invitation',
        resourceId: outcome.invitationId,
        metadata: {
          role: outcome.role,
        },
        ipAddress: getClientIp(request),
      });
    }

    return {
      data: {
        workspaceId: outcome.workspaceId,
        role: outcome.role,
        alreadyMember: outcome.alreadyMember,
      },
    };
  }
}
