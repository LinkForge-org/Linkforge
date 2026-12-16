import { WORKSPACE_ROLES } from '@linkforge/shared';
import { z } from 'zod';

export const WORKSPACE_INVITATION_ROLES = ['admin', 'editor', 'viewer'] as const;
export const WORKSPACE_INVITATION_STATUSES = ['pending', 'accepted', 'revoked', 'expired'] as const;

export const workspaceRoleSchema = z.enum(WORKSPACE_ROLES);
export const workspaceInvitationRoleSchema = z.enum(WORKSPACE_INVITATION_ROLES);
export const workspaceInvitationStatusSchema = z.enum(WORKSPACE_INVITATION_STATUSES);

export const workspaceSummarySchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  slug: z.string().min(1),
  isPersonal: z.boolean(),
  timezone: z.string().min(1),
  role: workspaceRoleSchema,
  plan: z.string().nullable(),
  planStatus: z.string().nullable(),
  createdAt: z.string().min(1),
});

export const workspaceMemberSchema = z.object({
  userId: z.string().min(1),
  name: z.string().min(1),
  email: z.email(),
  role: workspaceRoleSchema,
  joinedAt: z.string().min(1),
});

export const workspaceDetailSchema = workspaceSummarySchema.extend({
  memberCount: z.number().int().nonnegative(),
  members: z.array(workspaceMemberSchema),
});

export const updateWorkspaceSchema = z.object({
  name: z.string().trim().min(1).max(120),
});

const invitationEmailSchema = z.string().trim().toLowerCase().pipe(z.email().max(320));

export const createWorkspaceInvitationSchema = z.object({
  email: invitationEmailSchema,
  role: workspaceInvitationRoleSchema,
});

export const workspaceInvitationSchema = z.object({
  id: z.uuid(),
  workspaceId: z.uuid(),
  email: z.email(),
  role: workspaceInvitationRoleSchema,
  status: workspaceInvitationStatusSchema,
  invitedBy: z
    .object({
      userId: z.string().min(1),
      name: z.string().min(1),
    })
    .nullable(),
  expiresAt: z.string().min(1),
  acceptedAt: z.string().nullable(),
  revokedAt: z.string().nullable(),
  createdAt: z.string().min(1),
});

export const workspaceInvitationCreatedSchema = z.object({
  invitation: workspaceInvitationSchema,
  acceptUrl: z.url(),
});

export const workspaceInvitationPreviewSchema = z.object({
  workspaceName: z.string().min(1),
  workspaceSlug: z.string().min(1),
  inviterName: z.string().nullable(),
  email: z.email(),
  role: workspaceInvitationRoleSchema,
  status: workspaceInvitationStatusSchema,
  expiresAt: z.string().min(1),
});

export const acceptWorkspaceInvitationResultSchema = z.object({
  workspaceId: z.uuid(),
  role: workspaceRoleSchema,
  alreadyMember: z.boolean(),
});

export const updateWorkspaceMemberSchema = z.object({
  role: workspaceInvitationRoleSchema,
});

export const workspaceMemberRemovalResultSchema = z.object({
  userId: z.string().min(1),
});

export const workspaceInvitationRevocationResultSchema = z.object({
  id: z.uuid(),
});

export type WorkspaceRoleContract = z.infer<typeof workspaceRoleSchema>;
export type WorkspaceInvitationRole = z.infer<typeof workspaceInvitationRoleSchema>;
export type WorkspaceInvitationStatus = z.infer<typeof workspaceInvitationStatusSchema>;
export type WorkspaceSummary = z.infer<typeof workspaceSummarySchema>;
export type WorkspaceMember = z.infer<typeof workspaceMemberSchema>;
export type WorkspaceDetail = z.infer<typeof workspaceDetailSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
export type CreateWorkspaceInvitationInput = z.infer<typeof createWorkspaceInvitationSchema>;
export type WorkspaceInvitation = z.infer<typeof workspaceInvitationSchema>;
export type WorkspaceInvitationCreated = z.infer<typeof workspaceInvitationCreatedSchema>;
export type WorkspaceInvitationPreview = z.infer<typeof workspaceInvitationPreviewSchema>;
export type AcceptWorkspaceInvitationResult = z.infer<typeof acceptWorkspaceInvitationResultSchema>;
export type UpdateWorkspaceMemberInput = z.infer<typeof updateWorkspaceMemberSchema>;
export type WorkspaceMemberRemovalResult = z.infer<typeof workspaceMemberRemovalResultSchema>;
export type WorkspaceInvitationRevocationResult = z.infer<
  typeof workspaceInvitationRevocationResultSchema
>;
