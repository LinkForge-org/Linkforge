import { Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, isNull, lt, or, sql, type SQL } from 'drizzle-orm';
import { abuseReports, domains, links, workspaces } from '@linkforge/database';
import {
  type AbuseReport,
  type AbuseReportListPage,
  type AbuseReportListQuery,
  type AbuseReportReceipt,
  type CreateAbuseReportInput,
  type UpdateAbuseReportInput,
} from '@linkforge/contracts';
import { SHORT_CODE_PATTERN } from '@linkforge/shared';
import { AuditService } from '../audit/audit.service';
import { DatabaseService } from '../database/database.service';
import { decodeAbuseReportCursor, encodeAbuseReportCursor } from './abuse-cursor';

interface ReportedTarget {
  hostname: string;
  shortCode: string;
}

interface AbuseReportRow {
  id: string;
  workspaceId: string | null;
  linkId: string | null;
  reportedUrl: string;
  reporterEmail: string | null;
  reason: string;
  details: string | null;
  status: AbuseReport['status'];
  resolutionNotes: string | null;
  reviewedByUserId: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  linkedShortCode: string | null;
  linkedDestinationUrl: string | null;
  linkedStatus: string | null;
  workspaceName: string | null;
  workspaceSlug: string | null;
}

const reportSelection = {
  id: abuseReports.id,
  workspaceId: abuseReports.workspaceId,
  linkId: abuseReports.linkId,
  reportedUrl: abuseReports.reportedUrl,
  reporterEmail: abuseReports.reporterEmail,
  reason: abuseReports.reason,
  details: abuseReports.details,
  status: abuseReports.status,
  resolutionNotes: abuseReports.resolutionNotes,
  reviewedByUserId: abuseReports.reviewedByUserId,
  reviewedAt: abuseReports.reviewedAt,
  createdAt: abuseReports.createdAt,
  updatedAt: abuseReports.updatedAt,
  linkedShortCode: links.shortCode,
  linkedDestinationUrl: links.destinationUrl,
  linkedStatus: links.status,
  workspaceName: workspaces.name,
  workspaceSlug: workspaces.slug,
};

function parseReportedTarget(reportedUrl: string): ReportedTarget | null {
  try {
    const url = new URL(reportedUrl);

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }

    const segments = url.pathname
      .split('/')
      .filter((segment) => segment.length > 0)
      .map((segment) => decodeURIComponent(segment));

    if (segments.length !== 2 || segments[0] !== 'r') {
      return null;
    }

    const shortCode = segments[1];

    if (!shortCode || !SHORT_CODE_PATTERN.test(shortCode)) {
      return null;
    }

    return {
      hostname: url.hostname.toLowerCase(),
      shortCode,
    };
  } catch {
    return null;
  }
}

function toReport(row: AbuseReportRow): AbuseReport {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    linkId: row.linkId,
    reportedUrl: row.reportedUrl,
    reporterEmail: row.reporterEmail,
    reason: row.reason as AbuseReport['reason'],
    details: row.details,
    status: row.status,
    resolutionNotes: row.resolutionNotes,
    reviewedByUserId: row.reviewedByUserId,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    link:
      row.linkId && row.linkedShortCode && row.linkedDestinationUrl && row.linkedStatus
        ? {
            id: row.linkId,
            shortCode: row.linkedShortCode,
            destinationUrl: row.linkedDestinationUrl,
            status: row.linkedStatus,
          }
        : null,
    workspace:
      row.workspaceId && row.workspaceName && row.workspaceSlug
        ? {
            id: row.workspaceId,
            name: row.workspaceName,
            slug: row.workspaceSlug,
          }
        : null,
  };
}

@Injectable()
export class AbuseService {
  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async create(
    input: CreateAbuseReportInput,
    ipAddress: string | null,
  ): Promise<AbuseReportReceipt> {
    const target = parseReportedTarget(input.reportedUrl);
    let matchedLink: { id: string; workspaceId: string } | undefined;

    if (target) {
      const rows = await this.database.db
        .select({ id: links.id, workspaceId: links.workspaceId })
        .from(links)
        .innerJoin(domains, eq(domains.id, links.domainId))
        .where(
          and(
            eq(domains.hostname, target.hostname),
            eq(links.shortCode, target.shortCode),
            isNull(links.deletedAt),
          ),
        )
        .limit(1);

      matchedLink = rows[0];
    }

    const inserted = await this.database.db
      .insert(abuseReports)
      .values({
        workspaceId: matchedLink?.workspaceId ?? null,
        linkId: matchedLink?.id ?? null,
        reportedUrl: input.reportedUrl,
        reporterEmail: input.reporterEmail ?? null,
        reason: input.reason,
        details: input.details ?? null,
      })
      .returning({
        id: abuseReports.id,
        status: abuseReports.status,
        createdAt: abuseReports.createdAt,
      });

    const report = inserted[0];

    if (!report) {
      throw new Error('Abuse report insert returned no record');
    }

    await this.audit.record({
      workspaceId: matchedLink?.workspaceId ?? null,
      actorUserId: null,
      action: 'abuse_report.submitted',
      resourceType: 'abuse_report',
      resourceId: report.id,
      metadata: {
        reason: input.reason,
        matchedLink: Boolean(matchedLink),
      },
      ipAddress,
    });

    return {
      id: report.id,
      status: report.status,
      createdAt: report.createdAt.toISOString(),
    };
  }

