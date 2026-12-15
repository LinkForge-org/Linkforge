import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, desc, eq, gt, ilike, isNull, lt, lte, or, sql, type SQL } from 'drizzle-orm';
import { domains, links } from '@linkforge/database';
import type {
  CreateLinkInput,
  DeleteLinkResult,
  LinkListPage,
  LinkListQuery,
  LinkSummary,
  UpdateLinkInput,
} from '@linkforge/contracts';
import { isReservedShortCode } from '@linkforge/shared';
import { hasPostgresErrorCode } from '../common/postgres-errors';
import { DatabaseService } from '../database/database.service';
import { RedirectCacheService } from '../redirects/redirect-cache.service';
import { decodeLinkCursor, encodeLinkCursor } from './link-cursor';
import { generateShortCode } from './short-code';

const MAX_GENERATION_ATTEMPTS = 5;

const linkSelection = {
  id: links.id,
  workspaceId: links.workspaceId,
  shortCode: links.shortCode,
  destinationUrl: links.destinationUrl,
  title: links.title,
  status: links.status,
  expiresAt: links.expiresAt,
  maxClicks: links.maxClicks,
  clickCount: links.clickCount,
  createdByUserId: links.createdByUserId,
  createdAt: links.createdAt,
  updatedAt: links.updatedAt,
  domainId: domains.id,
  domainHostname: domains.hostname,
  domainIsPlatform: domains.isPlatform,
};

type LinkRow = {
  id: string;
  workspaceId: string;
  shortCode: string;
  destinationUrl: string;
  title: string | null;
  status: LinkSummary['status'];
  expiresAt: Date | null;
  maxClicks: number | null;
  clickCount: number;
  createdByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
  domainId: string;
  domainHostname: string;
  domainIsPlatform: boolean;
};

function appendCondition(conditions: SQL[], condition: SQL | undefined): void {
  if (condition) {
    conditions.push(condition);
  }
}

function searchPattern(value: string): string {
  return `%${value.replace(/[\\%_]/g, '\\$&')}%`;
}

@Injectable()
export class LinksService {
  private readonly platformUrl: string;

  constructor(
    private readonly database: DatabaseService,
    private readonly redirectCache: RedirectCacheService,
    config: ConfigService,
  ) {
    const configuredUrl = config.get<string>('PLATFORM_URL');
    const fallbackUrl = new URL(config.getOrThrow<string>('BETTER_AUTH_URL')).origin;

    this.platformUrl = (configuredUrl ?? fallbackUrl).replace(/\/+$/, '');
  }

  async list(workspaceId: string, query: LinkListQuery): Promise<LinkListPage> {
    const now = new Date();
    const baseConditions: SQL[] = [eq(links.workspaceId, workspaceId), isNull(links.deletedAt)];

    if (query.state === 'active') {
      appendCondition(
        baseConditions,
        and(eq(links.status, 'active'), or(isNull(links.expiresAt), gt(links.expiresAt, now))),
      );
    } else if (query.state === 'expired') {
      appendCondition(baseConditions, lte(links.expiresAt, now));
    } else if (query.state !== 'all') {
      baseConditions.push(eq(links.status, query.state));
    }

    if (query.search) {
      const pattern = searchPattern(query.search);

      appendCondition(
        baseConditions,
        or(
          ilike(links.shortCode, pattern),
          ilike(links.destinationUrl, pattern),
          ilike(links.title, pattern),
        ),
      );
    }

    const pageConditions = [...baseConditions];

    if (query.cursor) {
      const cursor = decodeLinkCursor(query.cursor);

      appendCondition(
        pageConditions,
        or(
          lt(links.createdAt, cursor.createdAt),
          and(eq(links.createdAt, cursor.createdAt), lt(links.id, cursor.id)),
        ),
      );
    }

    const [rows, totalRows] = await Promise.all([
      this.database.db
        .select(linkSelection)
        .from(links)
        .innerJoin(domains, eq(domains.id, links.domainId))
        .where(and(...pageConditions))
        .orderBy(desc(links.createdAt), desc(links.id))
        .limit(query.limit + 1),
      this.database.db
        .select({ total: sql<number>`count(*)::int` })
        .from(links)
        .where(and(...baseConditions)),
    ]);

    const pageRows = rows.slice(0, query.limit);
    const lastRow = pageRows[pageRows.length - 1];

    return {
      data: pageRows.map((row) => this.toSummary(row, now)),
      meta: {
        nextCursor:
          rows.length > query.limit && lastRow
            ? encodeLinkCursor({ createdAt: lastRow.createdAt, id: lastRow.id })
            : null,
        total: totalRows[0]?.total ?? 0,
      },
    };
  }

  async get(workspaceId: string, linkId: string): Promise<LinkSummary> {
    const row = await this.requireRow(workspaceId, linkId);

    return this.toSummary(row, new Date());
  }

