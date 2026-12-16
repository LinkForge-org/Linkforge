import type { WorkspaceRole } from './roles';

export const WORKSPACE_PERMISSIONS = [
  'workspace:read',
  'workspace:update',
  'workspace:delete',
  'members:read',
  'members:manage',
  'links:read',
  'links:create',
  'links:update',
  'links:delete',
  'analytics:read',
  'audit:read',
  'domains:manage',
  'api-keys:manage',
  'billing:manage',
] as const;

export type WorkspacePermission = (typeof WORKSPACE_PERMISSIONS)[number];

const ROLE_PERMISSIONS: Readonly<Record<WorkspaceRole, readonly WorkspacePermission[]>> = {
  owner: WORKSPACE_PERMISSIONS,
  admin: [
    'workspace:read',
    'workspace:update',
    'members:read',
    'members:manage',
    'links:read',
    'links:create',
    'links:update',
    'links:delete',
    'analytics:read',
    'audit:read',
    'domains:manage',
    'api-keys:manage',
  ],
  editor: [
    'workspace:read',
    'links:read',
    'links:create',
    'links:update',
    'links:delete',
    'analytics:read',
  ],
  viewer: ['workspace:read', 'links:read', 'analytics:read'],
};

export function getWorkspacePermissions(role: WorkspaceRole): readonly WorkspacePermission[] {
  return ROLE_PERMISSIONS[role];
}

export function hasWorkspacePermission(
  role: WorkspaceRole,
  permission: WorkspacePermission,
): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