  async list(query: AbuseReportListQuery): Promise<AbuseReportListPage> {
    const baseConditions: SQL[] = [];

    if (query.status) {
      baseConditions.push(eq(abuseReports.status, query.status));
    }

    const pageConditions = [...baseConditions];

    if (query.cursor) {
      const cursor = decodeAbuseReportCursor(query.cursor);
      const cursorCondition = or(
        lt(abuseReports.createdAt, cursor.createdAt),
        and(eq(abuseReports.createdAt, cursor.createdAt), lt(abuseReports.id, cursor.id)),
      );

      if (cursorCondition) {
        pageConditions.push(cursorCondition);
      }
    }

    const [rows, totalRows] = await Promise.all([
      this.database.db
        .select(reportSelection)
        .from(abuseReports)
        .leftJoin(links, eq(links.id, abuseReports.linkId))
        .leftJoin(workspaces, eq(workspaces.id, abuseReports.workspaceId))
        .where(pageConditions.length > 0 ? and(...pageConditions) : undefined)
        .orderBy(desc(abuseReports.createdAt), desc(abuseReports.id))
        .limit(query.limit + 1),
      this.database.db
        .select({ total: sql<number>`count(*)::int` })
        .from(abuseReports)
        .where(baseConditions.length > 0 ? and(...baseConditions) : undefined),
    ]);

    const pageRows = rows.slice(0, query.limit);
    const lastRow = pageRows[pageRows.length - 1];

    return {
      data: pageRows.map(toReport),
      meta: {
        nextCursor:
          rows.length > query.limit && lastRow
            ? encodeAbuseReportCursor({ createdAt: lastRow.createdAt, id: lastRow.id })
            : null,
        total: totalRows[0]?.total ?? 0,
      },
    };
  }

  async update(
    reportId: string,
    actorUserId: string,
    input: UpdateAbuseReportInput,
    ipAddress: string | null,
  ): Promise<AbuseReport> {
    const existingRows = await this.database.db
      .select({
        id: abuseReports.id,
        workspaceId: abuseReports.workspaceId,
        status: abuseReports.status,
        resolutionNotes: abuseReports.resolutionNotes,
      })
      .from(abuseReports)
      .where(eq(abuseReports.id, reportId))
      .limit(1);

    const existing = existingRows[0];

    if (!existing) {
      throw new NotFoundException({
        code: 'ABUSE_REPORT_NOT_FOUND',
        message: 'Abuse report not found',
      });
    }

    await this.database.db
      .update(abuseReports)
      .set({
        status: input.status,
        resolutionNotes:
          input.resolutionNotes !== undefined ? input.resolutionNotes : existing.resolutionNotes,
        reviewedByUserId: actorUserId,
        reviewedAt: new Date(),
      })
      .where(eq(abuseReports.id, reportId));

    await this.audit.record({
      workspaceId: existing.workspaceId,
      actorUserId,
      action: 'abuse_report.status_changed',
      resourceType: 'abuse_report',
      resourceId: reportId,
      metadata: {
        fromStatus: existing.status,
        toStatus: input.status,
      },
      ipAddress,
    });

    return this.requireReport(reportId);
  }

  private async requireReport(reportId: string): Promise<AbuseReport> {
    const rows = await this.database.db
      .select(reportSelection)
      .from(abuseReports)
      .leftJoin(links, eq(links.id, abuseReports.linkId))
      .leftJoin(workspaces, eq(workspaces.id, abuseReports.workspaceId))
      .where(eq(abuseReports.id, reportId))
      .limit(1);

    const row = rows[0];

    if (!row) {
      throw new NotFoundException({
        code: 'ABUSE_REPORT_NOT_FOUND',
        message: 'Abuse report not found',
      });
    }

    return toReport(row);
  }
}