  async create(workspaceId: string, userId: string, input: CreateLinkInput): Promise<LinkSummary> {
    const domain = await this.getPlatformDomain();
    const expiresAt = this.parseExpiry(input.expiresAt);

    if (input.shortCode && isReservedShortCode(input.shortCode)) {
      throw new ConflictException({
        code: 'SHORT_CODE_RESERVED',
        message: 'That alias is reserved. Choose another one.',
      });
    }

    for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt += 1) {
      const shortCode = input.shortCode ?? generateShortCode();

      if (!input.shortCode && isReservedShortCode(shortCode)) {
        continue;
      }

      try {
        const inserted = await this.database.db
          .insert(links)
          .values({
            workspaceId,
            domainId: domain.id,
            shortCode,
            destinationUrl: input.destinationUrl,
            title: input.title ?? null,
            expiresAt,
            maxClicks: input.maxClicks ?? null,
            createdByUserId: userId,
          })
          .returning({ id: links.id });

        const created = inserted[0];

        if (!created) {
          throw new Error('Link insert returned no record');
        }

        return await this.get(workspaceId, created.id);
      } catch (error) {
        if (hasPostgresErrorCode(error, '23505')) {
          if (input.shortCode) {
            throw new ConflictException({
              code: 'SHORT_CODE_TAKEN',
              message: 'That alias is already in use on this domain.',
            });
          }

          continue;
        }

        throw error;
      }
    }

    throw new ServiceUnavailableException({
      code: 'SHORT_CODE_GENERATION_FAILED',
      message: 'Could not allocate a unique short code. Try again.',
    });
  }

  async update(workspaceId: string, linkId: string, input: UpdateLinkInput): Promise<LinkSummary> {
    const existing = await this.requireRow(workspaceId, linkId);
    const values: Partial<typeof links.$inferInsert> = {};

    if (input.destinationUrl !== undefined) {
      values.destinationUrl = input.destinationUrl;
    }

    if (input.title !== undefined) {
      values.title = input.title;
    }

    if (input.status !== undefined) {
      values.status = input.status;
    }

    if (input.expiresAt !== undefined) {
      values.expiresAt = this.parseExpiry(input.expiresAt);
    }

    if (input.maxClicks !== undefined) {
      if (input.maxClicks !== null && input.maxClicks < existing.clickCount) {
        throw new BadRequestException({
          code: 'MAX_CLICKS_BELOW_CLICK_COUNT',
          message: 'The click limit cannot be lower than the current click count.',
        });
      }

      values.maxClicks = input.maxClicks;
    }

    if (Object.keys(values).length === 0) {
      return this.toSummary(existing, new Date());
    }

    const updated = await this.database.db
      .update(links)
      .set(values)
      .where(and(eq(links.workspaceId, workspaceId), eq(links.id, linkId), isNull(links.deletedAt)))
      .returning({ id: links.id });

    if (!updated[0]) {
      throw this.notFound();
    }

    await this.redirectCache.invalidate(existing.domainHostname, existing.shortCode);

    return this.get(workspaceId, linkId);
  }

  async remove(workspaceId: string, linkId: string): Promise<DeleteLinkResult> {
    const existing = await this.requireRow(workspaceId, linkId);
    const deleted = await this.database.db
      .update(links)
      .set({ deletedAt: new Date() })
      .where(and(eq(links.workspaceId, workspaceId), eq(links.id, linkId), isNull(links.deletedAt)))
      .returning({ id: links.id });

    if (!deleted[0]) {
      throw this.notFound();
    }

    await this.redirectCache.invalidate(existing.domainHostname, existing.shortCode);

    return { id: deleted[0].id };
  }

  private parseExpiry(value: string | null | undefined): Date | null {
    if (value === undefined || value === null) {
      return null;
    }

    const expiresAt = new Date(value);

    if (expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException({
        code: 'EXPIRY_IN_PAST',
        message: 'The expiry time must be in the future.',
      });
    }

    return expiresAt;
  }

  private async getPlatformDomain(): Promise<{
    id: string;
    hostname: string;
    isPlatform: boolean;
  }> {
    const rows = await this.database.db
      .select({
        id: domains.id,
        hostname: domains.hostname,
        isPlatform: domains.isPlatform,
      })
      .from(domains)
      .where(
        and(eq(domains.isPlatform, true), eq(domains.isDefault, true), eq(domains.isActive, true)),
      )
      .limit(1);

    const domain = rows[0];

    if (!domain) {
      throw new ServiceUnavailableException({
        code: 'PLATFORM_DOMAIN_UNAVAILABLE',
        message: 'The platform short domain is not configured.',
      });
    }

    return domain;
  }

  private async requireRow(workspaceId: string, linkId: string): Promise<LinkRow> {
    const rows = await this.database.db
      .select(linkSelection)
      .from(links)
      .innerJoin(domains, eq(domains.id, links.domainId))
      .where(and(eq(links.workspaceId, workspaceId), eq(links.id, linkId), isNull(links.deletedAt)))
      .limit(1);

    const row = rows[0];

    if (!row) {
      throw this.notFound();
    }

    return row;
  }

  private notFound(): NotFoundException {
    return new NotFoundException({
      code: 'LINK_NOT_FOUND',
      message: 'Link not found',
    });
  }

  private toSummary(row: LinkRow, now: Date): LinkSummary {
    const baseUrl = row.domainIsPlatform ? this.platformUrl : `https://${row.domainHostname}`;

    return {
      id: row.id,
      workspaceId: row.workspaceId,
      shortCode: row.shortCode,
      shortUrl: `${baseUrl}/r/${row.shortCode}`,
      destinationUrl: row.destinationUrl,
      title: row.title,
      status: row.status,
      isExpired: row.expiresAt !== null && row.expiresAt.getTime() <= now.getTime(),
      expiresAt: row.expiresAt?.toISOString() ?? null,
      maxClicks: row.maxClicks,
      clickCount: row.clickCount,
      domain: {
        id: row.domainId,
        hostname: row.domainHostname,
        isPlatform: row.domainIsPlatform,
      },
      createdByUserId: row.createdByUserId,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
