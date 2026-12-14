import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { subscriptions, workspaceMembers, workspaces } from '@linkforge/database';
import { hasPostgresErrorCode } from '../common/postgres-errors';
import { DatabaseService } from '../database/database.service';

export interface WorkspaceProvisioningUser {
  id: string;
  name: string;
  email: string;
}

function personalWorkspaceName(name: string): string {
  const trimmed = name.trim();
  const candidate = `${trimmed || 'Personal'}'s workspace`;

  return candidate.length > 120 ? candidate.slice(0, 120).trimEnd() : candidate;
}

function personalWorkspaceSlug(userId: string): string {
  const suffix = createHash('sha256').update(userId).digest('hex').slice(0, 12);

  return `personal-${suffix}`;
}

@Injectable()
export class WorkspaceProvisioningService {
  constructor(private readonly database: DatabaseService) {}

  async ensurePersonalWorkspace(user: WorkspaceProvisioningUser): Promise<void> {
    const existing = await this.findPersonalWorkspaceId(user.id);

    if (existing) {
      return;
    }

    try {
      await this.database.db.transaction(async (tx) => {
        const current = await tx
          .select({ id: workspaces.id })
          .from(workspaces)
          .where(and(eq(workspaces.createdByUserId, user.id), eq(workspaces.isPersonal, true)))
          .limit(1);

        if (current.length > 0) {
          return;
        }

        const created = await tx
          .insert(workspaces)
          .values({
            name: personalWorkspaceName(user.name),
            slug: personalWorkspaceSlug(user.id),
            isPersonal: true,
            createdByUserId: user.id,
          })
          .returning({ id: workspaces.id });

        const workspace = created[0];

        if (!workspace) {
          throw new Error('Personal workspace insert returned no record');
        }

        await tx.insert(workspaceMembers).values({
          workspaceId: workspace.id,
          userId: user.id,
          role: 'owner',
        });

        await tx.insert(subscriptions).values({
          workspaceId: workspace.id,
          plan: 'free',
          status: 'active',
        });
      });
    } catch (error) {
      if (hasPostgresErrorCode(error, '23505')) {
        const concurrentlyCreated = await this.findPersonalWorkspaceId(user.id);

        if (concurrentlyCreated) {
          return;
        }
      }

      throw error;
    }
  }

  private async findPersonalWorkspaceId(userId: string): Promise<string | null> {
    const existing = await this.database.db
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(and(eq(workspaces.createdByUserId, userId), eq(workspaces.isPersonal, true)))
      .limit(1);

    return existing[0]?.id ?? null;
  }
}
