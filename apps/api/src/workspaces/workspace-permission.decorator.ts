import { SetMetadata } from '@nestjs/common';
import type { WorkspacePermission } from '@linkforge/shared';

export const WORKSPACE_PERMISSION_KEY = 'workspace_permission';

export const RequireWorkspacePermission = (permission: WorkspacePermission) =>
  SetMetadata(WORKSPACE_PERMISSION_KEY, permission);
