# Security, abuse, and incident response runbook

## Implemented security controls (M6)

- **Authentication and tenancy:** Better Auth sessions require verified email before product API use.
  All workspace routes enforce membership and role permissions; cross-workspace lookups return
  `404` rather than revealing existence. Platform moderation routes require an allowlisted verified
  admin email (`PLATFORM_ADMIN_EMAILS`) in addition to a session. Workspace collaboration is
  invitation-only: only owners/admins with `members:manage` can invite, revoke, change roles, or
  remove members; actors must outrank the target or assigned role, owner membership is immutable,
  and self role changes/removal are blocked. Invitation tokens are 32 random bytes stored only as
  SHA-256 hashes, expire after seven days, and require a verified session with the matching email
  to accept. Pending invitations are unique per workspace and lowercased email.
- **Rate limiting:** Redis fixed-window counters protect auth routes (`/api/auth`), general API routes
  (`/v1/*`), redirects (`/r/*`), public abuse submissions, per-user link creation, and per-user
  workspace invitation creation (`RATE_LIMIT_INVITE_PER_10_MINUTES`, default 20 per 10 minutes). Keys contain
  only SHA-256 hashes of client identifiers. `429` responses include `Retry-After` and
  `RateLimit-*` headers. If Redis is unavailable, the API logs `rate_limit.redis_unavailable` and
  falls back to per-process in-memory counters.
- **Trusted proxy:** `TRUST_PROXY=false` by default. Enable it only when the API is behind a trusted
  reverse proxy that overwrites `X-Forwarded-For`; otherwise clients can spoof IPs to evade limits
  and distort logs/audit context.
- **Security headers:** API responses set `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`,
  `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-site`,
  `Strict-Transport-Security`, and a strict `Content-Security-Policy`; `X-Powered-By` is disabled.
  Swagger docs receive a documentation-compatible CSP. Redirect responses remain `Cache-Control:
no-store`.
- **Body size:** JSON and URL-encoded bodies are capped at 1 MB by Nest body parsing.
- **Audit logging:** Link create/update/delete, workspace updates, workspace member invitations and
  membership changes (`workspace_member.invited`, `workspace_member.invitation_accepted`,
  `workspace_member.invitation_revoked`, `workspace_member.role_changed`,
  `workspace_member.removed`), abuse submissions, and abuse status changes write to `audit_logs` with
  actor, resource, metadata, and an HMAC-SHA256 hash of the IP address (`AUDIT_IP_HASH_SECRET`,
  falling back to `BETTER_AUTH_SECRET`). Invitation tokens are never written to audit metadata or
  production logs. Workspace owners/admins with `audit:read` can view workspace-scoped events at
  `/dashboard/audit`.
- **Workspace invitations:** Invitation links are bearer secrets and grant the ability to join a
  workspace only after an authenticated, verified account with the matching email accepts. Only a
  SHA-256 hash of the 32-byte token is stored. The public preview at `GET /v1/invitations/:token`
  returns limited invitation metadata (workspace name, inviter, invited email, role, status, and
  expiry). An accepted token is idempotent only while that member remains in the workspace, so
  removing a member prevents an old link from restoring access.
- **Transactional email:** Verification, password-reset, and workspace invitations send through
  Resend when `EMAIL_PROVIDER=resend`; production startup requires that mode with `RESEND_API_KEY`
  and a valid `EMAIL_FROM`. HTML templates escape user-controlled names, workspace names, and URL
  attributes and include plain-text alternatives. The API key is used only in the Resend
  Authorization header. Production delivery logs omit tokens, action URLs, API keys, recipient
  addresses, and provider response bodies. Auth email failures are logged without failing generic
  responses; invitation delivery failures are logged without blocking invitation creation.
- **Abuse reporting and moderation:** Public submissions at `POST /v1/abuse-reports` and
  `/report-abuse` validate URLs and reasons, associate matching LinkForge short links with their
  workspace/link IDs, and are rate limited. Platform admins review a cursor-paginated queue in
  `/admin/abuse-reports`; resolving or dismissing requires notes. Moderation does not auto-disable
  links in this phase — disable confirmed malicious links in the owning workspace.
- **Operational controls:** Readiness checks PostgreSQL, optional token-protected Prometheus metrics,
  structured request logs with normalized routes and request IDs, backup/restore scripts, and a
  security smoke script. See [monitoring-and-alerting.md](monitoring-and-alerting.md) and
  [backup-and-restore.md](backup-and-restore.md).

