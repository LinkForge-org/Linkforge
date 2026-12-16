import type { WorkspaceInvitationRole, WorkspaceInvitationStatus } from '@linkforge/contracts';
import { WORKSPACE_ROLE_RANK, type WorkspaceRole } from '@linkforge/shared';

export function canAssignWorkspaceRole(
  actorRole: WorkspaceRole,
  role: WorkspaceInvitationRole,
): boolean {
  return WORKSPACE_ROLE_RANK[actorRole] > WORKSPACE_ROLE_RANK[role];
}

export function canManageWorkspaceMember(
  actorRole: WorkspaceRole,
  targetRole: WorkspaceRole,
): boolean {
  return targetRole !== 'owner' && WORKSPACE_ROLE_RANK[actorRole] > WORKSPACE_ROLE_RANK[targetRole];
}

export function workspaceInvitationStatus(
  invitation: {
    acceptedAt: Date | null;
    revokedAt: Date | null;
    expiresAt: Date;
  },
  now = new Date(),
): WorkspaceInvitationStatus {
  if (invitation.acceptedAt) {
    return 'accepted';
  }

  if (invitation.revokedAt) {
    return 'revoked';
  }

  return invitation.expiresAt.getTime() <= now.getTime() ? 'expired' : 'pending';
}
