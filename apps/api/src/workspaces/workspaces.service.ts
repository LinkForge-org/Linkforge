import { Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq } from 'drizzle-orm';
import { subscriptions, user, workspaceMembers, workspaces } from '@linkforge/database';
import type { WorkspaceDetail, WorkspaceMember, WorkspaceSummary } from '@linkforge/contracts';
import type { AuthenticatedUser } from '../auth/auth.types';
import { DatabaseService } from '../database/database.service';
import { WorkspaceAccessService } from './workspace-access.service';
import { WorkspaceProvisioningService } from './workspace-provisioning.service';

const summarySelection = {
  id: workspaces.id,
  name: workspaces.name,
  slug: workspaces.slug,
  isPersonal: workspaces.isPersonal,
  timezone: workspaces.timezone,
  role: workspaceMembers.role,
  plan: subscriptions.plan,
  planStatus: subscriptions.status,
  createdAt: workspaces.createdAt,
};

type SummaryRow = {
  id: string;
  name: string;
  slug: string;
  isPersonal: boolean;
  timezone: string;
  role: WorkspaceSummary['role'];
  plan: string | null;
  planStatus: string | null;
  createdAt: Date;
};

function toSummary(row: SummaryRow): WorkspaceSummary {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    isPersonal: row.isPersonal,
    timezone: row.timezone,
    role: row.role,
    plan: row.plan,
    planStatus: row.planStatus,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class WorkspacesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: WorkspaceAccessService,
    private readonly provisioning: WorkspaceProvisioningService,
  ) {}

  async listForUser(authenticatedUser: AuthenticatedUser): Promise<WorkspaceSummary[]> {
    await this.provisioning.ensurePersonalWorkspace(authenticatedUser);

    const rows = await this.database.db
      .select(summarySelection)
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .leftJoin(subscriptions, eq(subscriptions.workspaceId, workspaces.id))
      .where(eq(workspaceMembers.userId, authenticatedUser.id))
      .orderBy(desc(workspaces.isPersonal), asc(workspaces.createdAt));

    return rows.map(toSummary);
  }

  async getWorkspace(
    authenticatedUser: AuthenticatedUser,
    workspaceId: string,
  ): Promise<WorkspaceDetail> {
    const summary = await this.findSummary(authenticatedUser.id, workspaceId);
    const members = await this.listMembers(authenticatedUser, workspaceId);

    return {
      ...summary,
      memberCount: members.length,
      members,
    };
  }

  async updateWorkspaceName(
    authenticatedUser: AuthenticatedUser,
    workspaceId: string,
    name: string,
  ): Promise<WorkspaceSummary> {
    await this.access.assertPermission(
      await this.access.getWorkspaceContext(authenticatedUser.id, workspaceId),
      'workspace:update',
    );

    await this.database.db.update(workspaces).set({ name }).where(eq(workspaces.id, workspaceId));

    return this.findSummary(authenticatedUser.id, workspaceId);
  }

  async listMembers(
    authenticatedUser: AuthenticatedUser,
    workspaceId: string,
  ): Promise<WorkspaceMember[]> {
    await this.access.getWorkspaceContext(authenticatedUser.id, workspaceId);

    const rows = await this.database.db
      .select({
        userId: user.id,
        name: user.name,
        email: user.email,
        role: workspaceMembers.role,
        joinedAt: workspaceMembers.createdAt,
      })
      .from(workspaceMembers)
      .innerJoin(user, eq(user.id, workspaceMembers.userId))
      .where(eq(workspaceMembers.workspaceId, workspaceId))
      .orderBy(asc(workspaceMembers.createdAt));

    return rows.map((row) => ({
      userId: row.userId,
      name: row.name,
      email: row.email,
      role: row.role,
      joinedAt: row.joinedAt.toISOString(),
    }));
  }

  private async findSummary(userId: string, workspaceId: string): Promise<WorkspaceSummary> {
    const rows = await this.database.db
      .select(summarySelection)
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .leftJoin(subscriptions, eq(subscriptions.workspaceId, workspaces.id))
      .where(
        and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)),
      )
      .limit(1);

    const summary = rows[0];

    if (!summary) {
      throw new NotFoundException({
        code: 'WORKSPACE_NOT_FOUND',
        message: 'Workspace not found',
      });
    }

    return toSummary(summary);
  }
}
