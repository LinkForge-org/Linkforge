import {
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, desc, eq, gt, isNull, lte, sql } from 'drizzle-orm';
import { user, workspaceInvitations, workspaceMembers, workspaces } from '@linkforge/database';
import type {
  AcceptWorkspaceInvitationResult,
  CreateWorkspaceInvitationInput,
  UpdateWorkspaceMemberInput,
  WorkspaceInvitation,
  WorkspaceInvitationCreated,
  WorkspaceInvitationPreview,
  WorkspaceMember,
  WorkspaceMemberRemovalResult,
  WorkspaceInvitationRevocationResult,
} from '@linkforge/contracts';
import type { WorkspaceRole } from '@linkforge/shared';
import type { AuthenticatedUser, WorkspaceContext } from '../auth/auth.types';
import { EmailService } from '../auth/email.service';
import { hasPostgresErrorCode } from '../common/postgres-errors';
import { DatabaseService } from '../database/database.service';
import {
  generateInvitationToken,
  hashInvitationToken,
  INVITATION_TTL_MS,
} from './invitation-token';
import {
  canAssignWorkspaceRole,
  canManageWorkspaceMember,
  workspaceInvitationStatus,
} from './workspace-members.policy';

const invitationSelection = {
  id: workspaceInvitations.id,
  workspaceId: workspaceInvitations.workspaceId,
  email: workspaceInvitations.email,
  role: workspaceInvitations.role,
  invitedByUserId: workspaceInvitations.invitedByUserId,
  invitedByName: user.name,
  expiresAt: workspaceInvitations.expiresAt,
  acceptedAt: workspaceInvitations.acceptedAt,
  revokedAt: workspaceInvitations.revokedAt,
  createdAt: workspaceInvitations.createdAt,
};

type InvitationRow = {
  id: string;
  workspaceId: string;
  email: string;
  role: WorkspaceRole;
  invitedByUserId: string | null;
  invitedByName: string | null;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
};

const memberSelection = {
  userId: user.id,
  name: user.name,
  email: user.email,
  role: workspaceMembers.role,
  joinedAt: workspaceMembers.createdAt,
};

type MemberRow = {
  userId: string;
  name: string;
  email: string;
  role: WorkspaceRole;
  joinedAt: Date;
};

export interface InvitationAcceptanceOutcome extends AcceptWorkspaceInvitationResult {
  invitationId: string;
  newlyAccepted: boolean;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

@Injectable()
export class WorkspaceMembersService {
  private readonly logger = new Logger(WorkspaceMembersService.name);
  private readonly webOrigin: string;

  constructor(
    private readonly database: DatabaseService,
    private readonly email: EmailService,
    config: ConfigService,
  ) {
    this.webOrigin = config.getOrThrow<string>('WEB_ORIGIN').replace(/\/+$/, '');
  }

  async listInvitations(workspaceId: string): Promise<WorkspaceInvitation[]> {
    const rows = await this.database.db
      .select(invitationSelection)
      .from(workspaceInvitations)
      .leftJoin(user, eq(user.id, workspaceInvitations.invitedByUserId))
      .where(
        and(
          eq(workspaceInvitations.workspaceId, workspaceId),
          isNull(workspaceInvitations.acceptedAt),
          isNull(workspaceInvitations.revokedAt),
        ),
      )
      .orderBy(desc(workspaceInvitations.createdAt));

    return rows.map((row) => this.toInvitation(row));
  }

  async createInvitation(
    actor: AuthenticatedUser,
    workspace: WorkspaceContext,
    input: CreateWorkspaceInvitationInput,
  ): Promise<WorkspaceInvitationCreated> {
    if (!canAssignWorkspaceRole(workspace.role, input.role)) {
      throw new ForbiddenException({
        code: 'INVITATION_ROLE_FORBIDDEN',
        message: 'Your workspace role cannot invite a member with that role.',
        details: {
          actorRole: workspace.role,
          requestedRole: input.role,
        },
      });
    }

    const email = normalizeEmail(input.email);
    const token = generateInvitationToken();
    const tokenHash = hashInvitationToken(token);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);
    let invitationId = '';