## Secret management and rotation

Store all secrets in the deployment secret manager; never in git, CI logs, client bundles, or backup
dumps. `NEXT_PUBLIC_*` values are public.

| Secret                  | Use                                 | Rotation impact                                                                                                              |
| ----------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET`    | Better Auth signing/encryption      | Rotating invalidates active sessions; coordinate with a sign-in maintenance notice.                                          |
| `AUDIT_IP_HASH_SECRET`  | HMAC key for audit `ip_hash`        | New events use the new key; old and new hashes do not correlate. Keep the old key documented if correlation is required.     |
| `METRICS_TOKEN`         | Bearer token for `/v1/metrics`      | Update secret and scraper together; restart API replicas.                                                                    |
| `RESEND_API_KEY`        | Resend transactional email API key  | Revoke in Resend, update the secret manager, and rolling restart API. Messages already accepted by Resend may still deliver. |
| `DATABASE_URL` password | PostgreSQL access                   | Rotate in database and secret manager, rolling restart API/worker.                                                           |
| `REDIS_URL` password    | Redis access                        | Rotate in Redis/secret manager, rolling restart API/worker.                                                                  |
| `PLATFORM_ADMIN_EMAILS` | Moderation allowlist (not a secret) | Update config and rolling restart API; verify `/v1/me` `isPlatformAdmin` for admins.                                         |

If a secret is suspected compromised, rotate first, then investigate access logs. Remove leaked
values from source history and CI artifacts; assume any committed credential is public.

## Abuse handling workflow

1. **Receive:** Reports arrive through `/report-abuse` or `POST /v1/abuse-reports`. The public form
   returns a reference ID; it does not accept attachments or execute reported URLs.
2. **Triage:** An allowlisted admin opens `/admin/abuse-reports`, filters `open`, prioritizes
   phishing/malware/threats, and sets status to `reviewing` while investigating. Avoid visiting
   suspicious URLs from privileged machines; use an isolated browser/sandbox.
3. **Verify:** Check the reported URL, matched link destination, and workspace. Use the owning
   workspace audit log to understand recent changes/actors. Do not put reporter PII or sensitive
   investigation details in public channels.
4. **Contain:** For confirmed malicious links, have an authorized workspace member (or platform
   operator under incident authority) disable/pause the link or delete the workspace content in the
   owning workspace. Record the action in the deployment/incident ticket. Preserve relevant audit
   logs, database records, and request IDs; do not delete evidence unless required by policy.
5. **Close:** Update the report to `resolved` or `dismissed` with clear resolution notes. The audit
   log records `abuse_report.status_changed`; matched workspace owners/admins can see the event.
6. **Escalate:** For active large-scale campaigns, legal threats, CSAM, or imminent harm, follow the
   incident process below and engage legal/trust-and-safety ownership. Do not attempt to contact
   reporters directly unless authorized.

### Workspace invitation token exposure

Treat an invitation URL as a shared secret. If a pending invitation link is exposed, an owner/admin
must revoke it at `/dashboard/members` and create a replacement; the old token returns `410` after
revocation. If an invitation was accepted by the wrong account despite email matching controls,
remove that member from the workspace immediately and review `workspace_member.*` audit events.
Removing the member also invalidates reuse of that accepted token. Do not paste invitation tokens
into tickets, public channels, or incident reports; reference the invitation ID and workspace
instead. Share replacement URLs through the same secure channel used for the invitee's email.

### Account-level abuse

Repeated malicious link creation or invitation creation is throttled per user (`RATE_LIMIT_LINK_CREATE_PER_MINUTE` and `RATE_LIMIT_INVITE_PER_10_MINUTES`)
and also appears in workspace audit logs. Platform administrators cannot currently suspend accounts
from the moderation UI; disable compromised sessions/credentials through the auth/admin process,
revoke access, and preserve evidence. Document the decision and follow up with an operational
tooling improvement.

## Incident response process

### 1. Detect and triage

- Trigger: alerts from [monitoring-and-alerting.md](monitoring-and-alerting.md), abuse escalation,
  user report, failed backup, suspicious audit activity, or leaked secret.
- Open an incident ticket with severity (Critical/High/Medium/Low), incident commander, timeline, and
  affected environments. Preserve logs and request IDs before rotating/restarting if possible.

### 2. Contain

- **Compromised session/account:** rotate affected credentials, invalidate sessions (rotate
  `BETTER_AUTH_SECRET` only as a last resort because it signs out all users), remove admin allowlist
  entries, and disable abusive workspace links.
- **Leaked API/Resend/database/Redis/metrics secret:** rotate the specific secret, redeploy, revoke old
  credentials, and review access logs for the exposure window.
- **Malicious redirects/abuse campaign:** disable links, preserve analytics/audit evidence, tighten
  rate limits temporarily through configuration, and consider blocking the source at the proxy.
- **API/worker compromise:** remove the instance from service, preserve forensic artifacts, rotate
  all reachable secrets, and rebuild from trusted images.
- **Dependency vulnerability:** assess exploitability, patch/upgrade, rebuild, and add a regression
  test or CI guard.

### 3. Eradicate and recover

- Remove the root cause (patched image, revoked access, corrected config).
- Restore from a verified backup only when data integrity is in doubt; follow
  [backup-and-restore.md](backup-and-restore.md).
- Bring services back gradually; verify `/v1/health/ready`, security smoke checks, auth, redirects,
  analytics processing, audit writes, and abuse queue behavior.

### 4. Communicate

- Notify the incident commander, operations on-call, security/privacy owner, and product owner.
- Use the incident ticket for internal coordination. Legal/privacy determines whether user,
  regulator, or law-enforcement notification is required and owns external communications.
- Do not speculate publicly about affected data or cause.

### 5. Post-incident review

- Hold a blameless review within 5 business days for High/Critical incidents.
- Record timeline, root cause, impact, detection gaps, response effectiveness, and follow-up actions
  with owners and due dates.
- Update this runbook, alerts, tests, and the launch checklist as needed.

## Vulnerability management and security testing

- Run `pnpm audit --prod` regularly and before releases; review new advisories for NestJS, Better
  Auth, Next.js, Drizzle, ioredis, BullMQ, and PostgreSQL drivers.
- Keep Better Auth pinned and regenerate schema only with the pinned CLI (`pnpm auth:generate`,
  `pnpm auth:check`).
- Run `node infrastructure/scripts/security-smoke.mjs --api <api> --web <web> [--metrics-token <token>]`
  after every deployment and as part of launch checks.
- Run `node infrastructure/scripts/load-smoke.mjs --url <api>/r/<test-code> --requests <n>
--concurrency <c>` against staging with a dedicated test link and record results against the launch
  target. Do not point load tests at production without approval.
- Rate-limit verification: on staging, temporarily lower a threshold (for example
  `RATE_LIMIT_API_PER_MINUTE=3` or `RATE_LIMIT_INVITE_PER_10_MINUTES=2`), confirm `429` with
  `Retry-After` and `RateLimit-*` headers, then restore the production value and rolling restart.
- Review authorization tests for new workspace routes: cross-workspace access must return `404`;
  insufficient roles must return `403` without leaking data; integration tests must cover editor
  and viewer denial on invitation/member management, role-rank limits, immutable ownership, and
  self-change/self-removal protection; admin routes must require both session and platform admin
  allowlist.
- Before adding file uploads, outbound webhooks, HTML rendering of user content, or account deletion,
  add threat modeling and abuse controls for those features first.

## Current limitations and follow-ups

- Legal pages and support contact require real company details/inbox configuration before public
  launch; check `/privacy`, `/terms`, `/acceptable-use`, `/report-abuse`, and the footer.
- Production email delivery requires Resend account provisioning, a sending domain verified with
  SPF/DKIM/DMARC, an approved sender and monitored `EMAIL_REPLY_TO` inbox, and secret-manager
  configuration. Templates are English-only; bounce/complaint webhooks, localization, and automatic
  delivery retries are not implemented.
- Analytics event retention/partitioning and unique-visitor hashing remain deferred; define retention
  and privacy review before storing longer-term raw events.
- Moderation does not yet auto-suspend accounts or links, and there is no platform-wide admin audit
  view beyond workspace-scoped events for matched links. Manual incident procedures cover these gaps.
- Rate limiting is fixed-window per API process identifier (client IP or user ID for link creation)
  and memory fallback is per replica; use managed Redis in production and tune limits after load
  testing.
