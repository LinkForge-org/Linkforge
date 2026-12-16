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
- [ ] `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` is stored only in the deployment secret manager,
      `EMAIL_FROM` uses a domain verified in Resend (SPF, DKIM, and DMARC configured), and
      `EMAIL_REPLY_TO` points to a monitored inbox. `EMAIL_DELIVERY_TIMEOUT_MS` is within
      1000-30000 ms (default 10000).
- [ ] `TRUST_PROXY` is `false` unless the API is reachable only through a trusted reverse proxy that
      overwrites `X-Forwarded-For`.
- [ ] `NEXT_PUBLIC_SUPPORT_EMAIL` points to a monitored support/privacy inbox; no
      `support@linkforge.example` placeholder remains.
- [ ] Rate-limit values are reviewed for expected traffic (`RATE_LIMIT_AUTH_PER_MINUTE=60`,
      `RATE_LIMIT_API_PER_MINUTE=300`, `RATE_LIMIT_REDIRECT_PER_MINUTE=1200`,
      `RATE_LIMIT_LINK_CREATE_PER_MINUTE=30`, `RATE_LIMIT_ABUSE_PER_10_MINUTES=10`,
      `RATE_LIMIT_INVITE_PER_10_MINUTES=20` by default).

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

## 5. Collaboration and invitations

- [ ] An owner/admin can create, list, and revoke workspace invitations and change or remove
      members at `/dashboard/members`; editors and viewers receive
      `403 WORKSPACE_FORBIDDEN` on invitation/member management and do not see the Members
      navigation item.
- [ ] Invitation role ranks are enforced: actors can assign or manage only lower-ranked roles,
      owner membership is immutable, and self role changes or self removal return `403`. Removing a
      member prevents that user from restoring access with either a pending or previously accepted
      invitation token.
- [ ] Invitation tokens are 32 random bytes (base64url; 43 characters), and the database stores
      only SHA-256 hashes. Pending invitations are unique per workspace and lowercased email,
      expire after seven days, and expired pending invitations are replaced safely. Revoked and
      expired tokens return the documented errors, and unknown tokens return
      `404 INVITATION_NOT_FOUND`.
- [ ] Public preview works without authentication. Acceptance requires a verified session with the
      matching email; mismatched accounts are blocked with `403 INVITATION_EMAIL_MISMATCH`.
      `/invitations/[token]` preserves the redirect through sign-in, sign-up, and email
      verification, and accepting the invitation selects the joined workspace in the dashboard
      switcher.
- [ ] `POST /v1/workspaces/:workspaceId/invitations` enforces
      `RATE_LIMIT_INVITE_PER_10_MINUTES` and returns `429` with `Retry-After` at the threshold.
      Invitation creation returns an accept URL once to the privileged creator.
- [ ] Verification, password-reset, and invitation emails send through Resend from the verified
      domain with HTML and plain-text alternatives; check inbox placement and SPF/DKIM/DMARC.
      Delivery failures log `auth.email.delivery_failed` with kind, provider, status, and safe error
      codes but no tokens, API keys, action URLs, recipient addresses, or provider response bodies.
- [ ] Resend delivery failure does not block workspace invitation creation or change generic
      verification/password-reset responses; invitation creators still receive the accept URL and
      see `workspace.invitation.email_failed` when delivery fails.
- [ ] `workspace_member.invited`, `workspace_member.invitation_accepted`,
      `workspace_member.invitation_revoked`, `workspace_member.role_changed`, and
      `workspace_member.removed` audit events are visible to owners/admins and contain no
      invitation tokens or raw secrets.

## 6. Monitoring, logging, and alerts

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

## 7. Backup and restore drill

- [ ] `node --env-file=.env infrastructure/scripts/backup.mjs --out <dir>` produces a non-empty custom
      dump plus `.sha256` checksum, stored encrypted off-host.
- [ ] Restore the backup into an isolated staging database with
      `RESTORE_DATABASE_URL=... node infrastructure/scripts/restore.mjs --file <dump> --confirm`.
- [ ] After restore, `pnpm db:check`, `/v1/health/ready`, redirects, workspace/member counts,
      invitation statuses, analytics totals, audit events, and recent abuse reports are verified.
- [ ] Restore time is recorded against the target recovery time objective in
      [backup-and-restore.md](backup-and-restore.md).
- [ ] Backup failure and retention alerts are configured.

## 8. Rollout and rollback

- [ ] Deploy API/worker/web from a tagged commit with migration compatibility reviewed.
- [ ] Smoke checks pass after rollout: sign-in, transactional email delivery (verification,
      password reset, invitation), link creation, redirect, analytics (allow worker processing
      time), workspace invitation/acceptance and member management, abuse report
      submission/moderation, and audit log visibility.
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