    try {
      await this.database.db.transaction(async (tx) => {
        const existingMember = await tx
          .select({ userId: user.id })
          .from(workspaceMembers)
          .innerJoin(user, eq(user.id, workspaceMembers.userId))
          .where(
            and(
              eq(workspaceMembers.workspaceId, workspace.workspaceId),
              sql`lower(${user.email}) = ${email}`,
            ),
          )
          .limit(1);

        if (existingMember[0]) {
          throw new ConflictException({
            code: 'WORKSPACE_MEMBER_EXISTS',
            message: 'That email already belongs to a workspace member.',
          });
        }

        await tx
          .update(workspaceInvitations)
          .set({ revokedAt: now })
          .where(
            and(
              eq(workspaceInvitations.workspaceId, workspace.workspaceId),
              sql`lower(${workspaceInvitations.email}) = ${email}`,
              isNull(workspaceInvitations.acceptedAt),
              isNull(workspaceInvitations.revokedAt),
              lte(workspaceInvitations.expiresAt, now),
            ),
          );

        const inserted = await tx
          .insert(workspaceInvitations)
          .values({
            workspaceId: workspace.workspaceId,
            email,
            role: input.role,
            invitedByUserId: actor.id,
            tokenHash,
            expiresAt,
          })
          .returning({ id: workspaceInvitations.id });

        const created = inserted[0];

        if (!created) {
          throw new Error('Workspace invitation insert returned no record');
        }

        invitationId = created.id;
      });
    } catch (error) {
      if (hasPostgresErrorCode(error, '23505')) {
        throw new ConflictException({
          code: 'INVITATION_ALREADY_PENDING',
          message: 'An invitation is already pending for that email address.',
        });
      }

      throw error;
    }

    const invitation = await this.loadInvitation(invitationId);
    const workspaceName = await this.getWorkspaceName(workspace.workspaceId);
    const acceptUrl = `${this.webOrigin}/invitations/${token}`;

    try {
      await this.email.sendWorkspaceInvitationEmail({
        to: invitation.email,
        inviterName: actor.name,
        workspaceName,
        role: invitation.role,
        acceptUrl,
        expiresAt: invitation.expiresAt,
      });
    } catch (error) {
      this.logger.error(
        JSON.stringify({
          event: 'workspace.invitation.email_failed',
          invitationId: invitation.id,
          error: error instanceof Error ? error.message : 'unknown error',
        }),
      );
    }

    return { invitation, acceptUrl };
  }

  async revokeInvitation(
    workspaceId: string,
    invitationId: string,
  ): Promise<WorkspaceInvitationRevocationResult> {
    const existing = await this.database.db
      .select({
        id: workspaceInvitations.id,
        acceptedAt: workspaceInvitations.acceptedAt,
        revokedAt: workspaceInvitations.revokedAt,
      })
      .from(workspaceInvitations)
      .where(
        and(
          eq(workspaceInvitations.workspaceId, workspaceId),
          eq(workspaceInvitations.id, invitationId),
        ),
      )
      .limit(1);

    const invitation = existing[0];

    if (!invitation) {
      throw new NotFoundException({
        code: 'INVITATION_NOT_FOUND',
        message: 'Invitation not found',
      });
    }

    if (invitation.acceptedAt) {
      throw new ConflictException({
        code: 'INVITATION_ALREADY_ACCEPTED',
        message: 'An accepted invitation cannot be revoked.',
      });
    }

    if (!invitation.revokedAt) {
      const revoked = await this.database.db
        .update(workspaceInvitations)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(workspaceInvitations.workspaceId, workspaceId),
            eq(workspaceInvitations.id, invitationId),
            isNull(workspaceInvitations.acceptedAt),
            isNull(workspaceInvitations.revokedAt),
          ),
        )
        .returning({ id: workspaceInvitations.id });

