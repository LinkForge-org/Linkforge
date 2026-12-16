import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const migrationsDirectory = path.resolve(process.cwd(), 'drizzle');

async function applyMigrations(database: PGlite): Promise<string[]> {
  const files = (await readdir(migrationsDirectory)).filter((file) => file.endsWith('.sql')).sort();

  assert.ok(files.length > 0, 'expected at least one SQL migration');

  for (const file of files) {
    const migration = await readFile(path.join(migrationsDirectory, file), 'utf8');
    const statements = migration
      .split('--> statement-breakpoint')
      .map((statement) => statement.trim())
      .filter(Boolean);

    for (const statement of statements) {
      await database.exec(statement);
    }
  }

  return files;
}

async function count(database: PGlite, table: string): Promise<number> {
  const result = await database.query<{ total: number }>(
    `SELECT count(*)::int AS total FROM "${table}"`,
  );

  return result.rows[0]?.total ?? 0;
}

async function main(): Promise<void> {
  const database = new PGlite();
  const appliedMigrations = await applyMigrations(database);

  const userIdA = randomUUID();
  const userIdB = randomUUID();
  const workspaceIdA = randomUUID();
  const workspaceIdB = randomUUID();
  const platformDomainId = randomUUID();
  const domainIdA = randomUUID();
  const domainIdB = randomUUID();

  await database.query(
    `INSERT INTO "user" ("id", "name", "email", "email_verified")
     VALUES ($1, 'User A', 'a@example.com', true), ($2, 'User B', 'b@example.com', true)`,
    [userIdA, userIdB],
  );
  await database.query(
    `INSERT INTO "workspaces" ("id", "name", "slug", "created_by_user_id")
     VALUES ($1, 'Workspace A', 'workspace-a', $3), ($2, 'Workspace B', 'workspace-b', $4)`,
    [workspaceIdA, workspaceIdB, userIdA, userIdB],
  );
  await database.query(
    `INSERT INTO "workspace_members" ("workspace_id", "user_id", "role")
     VALUES ($1, $2, 'owner'), ($3, $4, 'owner')`,
    [workspaceIdA, userIdA, workspaceIdB, userIdB],
  );

  await database.query(
    `INSERT INTO "domains"
       ("id", "workspace_id", "hostname", "is_platform", "is_default", "is_active",
        "verification_status", "verified_at")
     VALUES
       ($1, NULL, 'lf.test', true, true, true, 'verified', now()),
       ($2, $4, 'go.alpha.test', false, false, true, 'verified', now()),
       ($3, $5, 'go.beta.test', false, false, true, 'verified', now())`,
    [platformDomainId, domainIdA, domainIdB, workspaceIdA, workspaceIdB],
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "domains"
         ("workspace_id", "hostname", "is_platform", "is_active", "verification_status", "verified_at")
       VALUES (NULL, 'platform-two.test', true, true, 'verified', now())`,
    ),
    /unique constraint|duplicate key/i,
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "domains"
         ("workspace_id", "hostname", "is_active", "verification_status", "verified_at")
       VALUES ($1, 'GO.UPPER.TEST', true, 'verified', now())`,
      [workspaceIdA],
    ),
    /check constraint/i,
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "domains"
         ("workspace_id", "hostname", "is_active", "verification_status")
       VALUES ($1, 'pending.alpha.test', true, 'pending')`,
      [workspaceIdA],
    ),
    /check constraint/i,
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "workspace_members" ("workspace_id", "user_id", "role")
       VALUES ($1, $2, 'owner')`,
      [workspaceIdA, userIdB],
    ),
    /unique constraint|duplicate key/i,
  );

  const personalWorkspaceId = randomUUID();
  await database.query(
    `INSERT INTO "workspaces" ("id", "name", "slug", "is_personal", "created_by_user_id")
     VALUES ($1, 'User A', 'personal-user-a', true, $2)`,
    [personalWorkspaceId, userIdA],
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "workspaces" ("name", "slug", "is_personal", "created_by_user_id")
       VALUES ('User A duplicate', 'personal-user-a-duplicate', true, $1)`,
      [userIdA],
    ),
    /unique constraint|duplicate key/i,
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "workspaces" ("name", "slug", "is_personal")
       VALUES ('Orphan personal', 'personal-orphan', true)`,
    ),
    /check constraint/i,
  );

  await database.query(`DELETE FROM "workspaces" WHERE "id" = $1`, [personalWorkspaceId]);

  await assert.rejects(
    database.query(`UPDATE "domains" SET "workspace_id" = $1 WHERE "id" = $2`, [
      workspaceIdB,
      domainIdA,
    ]),
    /domain workspace cannot be changed/i,
  );

  const linkIdA = randomUUID();
  const linkIdPlatformB = randomUUID();
  const linkIdB = randomUUID();
  const linkIdLimited = randomUUID();

  await database.query(
    `INSERT INTO "links"
       ("id", "workspace_id", "domain_id", "short_code", "destination_url", "created_by_user_id")
     VALUES
       ($1, $3, $4, 'abc123', 'https://alpha.example.com/one', $6),
       ($2, $5, $7, 'abc123', 'https://beta.example.com/one', $8)`,
    [
      linkIdA,
      linkIdPlatformB,
      workspaceIdA,
      domainIdA,
      workspaceIdB,
      userIdA,
      platformDomainId,
      userIdB,
    ],
  );

  await database.query(
    `INSERT INTO "links"
       ("id", "workspace_id", "domain_id", "short_code", "destination_url", "created_by_user_id")
     VALUES ($1, $2, $3, 'abc123', 'https://beta.example.com/two', $4)`,
    [linkIdB, workspaceIdB, domainIdB, userIdB],
  );

  await database.query(
    `INSERT INTO "links"
       ("id", "workspace_id", "domain_id", "short_code", "destination_url", "max_clicks")
     VALUES ($1, $2, $3, 'limited', 'https://alpha.example.com/limited', 2)`,
    [linkIdLimited, workspaceIdA, domainIdA],
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "links"
         ("workspace_id", "domain_id", "short_code", "destination_url")
       VALUES ($1, $2, 'abc123', 'https://alpha.example.com/duplicate')`,
      [workspaceIdA, domainIdA],
    ),
    /unique constraint|duplicate key/i,
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "links"
         ("workspace_id", "domain_id", "short_code", "destination_url")
       VALUES ($1, $2, 'cross1', 'https://alpha.example.com/cross')`,
      [workspaceIdA, domainIdB],
    ),
    /link domain must belong to the same workspace/i,
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "links"
         ("workspace_id", "domain_id", "short_code", "destination_url")
       VALUES ($1, $2, 'bad code', 'https://alpha.example.com/bad')`,
      [workspaceIdA, domainIdA],
    ),
    /check constraint/i,
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "links"
         ("workspace_id", "domain_id", "short_code", "destination_url")
       VALUES ($1, $2, 'ftp001', 'ftp://alpha.example.com/file')`,
      [workspaceIdA, domainIdA],
    ),
    /check constraint/i,
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "links"
         ("workspace_id", "domain_id", "short_code", "destination_url", "max_clicks", "click_count")
       VALUES ($1, $2, 'over001', 'https://alpha.example.com/over', 1, 2)`,
      [workspaceIdA, domainIdA],
    ),
    /check constraint/i,
  );

  await database.query(`UPDATE "links" SET "click_count" = 1 WHERE "id" = $1`, [linkIdLimited]);

  await assert.rejects(
    database.query(`UPDATE "links" SET "click_count" = 3 WHERE "id" = $1`, [linkIdLimited]),
    /check constraint/i,
  );

  const qrCodeId = randomUUID();
  await database.query(
    `INSERT INTO "qr_codes" ("id", "workspace_id", "link_id") VALUES ($1, $2, $3)`,
    [qrCodeId, workspaceIdA, linkIdA],
  );

  await assert.rejects(
    database.query(`INSERT INTO "qr_codes" ("workspace_id", "link_id") VALUES ($1, $2)`, [
      workspaceIdB,
      linkIdA,
    ]),
    /foreign key constraint/i,
  );

  await database.query(
    `INSERT INTO "click_events"
       ("workspace_id", "link_id", "country_code", "device_type", "browser", "os",
        "referrer_host", "visitor_hash")
     VALUES ($1, $2, 'US', 'desktop', 'firefox', 'linux', 'example.com', 'visitor-hash-a')`,
    [workspaceIdA, linkIdA],
  );

  await assert.rejects(
    database.query(`INSERT INTO "click_events" ("workspace_id", "link_id") VALUES ($1, $2)`, [
      workspaceIdB,
      linkIdA,
    ]),
    /foreign key constraint/i,
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "click_events" ("workspace_id", "link_id", "country_code")
       VALUES ($1, $2, 'us')`,
      [workspaceIdA, linkIdA],
    ),
    /check constraint/i,
  );

  await database.query(
    `INSERT INTO "link_daily_stats"
       ("link_id", "workspace_id", "stat_date", "clicks", "unique_visitors")
     VALUES ($1, $2, '2026-12-12', 3, 2)`,
    [linkIdA, workspaceIdA],
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "link_daily_stats"
         ("link_id", "workspace_id", "stat_date", "clicks", "unique_visitors")
       VALUES ($1, $2, '2026-12-13', 1, 2)`,
      [linkIdA, workspaceIdA],
    ),
    /check constraint/i,
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "link_daily_stats"
         ("link_id", "workspace_id", "stat_date", "clicks", "unique_visitors")
       VALUES ($1, $2, '2026-12-14', 1, 0)`,
      [linkIdA, workspaceIdB],
    ),
    /foreign key constraint/i,
  );

  const keyHash = 'a'.repeat(64);
  await database.query(
    `INSERT INTO "api_keys" ("workspace_id", "name", "key_prefix", "key_hash", "scopes")
     VALUES ($1, 'Primary key', 'lf_live_alpha', $2, ARRAY['links:read'])`,
    [workspaceIdA, keyHash],
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "api_keys" ("workspace_id", "name", "key_prefix", "key_hash")
       VALUES ($1, 'Duplicate hash', 'lf_live_beta', $2)`,
      [workspaceIdB, keyHash],
    ),
    /unique constraint|duplicate key/i,
  );

  await database.query(
    `INSERT INTO "subscriptions" ("workspace_id", "plan", "status")
     VALUES ($1, 'free', 'active')`,
    [workspaceIdA],
  );

  await assert.rejects(
    database.query(`INSERT INTO "subscriptions" ("workspace_id", "plan") VALUES ($1, 'free')`, [
      workspaceIdA,
    ]),
    /unique constraint|duplicate key/i,
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "abuse_reports" ("reported_url", "reporter_email", "reason")
       VALUES ('https://alpha.example.com/abuse', 'not-an-email', 'phishing')`,
    ),
    /check constraint/i,
  );

  await database.query(
    `INSERT INTO "abuse_reports"
       ("workspace_id", "link_id", "reported_url", "reporter_email", "reason", "details")
     VALUES ($1, $2, 'https://alpha.example.com/abuse', 'reporter@example.com', 'phishing', 'details')`,
    [workspaceIdA, linkIdA],
  );

  await database.query(
    `INSERT INTO "audit_logs"
       ("workspace_id", "actor_user_id", "action", "resource_type", "resource_id", "metadata")
     VALUES ($1, $2, 'link.created', 'link', $3, '{"source":"migration-test"}')`,
    [workspaceIdA, userIdA, linkIdA],
  );

  const invitationId = randomUUID();
  const invitationTokenHash = 'b'.repeat(64);

  await database.query(
    `INSERT INTO "workspace_invitations"
       ("id", "workspace_id", "email", "role", "invited_by_user_id", "token_hash", "expires_at")
     VALUES ($1, $2, 'Invitee@Example.com', 'editor', $3, $4, now() + interval '7 days')`,
    [invitationId, workspaceIdA, userIdA, invitationTokenHash],
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "workspace_invitations"
         ("workspace_id", "email", "role", "token_hash", "expires_at")
       VALUES ($1, 'owner@example.com', 'owner', $2, now() + interval '7 days')`,
      [workspaceIdA, 'c'.repeat(64)],
    ),
    /check constraint/i,
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "workspace_invitations"
         ("workspace_id", "email", "role", "token_hash", "expires_at")
       VALUES ($1, 'invitee@example.com', 'viewer', $2, now() + interval '7 days')`,
      [workspaceIdA, 'd'.repeat(64)],
    ),
    /unique constraint|duplicate key/i,
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "workspace_invitations"
         ("workspace_id", "email", "role", "token_hash", "expires_at")
       VALUES ($1, 'other@example.com', 'viewer', $2, now() + interval '7 days')`,
      [workspaceIdB, invitationTokenHash],
    ),
    /unique constraint|duplicate key/i,
  );

  await assert.rejects(
    database.query(
      `INSERT INTO "workspace_invitations"
         ("workspace_id", "email", "role", "token_hash", "expires_at")
       VALUES ($1, 'not-an-email', 'viewer', $2, now() + interval '7 days')`,
      [workspaceIdA, 'e'.repeat(64)],
    ),
    /check constraint/i,
  );

  await database.query(
    `UPDATE "workspace_invitations"
       SET "accepted_at" = now(), "accepted_by_user_id" = $1
     WHERE "id" = $2`,
    [userIdB, invitationId],
  );

  await database.query(
    `INSERT INTO "workspace_invitations"
       ("workspace_id", "email", "role", "token_hash", "expires_at")
     VALUES ($1, 'invitee@example.com', 'viewer', $2, now() + interval '7 days')`,
    [workspaceIdA, 'f'.repeat(64)],
  );

  await database.query(`DELETE FROM "workspaces" WHERE "id" = $1`, [workspaceIdA]);

  assert.equal(await count(database, 'workspaces'), 1);
  assert.equal(await count(database, 'workspace_members'), 1);
  assert.equal(await count(database, 'links'), 2);
  assert.equal(await count(database, 'domains'), 2);
  assert.equal(await count(database, 'qr_codes'), 0);
  assert.equal(await count(database, 'click_events'), 0);
  assert.equal(await count(database, 'link_daily_stats'), 0);
  assert.equal(await count(database, 'api_keys'), 0);
  assert.equal(await count(database, 'subscriptions'), 0);
  assert.equal(await count(database, 'abuse_reports'), 1);
  assert.equal(await count(database, 'audit_logs'), 1);
  assert.equal(await count(database, 'workspace_invitations'), 0);

  const platformDomain = await database.query<{ workspace_id: string | null }>(
    `SELECT "workspace_id" FROM "domains" WHERE "id" = $1`,
    [platformDomainId],
  );
  assert.equal(platformDomain.rows[0]?.workspace_id, null);

  const remainingLink = await database.query<{ workspace_id: string }>(
    `SELECT "workspace_id" FROM "links" WHERE "id" = $1`,
    [linkIdPlatformB],
  );
  assert.equal(remainingLink.rows[0]?.workspace_id, workspaceIdB);

  const orphanedAudit = await database.query<{ workspace_id: string | null }>(
    `SELECT "workspace_id" FROM "audit_logs" LIMIT 1`,
  );
  assert.equal(orphanedAudit.rows[0]?.workspace_id, null);

  const orphanedReport = await database.query<{
    workspace_id: string | null;
    link_id: string | null;
  }>(`SELECT "workspace_id", "link_id" FROM "abuse_reports" LIMIT 1`);
  assert.equal(orphanedReport.rows[0]?.workspace_id, null);
  assert.equal(orphanedReport.rows[0]?.link_id, null);

  const users = await database.query<{ total: number }>(
    `SELECT count(*)::int AS total FROM "user"`,
  );
  assert.equal(users.rows[0]?.total, 2);

  await database.close();

  console.log(`Database migrations verified with ${appliedMigrations.join(', ')}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
