# Backup and restore runbook

## Purpose and scope

PostgreSQL is the source of truth for LinkForge: accounts, workspaces, workspace memberships and
invitations, links, click events, daily aggregates, audit logs, and abuse reports. Redis is a cache
for redirects and rate-limit counters plus the BullMQ queue for click jobs. Losing Redis degrades
performance and may drop in-flight analytics jobs, but it does not lose durable product records.

Recommended initial objectives for staging and launch:

- **RPO:** 24 hours or better using at least daily backups (increase frequency based on traffic).
- **RTO:** 4 hours for a single-region staging deployment. Adjust to contractual requirements.

The scripts use `pg_dump` and `pg_restore` from the PostgreSQL client tools. Install the matching
major version and make sure `pg_dump`/`pg_restore` are on `PATH`.

## What to back up

| Component  | Method                                                        | Notes                                                              |
| ---------- | ------------------------------------------------------------- | ------------------------------------------------------------------ |
| PostgreSQL | `infrastructure/scripts/backup.mjs` (custom-format `pg_dump`) | Required. Includes schema, data, and the Drizzle migrations table. |
| Redis      | Managed service snapshots or `redis-cli BGSAVE`               | Optional. Cache and queue state; never the system of record.       |
| Secrets    | Secret manager backup/export under access control             | Never place secrets in the PostgreSQL dump or backup storage.      |
| Config     | Infrastructure as code repository and deployment manifest     | Version controlled without plaintext secrets.                      |

## Creating a backup

Run from the repository root. The script reads `DATABASE_URL` and never prints it.

```sh
node --env-file=.env infrastructure/scripts/backup.mjs --out backups
```

PowerShell equivalent:

```powershell
node --env-file=.env infrastructure/scripts/backup.mjs --out backups
```

Output is JSON with `file`, `checksumFile`, `bytes`, and `sha256`. The custom dump
(`linkforge-<UTC timestamp>.dump`) and sibling `.sha256` file must be stored together. The script
exits non-zero if `pg_dump` fails or produces an empty file.

Operational requirements:

1. Store backups encrypted off-host in durable object storage with versioning and restricted access.
2. Copy both the `.dump` and `.dump.sha256` files. Never restore an unverified dump.
3. Schedule at least daily backups and test a restore at least monthly and before each launch.
4. Alert on backup job failure and keep enough generations to cover the RPO and legal retention
   needs. For example, retain 7 daily, 4 weekly, and 12 monthly copies in separate storage.
5. Run `pg_dump` while traffic is normal; custom-format dumps take a consistent PostgreSQL snapshot.
   The worker may continue processing click jobs during backup. Analytics events created after the
   snapshot are simply absent from that backup.

## Restoring a backup

> **Destructive action.** The restore uses `pg_restore --clean --if-exists`, replacing objects in the
> target database. `RESTORE_DATABASE_URL` is mandatory and never falls back to `DATABASE_URL`.

### 1. Prepare an isolated target

Restore first to an isolated staging/verification database, not directly over production. For a
production disaster recovery, create/identify the target instance and confirm the incident commander
has approved the restore point.

```sh
export RESTORE_DATABASE_URL="postgresql://user:pass@host:5432/linkforge_restore"
```

PowerShell:

```powershell
$env:RESTORE_DATABASE_URL = "postgresql://user:pass@host:5432/linkforge_restore"
```

Pause API and worker traffic to the target (scale to zero or enable maintenance). Do not restore into
a database receiving writes.

### 2. Verify and restore

```sh
node infrastructure/scripts/restore.mjs \
  --file backups/linkforge-20261215T120000Z.dump \
  --confirm
```

The script checks the sibling `.sha256` file when present, runs `pg_restore` with
`--clean --if-exists --no-owner --no-privileges --exit-on-error`, and exits non-zero on failure.
`--confirm` is required. If `RESTORE_DATABASE_URL` equals `DATABASE_URL`, the script refuses to run;
unset `DATABASE_URL` for the restore command or use a separate shell.

### 3. Verify the restored data

Run these checks before opening traffic:

```sh
pnpm db:check
```

Using the API pointed at the restored database:

```sh
curl -fsS http://<api>/v1/health/ready
node infrastructure/scripts/security-smoke.mjs --api http://<api> --web http://<web> --skip-web
```

Then verify in the application or SQL:

- Sign-in works for a known test account, workspace membership roles are intact, and pending or
  accepted invitation statuses match expectations. Invitation rows contain only token hashes.
- A known link resolves with the expected `302`, and disabled/expired links return `410`.
- Workspace/member counts and link counts match expectations, and recent `click_events` /
  `link_daily_stats` rows are present.
- Recent `audit_logs` (including `workspace_member.*` events) and `abuse_reports` rows are present
  with expected statuses.
- The platform default domain row exists (`domains.is_platform = true`, `is_default = true`).

### 4. Redis and worker considerations after restore

- Redis cache keys can contain old link state. Versioned cache keys and cache TTL limit staleness,
  but flush LinkForge redirect keys or the whole Redis database during a disaster restore before
  directing traffic to the restored database.
- BullMQ jobs reference link IDs. After restoring an older database snapshot, queued click jobs for
  links created after the snapshot may fail validation; the worker logs and discards invalid jobs
  without affecting redirects. If Redis was lost, analytics events not yet processed and not present
  in the backup are lost. This is an accepted async-analytics tradeoff (ADR-013).
- Worker idempotency is enforced by `click_events.id`; retried or duplicate jobs do not double count.

### 5. Rollback of a failed restore

Because the restore cleans target objects, a failed restore may leave a partially restored database.
Do not redirect traffic. Fix the cause (permissions, disk space, client version), drop/recreate the
target database, and rerun from the verified dump. For production, restore to a new database
instance, verify it, then switch the application connection string.

## Restore drill record

Record the following for each drill in the operations log:

- Backup file and checksum used, backup timestamp, and restore target.
- Start/end time and measured RTO.
- Results of `pnpm db:check`, readiness, redirect, analytics, audit, and abuse-report checks.
- Any errors, discrepancies, or follow-up actions with owners.

## Security and retention

- Backups contain personal data, account and invitation email addresses, credentials hashes, and
  click metadata. Encrypt at rest and in transit, restrict access to the operations group, and audit
  downloads.
- Do not copy production dumps to developer laptops. Use isolated, access-controlled environments.
- Delete expired backups according to retention policy and record deletion.
- Test that the restored environment's secrets are rotated or separate from production before
  allowing external access.
