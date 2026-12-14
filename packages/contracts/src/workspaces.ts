import { WORKSPACE_ROLES } from '@linkforge/shared';
import { z } from 'zod';

export const workspaceRoleSchema = z.enum(WORKSPACE_ROLES);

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

export type WorkspaceRoleContract = z.infer<typeof workspaceRoleSchema>;
export type WorkspaceSummary = z.infer<typeof workspaceSummarySchema>;
export type WorkspaceMember = z.infer<typeof workspaceMemberSchema>;
export type WorkspaceDetail = z.infer<typeof workspaceDetailSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
