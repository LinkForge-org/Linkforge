# Launch checklist (staging gate)

Use this checklist before exposing a staging or production deployment to public traffic. The M6 exit
gate is satisfied when every required item is checked, the [backup and restore runbook](backup-and-restore.md)
drill has passed, and the [security and incident response runbook](security-and-incident-response.md)
and [monitoring runbook](monitoring-and-alerting.md) are approved by the owning team.

Record the environment, date, and approver for each checked item in the deployment ticket.

## 1. Environment and secrets

- [ ] `NODE_ENV=production`, public `WEB_ORIGIN`, `BETTER_AUTH_URL`, `PLATFORM_DOMAIN`, and
      `PLATFORM_URL` use HTTPS origins with no trailing slash.
- [ ] `DATABASE_URL` and `REDIS_URL` use managed or hardened services, least-privilege credentials,
      TLS where supported, and are stored only in the deployment secret manager.
- [ ] `BETTER_AUTH_SECRET` is a unique random value of at least 32 bytes; it is not reused from
      development or committed to source control.
- [ ] `AUDIT_IP_HASH_SECRET` is set to a separate random value of at least 32 bytes.
- [ ] `METRICS_TOKEN` is a random value of at least 16 characters and is shared only with the
      metrics scraper.
- [ ] `PLATFORM_ADMIN_EMAILS` contains the verified work emails of the minimum moderation operators.
- [ ] `TRUST_PROXY` is `false` unless the API is reachable only through a trusted reverse proxy that
      overwrites `X-Forwarded-For`.
- [ ] `NEXT_PUBLIC_SUPPORT_EMAIL` points to a monitored support/privacy inbox; no
      `support@linkforge.example` placeholder remains.
- [ ] Rate-limit values are reviewed for expected traffic (`RATE_LIMIT_AUTH_PER_MINUTE=60`,
      `RATE_LIMIT_API_PER_MINUTE=300`, `RATE_LIMIT_REDIRECT_PER_MINUTE=1200`,
      `RATE_LIMIT_LINK_CREATE_PER_MINUTE=30`, `RATE_LIMIT_ABUSE_PER_10_MINUTES=10` by default).

## 2. Platform and data

- [ ] PostgreSQL and Redis run with persistent storage, health checks, restart policies, automated
      backups, and monitoring.
- [ ] `pnpm db:migrate` has been applied to the target and `pnpm db:check` succeeds.
- [ ] The platform default domain row exists for `PLATFORM_DOMAIN` and resolves to the API redirect
      endpoint.
- [ ] Redis is not treated as the source of truth. Loss of Redis may drop transient cache entries and
      in-flight click jobs without breaking redirects.
- [ ] API, worker, and web processes run with resource limits and graceful shutdown handled by the
      orchestrator.

## 3. Security controls

- [ ] TLS terminates at the load balancer/proxy and HTTP redirects to HTTPS. The API security headers
      (`Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`,
      `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Content-Security-Policy`) are present on
      health, API, and redirect responses, and `X-Powered-By` is absent.
- [ ] CORS preflights allow only `WEB_ORIGIN`; unauthenticated `/v1/me`, workspace, and admin routes
      return `401`.
- [ ] Better Auth rate limits and API rate limits return `429` with `Retry-After` and do not fail
      redirects when Redis is unavailable (the limiter falls back to in-memory counters and logs
      `rate_limit.redis_unavailable`).
- [ ] `/v1/health/ready` returns `200` when PostgreSQL is reachable and `503` when it is not.
      `/v1/health/live` stays lightweight for liveness probes.
- [ ] `/v1/metrics` is disabled (`404`) without `METRICS_TOKEN`, or returns `401` without the bearer
      token and `200` with it.
