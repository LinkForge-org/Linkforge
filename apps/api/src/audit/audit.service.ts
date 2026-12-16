import { createHmac } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, desc, eq, lt, or, sql, type SQL } from 'drizzle-orm';
import { auditLogs } from '@linkforge/database';
import type { AuditLog, AuditLogListPage, AuditLogListQuery } from '@linkforge/contracts';
import { DatabaseService } from '../database/database.service';
import { decodeAuditCursor, encodeAuditCursor } from './audit-cursor';

export interface AuditEntry {
  workspaceId?: string | null;
  actorUserId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);
  private readonly ipHashSecret: string;

  constructor(
    private readonly database: DatabaseService,
    config: ConfigService,
  ) {
    this.ipHashSecret =
      config.get<string>('AUDIT_IP_HASH_SECRET') ?? config.getOrThrow<string>('BETTER_AUTH_SECRET');
  }

  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.database.db.insert(auditLogs).values({
        workspaceId: entry.workspaceId ?? null,
        actorUserId: entry.actorUserId ?? null,
        action: entry.action,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId ?? null,
        metadata: entry.metadata ?? {},
        ipHash: this.hashIp(entry.ipAddress),
      });
    } catch (error) {
      this.logger.error(
        JSON.stringify({
          event: 'audit.write.failed',
          action: entry.action,
          resourceType: entry.resourceType,
          error: error instanceof Error ? error.message : 'unknown error',
        }),
      );
    }
  }

  async list(workspaceId: string, query: AuditLogListQuery): Promise<AuditLogListPage> {
    const baseConditions: SQL[] = [eq(auditLogs.workspaceId, workspaceId)];

    if (query.action) {
      baseConditions.push(eq(auditLogs.action, query.action));
    }

    const pageConditions = [...baseConditions];

    if (query.cursor) {
      const cursor = decodeAuditCursor(query.cursor);

      const cursorCondition = or(
        lt(auditLogs.createdAt, cursor.createdAt),
        and(eq(auditLogs.createdAt, cursor.createdAt), lt(auditLogs.id, cursor.id)),
      );

      if (cursorCondition) {
        pageConditions.push(cursorCondition);
      }
    }

    const [rows, totalRows] = await Promise.all([
      this.database.db
        .select({
          id: auditLogs.id,
          workspaceId: auditLogs.workspaceId,
          actorUserId: auditLogs.actorUserId,
          action: auditLogs.action,
          resourceType: auditLogs.resourceType,
          resourceId: auditLogs.resourceId,
          metadata: auditLogs.metadata,
          ipHash: auditLogs.ipHash,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .where(and(...pageConditions))
        .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
        .limit(query.limit + 1),
      this.database.db
        .select({ total: sql<number>`count(*)::int` })
        .from(auditLogs)
        .where(and(...baseConditions)),
    ]);

    const pageRows = rows.slice(0, query.limit);
    const lastRow = pageRows[pageRows.length - 1];

    return {
      data: pageRows.map((row): AuditLog => ({
        id: row.id,
        workspaceId: row.workspaceId,
        actorUserId: row.actorUserId,
        action: row.action,
        resourceType: row.resourceType,
        resourceId: row.resourceId,
        metadata: row.metadata,
        ipHash: row.ipHash,
        createdAt: row.createdAt.toISOString(),
      })),
      meta: {
        nextCursor:
          rows.length > query.limit && lastRow
            ? encodeAuditCursor({ createdAt: lastRow.createdAt, id: lastRow.id })
            : null,
        total: totalRows[0]?.total ?? 0,
      },
    };
  }

  hashIp(ipAddress: string | null | undefined): string | null {
    if (!ipAddress) {
      return null;
    }

    return createHmac('sha256', this.ipHashSecret).update(ipAddress.trim()).digest('hex');
  }
}