      if (!revoked[0]) {
        const current = await this.database.db
          .select({
            id: workspaceInvitations.id,
            acceptedAt: workspaceInvitations.acceptedAt,
            revokedAt: workspaceInvitations.revokedAt,
          })
          .from(workspaceInvitations)
          .where(
            and(
              eq(workspaceInvitations.workspaceId, workspaceId),
              eq(workspaceInvitations.id, invitationId),
            ),
          )
          .limit(1);

        if (!current[0]) {
          throw new NotFoundException({
            code: 'INVITATION_NOT_FOUND',
            message: 'Invitation not found',
          });
        }

        if (current[0].acceptedAt) {
          throw new ConflictException({
            code: 'INVITATION_ALREADY_ACCEPTED',
            message: 'An accepted invitation cannot be revoked.',
          });
        }
      }
    }

    return { id: invitationId };
  }

  async previewInvitation(token: string): Promise<WorkspaceInvitationPreview> {
    const rows = await this.database.db
      .select({
        workspaceName: workspaces.name,
        workspaceSlug: workspaces.slug,
        inviterName: user.name,
        email: workspaceInvitations.email,
        role: workspaceInvitations.role,
        expiresAt: workspaceInvitations.expiresAt,
        acceptedAt: workspaceInvitations.acceptedAt,
        revokedAt: workspaceInvitations.revokedAt,
      })
      .from(workspaceInvitations)
      .innerJoin(workspaces, eq(workspaces.id, workspaceInvitations.workspaceId))
      .leftJoin(user, eq(user.id, workspaceInvitations.invitedByUserId))
      .where(eq(workspaceInvitations.tokenHash, hashInvitationToken(token)))
      .limit(1);

    const invitation = rows[0];

    if (!invitation) {
      throw new NotFoundException({
        code: 'INVITATION_NOT_FOUND',
        message: 'Invitation not found',
      });
    }

    return {
      workspaceName: invitation.workspaceName,
      workspaceSlug: invitation.workspaceSlug,
      inviterName: invitation.inviterName,
      email: invitation.email,
      role: invitation.role as WorkspaceInvitation['role'],
      status: workspaceInvitationStatus(invitation),
      expiresAt: invitation.expiresAt.toISOString(),
    };
  }

  async acceptInvitation(
    actor: AuthenticatedUser,
    token: string,
  ): Promise<InvitationAcceptanceOutcome> {
    if (!actor.emailVerified) {
      throw new ForbiddenException({
        code: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verify your email address before accepting this invitation.',
      });
    }

    const tokenHash = hashInvitationToken(token);
    const now = new Date();
    let outcome: InvitationAcceptanceOutcome | null = null;

    await this.database.db.transaction(async (tx) => {
      const invitationRows = await tx
        .select({
          id: workspaceInvitations.id,
          workspaceId: workspaceInvitations.workspaceId,
          email: workspaceInvitations.email,
          role: workspaceInvitations.role,
          expiresAt: workspaceInvitations.expiresAt,
          acceptedAt: workspaceInvitations.acceptedAt,
          acceptedByUserId: workspaceInvitations.acceptedByUserId,
          revokedAt: workspaceInvitations.revokedAt,
        })
        .from(workspaceInvitations)
        .where(eq(workspaceInvitations.tokenHash, tokenHash))
        .limit(1);

      const invitation = invitationRows[0];

      if (!invitation) {
        throw new NotFoundException({
          code: 'INVITATION_NOT_FOUND',
          message: 'Invitation not found',
        });
      }

      if (invitation.acceptedAt) {
        if (invitation.acceptedByUserId !== actor.id) {
          throw new ConflictException({
            code: 'INVITATION_ALREADY_ACCEPTED',
            message: 'This invitation has already been accepted.',
          });
        }

        const membership = await tx
          .select({ role: workspaceMembers.role })
          .from(workspaceMembers)
          .where(
            and(
              eq(workspaceMembers.workspaceId, invitation.workspaceId),
              eq(workspaceMembers.userId, actor.id),
            ),
          )
          .limit(1);

        if (!membership[0]) {
          throw new ConflictException({
            code: 'INVITATION_ALREADY_ACCEPTED',
            message: 'This invitation has already been accepted.',
          });
        }

        outcome = {
          workspaceId: invitation.workspaceId,
          role: membership[0].role,
          alreadyMember: true,
          invitationId: invitation.id,
          newlyAccepted: false,
        };
        return;
      }

      if (invitation.revokedAt) {
        throw new GoneException({
          code: 'INVITATION_REVOKED',
          message: 'This invitation has been revoked.',
        });
      }

      if (invitation.expiresAt.getTime() <= now.getTime()) {
        throw new GoneException({
          code: 'INVITATION_EXPIRED',
          message: 'This invitation has expired. Ask for a new one.',
        });
      }

      if (normalizeEmail(invitation.email) !== normalizeEmail(actor.email)) {
        throw new ForbiddenException({
          code: 'INVITATION_EMAIL_MISMATCH',
          message: 'Sign in with the email address this invitation was sent to.',
        });
      }

      const existingMembership = await tx
        .select({ role: workspaceMembers.role })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, invitation.workspaceId),
            eq(workspaceMembers.userId, actor.id),
          ),
        )
        .limit(1);

      if (!existingMembership[0]) {
        await tx
          .insert(workspaceMembers)
          .values({
            workspaceId: invitation.workspaceId,
            userId: actor.id,
            role: invitation.role,
          })
          .onConflictDoNothing({
            target: [workspaceMembers.workspaceId, workspaceMembers.userId],
          });
      }

      const membership = await tx
        .select({ role: workspaceMembers.role })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, invitation.workspaceId),
            eq(workspaceMembers.userId, actor.id),
          ),
        )
        .limit(1);

      const currentMembership = membership[0];

      if (!currentMembership) {
        throw new ConflictException({
          code: 'WORKSPACE_MEMBERSHIP_FAILED',
          message: 'Could not add you to the workspace. Try again.',
        });
      }

      const accepted = await tx
        .update(workspaceInvitations)
        .set({ acceptedAt: now, acceptedByUserId: actor.id })
        .where(
          and(
            eq(workspaceInvitations.id, invitation.id),
            isNull(workspaceInvitations.acceptedAt),
            isNull(workspaceInvitations.revokedAt),
            gt(workspaceInvitations.expiresAt, now),
          ),
        )
        .returning({ id: workspaceInvitations.id });

      if (!accepted[0]) {
        throw new ConflictException({
          code: 'INVITATION_ALREADY_CLOSED',
          message: 'This invitation is no longer available.',
        });
      }

      outcome = {
        workspaceId: invitation.workspaceId,
        role: currentMembership.role,
        alreadyMember: Boolean(existingMembership[0]),
        invitationId: invitation.id,
        newlyAccepted: true,
      };
    });

    if (!outcome) {
      throw new ConflictException({
        code: 'INVITATION_ACCEPTANCE_FAILED',
        message: 'Could not accept this invitation. Try again.',
      });
    }

    return outcome;
  }

  async updateMemberRole(
    actor: AuthenticatedUser,
    workspace: WorkspaceContext,
    targetUserId: string,
    input: UpdateWorkspaceMemberInput,
  ): Promise<WorkspaceMember> {
    if (actor.id === targetUserId) {
      throw new ForbiddenException({
        code: 'SELF_ROLE_CHANGE_FORBIDDEN',
        message: 'You cannot change your own workspace role.',
      });
    }

    const target = await this.requireMember(workspace.workspaceId, targetUserId);

    if (!canManageWorkspaceMember(workspace.role, target.role)) {
      throw new ForbiddenException({
        code: 'MEMBER_ROLE_FORBIDDEN',
        message: 'Your workspace role cannot manage that member.',
        details: {
          actorRole: workspace.role,
          targetRole: target.role,
        },
      });
    }

    if (!canAssignWorkspaceRole(workspace.role, input.role)) {
      throw new ForbiddenException({
        code: 'MEMBER_ROLE_FORBIDDEN',
        message: 'Your workspace role cannot assign that role.',
        details: {
          actorRole: workspace.role,
          requestedRole: input.role,
        },
      });
    }

    const updated = await this.database.db
      .update(workspaceMembers)
      .set({ role: input.role })
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.workspaceId),
          eq(workspaceMembers.userId, targetUserId),
          eq(workspaceMembers.role, target.role),
        ),
      )
      .returning({ userId: workspaceMembers.userId });

    if (!updated[0]) {
      const current = await this.database.db
        .select({ role: workspaceMembers.role })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspace.workspaceId),
            eq(workspaceMembers.userId, targetUserId),
          ),
        )
        .limit(1);

      if (!current[0]) {
        throw new NotFoundException({
          code: 'WORKSPACE_MEMBER_NOT_FOUND',
          message: 'Workspace member not found',
        });
      }

      if (!canManageWorkspaceMember(workspace.role, current[0].role)) {
        throw new ForbiddenException({
          code: 'MEMBER_ROLE_FORBIDDEN',
          message: 'Your workspace role cannot manage that member.',
          details: {
            actorRole: workspace.role,
            targetRole: current[0].role,
          },
        });
      }

      throw new ConflictException({
        code: 'MEMBER_CHANGED',
        message: 'The workspace member changed while updating. Refresh and try again.',
      });
    }

    return this.requireMember(workspace.workspaceId, targetUserId);
  }

  async removeMember(
    actor: AuthenticatedUser,
    workspace: WorkspaceContext,
    targetUserId: string,
  ): Promise<WorkspaceMemberRemovalResult> {
    if (actor.id === targetUserId) {
      throw new ForbiddenException({
        code: 'SELF_REMOVAL_FORBIDDEN',
        message: 'You cannot remove yourself from the workspace.',
      });
    }

    const target = await this.requireMember(workspace.workspaceId, targetUserId);

    if (!canManageWorkspaceMember(workspace.role, target.role)) {
      throw new ForbiddenException({
        code: 'MEMBER_REMOVAL_FORBIDDEN',
        message: 'Your workspace role cannot remove that member.',
        details: {
          actorRole: workspace.role,
          targetRole: target.role,
        },
      });
    }

    const removed = await this.database.db
      .delete(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.workspaceId),
          eq(workspaceMembers.userId, targetUserId),
          eq(workspaceMembers.role, target.role),
        ),
      )
      .returning({ userId: workspaceMembers.userId });

    if (!removed[0]) {
      const current = await this.database.db
        .select({ role: workspaceMembers.role })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspace.workspaceId),
            eq(workspaceMembers.userId, targetUserId),
          ),
        )
        .limit(1);

      if (!current[0]) {
        throw new NotFoundException({
          code: 'WORKSPACE_MEMBER_NOT_FOUND',
          message: 'Workspace member not found',
        });
      }

      if (!canManageWorkspaceMember(workspace.role, current[0].role)) {
        throw new ForbiddenException({
          code: 'MEMBER_REMOVAL_FORBIDDEN',
          message: 'Your workspace role cannot remove that member.',
          details: {
            actorRole: workspace.role,
            targetRole: current[0].role,
          },
        });
      }

      throw new ConflictException({
        code: 'MEMBER_CHANGED',
        message: 'The workspace member changed while updating. Refresh and try again.',
      });
    }

    return { userId: targetUserId };
  }

  private async loadInvitation(invitationId: string): Promise<WorkspaceInvitation> {
    const rows = await this.database.db
      .select(invitationSelection)
      .from(workspaceInvitations)
      .leftJoin(user, eq(user.id, workspaceInvitations.invitedByUserId))
      .where(eq(workspaceInvitations.id, invitationId))
      .limit(1);

    const invitation = rows[0];

    if (!invitation) {
      throw new NotFoundException({
        code: 'INVITATION_NOT_FOUND',
        message: 'Invitation not found',
      });
    }

    return this.toInvitation(invitation);
  }

  private async getWorkspaceName(workspaceId: string): Promise<string> {
    const rows = await this.database.db
      .select({ name: workspaces.name })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .limit(1);

    return rows[0]?.name ?? 'a workspace';
  }

  private async requireMember(workspaceId: string, userId: string): Promise<WorkspaceMember> {
    const rows = await this.database.db
      .select(memberSelection)
      .from(workspaceMembers)
      .innerJoin(user, eq(user.id, workspaceMembers.userId))
      .where(
        and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)),
      )
      .limit(1);

    const member = rows[0];

    if (!member) {
      throw new NotFoundException({
        code: 'WORKSPACE_MEMBER_NOT_FOUND',
        message: 'Workspace member not found',
      });
    }

    return this.toMember(member);
  }

  private toInvitation(row: InvitationRow): WorkspaceInvitation {
    return {
      id: row.id,
      workspaceId: row.workspaceId,
      email: row.email,
      role: row.role as WorkspaceInvitation['role'],
      status: workspaceInvitationStatus(row),
      invitedBy: row.invitedByUserId
        ? {
            userId: row.invitedByUserId,
            name: row.invitedByName ?? 'Workspace member',
          }
        : null,
      expiresAt: row.expiresAt.toISOString(),
      acceptedAt: row.acceptedAt?.toISOString() ?? null,
      revokedAt: row.revokedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private toMember(row: MemberRow): WorkspaceMember {
    return {
      userId: row.userId,
      name: row.name,
      email: row.email,
      role: row.role,
      joinedAt: row.joinedAt.toISOString(),
    };
  }
}