- [ ] `pnpm auth:check`, `pnpm db:test`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`,
      `pnpm test`, and `pnpm build` pass in CI.
- [ ] `pnpm audit --prod` has been reviewed; no unaccepted critical/high vulnerability exists.
- [ ] Redirect responses are checked for `Cache-Control: no-store` and do not follow redirects in
      smoke tooling.

## 4. Public pages and abuse workflow

- [ ] `/privacy`, `/terms`, `/acceptable-use`, and `/report-abuse` return `200` on the deployed web
      origin and show the configured support contact.
- [ ] Submitting a report via `/report-abuse` creates an `abuse_reports` row. Reporting a platform
      short link associates `workspace_id` and `link_id`; unrelated URLs leave them null.
- [ ] A non-admin signed-in user receives `403 PLATFORM_ADMIN_REQUIRED` from
      `/v1/admin/abuse-reports` and sees no moderation queue.
- [ ] An allowlisted verified admin can list/filter reports, change status, and must provide
      resolution notes to resolve or dismiss a report.
- [ ] Closing a report creates an `abuse_report.status_changed` audit event visible to the matched
      workspace owner/admin. Disabling a confirmed malicious link is performed from the owning
      workspace and creates a `link.updated` audit event.
- [ ] Audit logs for `link.created`, `link.updated`, `link.deleted`, and `workspace.updated` are
      visible at `/dashboard/audit` for owners/admins and hidden for editors/viewers. Stored `ip_hash`
      values are HMAC-SHA256, never raw IPs.
- [ ] Support/abuse handling ownership and response expectations are documented for the on-call
      rotation.

## 5. Monitoring, logging, and alerts

- [ ] The metrics scraper is configured with the bearer token, and dashboards/alerts from
      [monitoring-and-alerting.md](monitoring-and-alerting.md) are enabled.
- [ ] Structured request logs are collected without query strings; log access is restricted and
      retention is defined.
- [ ] Alerts exist for API down, readiness failure, 5xx rate, p95 latency, 429 spikes, database
      storage/connections, Redis unavailable, and worker queue failures.
- [ ] A load test against the redirect and health paths has been run with
      `node infrastructure/scripts/load-smoke.mjs` for the expected peak concurrency, and the p95
      latency target is recorded.
- [ ] `node infrastructure/scripts/security-smoke.mjs --api <api> --web <web>` passes against the
      deployed origins (pass `--metrics-token` when metrics are enabled).
- [ ] A 429 rate-limit check has been observed with a deliberately low threshold on staging and the
      threshold restored afterward.

## 6. Backup and restore drill

- [ ] `node --env-file=.env infrastructure/scripts/backup.mjs --out <dir>` produces a non-empty custom
      dump plus `.sha256` checksum, stored encrypted off-host.
- [ ] Restore the backup into an isolated staging database with
      `RESTORE_DATABASE_URL=... node infrastructure/scripts/restore.mjs --file <dump> --confirm`.
- [ ] After restore, `pnpm db:check`, `/v1/health/ready`, redirects, workspace counts, analytics
      totals, audit events, and recent abuse reports are verified.
- [ ] Restore time is recorded against the target recovery time objective in
      [backup-and-restore.md](backup-and-restore.md).
- [ ] Backup failure and retention alerts are configured.

## 7. Rollout and rollback

- [ ] Deploy API/worker/web from a tagged commit with migration compatibility reviewed.
- [ ] Smoke checks pass after rollout: sign-in, link creation, redirect, analytics (allow worker
      processing time), abuse report submission/moderation, and audit log visibility.
- [ ] Rollback path is documented: deploy the previous application image/tag; database migrations are
      forward-only unless a tested down migration exists. Restore from backup only as a last resort.
- [ ] Incident contacts, secret rotation owner, and customer/abuse communication owner are listed in
      the deployment ticket.

## Sign-off

| Role                     | Name | Decision | Date | Notes |
| ------------------------ | ---- | -------- | ---- | ----- |
| Engineering lead         |      |          |      |       |
| Operations / on-call     |      |          |      |       |
| Security / privacy       |      |          |      |       |
| Product / trust & safety |      |          |      |       |
