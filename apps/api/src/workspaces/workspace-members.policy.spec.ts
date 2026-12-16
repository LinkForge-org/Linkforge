import { describe, expect, it } from '@jest/globals';
import {
  canAssignWorkspaceRole,
  canManageWorkspaceMember,
  workspaceInvitationStatus,
} from './workspace-members.policy';

describe('workspace member policy', () => {
  it('allows owners and admins to assign roles below their rank', () => {
    expect(canAssignWorkspaceRole('owner', 'admin')).toBe(true);
    expect(canAssignWorkspaceRole('owner', 'editor')).toBe(true);
    expect(canAssignWorkspaceRole('owner', 'viewer')).toBe(true);
    expect(canAssignWorkspaceRole('admin', 'editor')).toBe(true);
    expect(canAssignWorkspaceRole('admin', 'viewer')).toBe(true);
  });

  it('blocks assigning a role at or above the actor rank', () => {
    expect(canAssignWorkspaceRole('admin', 'admin')).toBe(false);
    expect(canAssignWorkspaceRole('editor', 'viewer')).toBe(true);
    expect(canAssignWorkspaceRole('editor', 'editor')).toBe(false);
    expect(canAssignWorkspaceRole('viewer', 'viewer')).toBe(false);
  });

  it('protects owners and requires a higher rank to manage members', () => {
    expect(canManageWorkspaceMember('owner', 'admin')).toBe(true);
    expect(canManageWorkspaceMember('owner', 'owner')).toBe(false);
    expect(canManageWorkspaceMember('admin', 'editor')).toBe(true);
    expect(canManageWorkspaceMember('admin', 'admin')).toBe(false);
    expect(canManageWorkspaceMember('editor', 'viewer')).toBe(true);
  });

  it('derives invitation status from terminal state and expiry', () => {
    const now = new Date('2026-12-16T12:00:00.000Z');

    expect(
      workspaceInvitationStatus(
        {
          acceptedAt: null,
          revokedAt: null,
          expiresAt: new Date('2026-12-16T12:00:01.000Z'),
        },
        now,
      ),
    ).toBe('pending');
    expect(
      workspaceInvitationStatus(
        {
          acceptedAt: null,
          revokedAt: null,
          expiresAt: new Date('2026-12-16T11:59:59.000Z'),
        },
        now,
      ),
    ).toBe('expired');
    expect(
      workspaceInvitationStatus(
        {
          acceptedAt: now,
          revokedAt: null,
          expiresAt: new Date('2026-12-20T12:00:00.000Z'),
        },
        now,
      ),
    ).toBe('accepted');
    expect(
      workspaceInvitationStatus(
        {
          acceptedAt: null,
          revokedAt: now,
          expiresAt: new Date('2026-12-20T12:00:00.000Z'),
        },
        now,
      ),
    ).toBe('revoked');
  });
});
