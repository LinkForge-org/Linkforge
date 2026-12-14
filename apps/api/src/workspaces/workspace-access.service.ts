import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { workspaceMembers, workspaces } from '@linkforge/database';
import { hasWorkspacePermission, type WorkspacePermission } from '@linkforge/shared';
import type { WorkspaceContext } from '../auth/auth.types';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class WorkspaceAccessService {
  constructor(private readonly database: DatabaseService) {}

  async getWorkspaceContext(userId: string, workspaceId: string): Promise<WorkspaceContext> {
    const rows = await this.database.db
      .select({
        workspaceId: workspaces.id,
        role: workspaceMembers.role,
      })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(
        and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)),
      )
      .limit(1);

    const membership = rows[0];

    if (!membership) {
      throw new NotFoundException({
        code: 'WORKSPACE_NOT_FOUND',
        message: 'Workspace not found',
      });
    }

    return {
      workspaceId: membership.workspaceId,
      role: membership.role,
    };
  }

  assertPermission(context: WorkspaceContext, permission: WorkspacePermission): void {
    if (!hasWorkspacePermission(context.role, permission)) {
      throw new ForbiddenException({
        code: 'WORKSPACE_FORBIDDEN',
        message: 'Your workspace role does not allow this action',
        details: {
          requiredPermission: permission,
          role: context.role,
        },
      });
    }
  }
}
