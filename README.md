# LinkForge

LinkForge is a multi-tenant URL shortener SaaS built as a TypeScript modular monolith with independently deployable API, worker, and web workloads.

## Current status

Phases 1 through 7 (foundation through security and launch readiness) are implemented in the codebase pending staging deployment validation and operational sign-off. The first Release 2 / M7 collaboration slice adds workspace invitations, member role management, and member removal, and transactional email delivery uses Resend:

- pnpm workspace + Turborepo task pipeline
- Next.js web application with Tailwind CSS, registration, verification, sign-in, password reset, invitation acceptance, a workspace switcher, and a protected dashboard with member management
- NestJS API with versioned prefix (`/v1`), Swagger, CORS, request IDs, structured errors, and startup environment validation
- Better Auth `1.7.29` with required email verification, session guards, and a same-origin-compatible API mount
- Personal workspace provisioning, membership-based tenancy, server-enforced owner/admin/editor/viewer permissions, workspace invitations with role assignment, member role changes, and member removal
- Link creation with generated or custom aliases, expiry and click limits, listing with search/state filters and cursor pagination, editing, pause/disable, and soft deletion
- Permission-aware link list, create, and detail/edit dashboard pages
- Public redirect resolution at `/r/:shortCode` with Redis cache, PostgreSQL fallback, status/expiry/click-limit enforcement, and cache invalidation
- Asynchronous click ingestion through BullMQ, idempotent worker persistence, UTC daily aggregation, and unlimited-link click counts
- Analytics APIs and dashboard views for 7, 30, and 90-day workspace totals, daily series, top links, and per-link charts
- Redis-backed rate limits for auth, API, redirects, abuse reports, per-user link creation, and per-user invitation creation, with security headers and configurable trusted-proxy handling
- Public invitation preview and signed-in acceptance at `/invitations/[token]`, plus owner/admin member and invitation management at `/dashboard/members`
- Resend-backed transactional email for verification, password reset, and workspace invitations, with escaped HTML and plain-text templates, configurable sender/reply-to/timeouts, and structured delivery logs
- Public abuse reporting at `/report-abuse`, platform-admin moderation queue for allowlisted verified emails, and workspace audit logs for privileged roles
- Privacy, terms, acceptable-use, and report-abuse pages plus API readiness checks, structured request logs, and token-protected Prometheus metrics
- Backup/restore, load-smoke, and security-smoke operations scripts with launch, monitoring, backup, and incident-response runbooks under `docs/operations`
- Drizzle ORM/database package with PostgreSQL client, product schema, generated migrations, and migration tests
- Shared packages for configuration, domain utilities, permissions, and API contracts
- ESLint, Prettier, Jest, Docker Compose for PostgreSQL and Redis, and a GitHub Actions quality gate

Custom-domain verification, advanced analytics (unique visitors, country/device breakdowns, exports), billing, and workspace ownership transfer are not implemented yet. Redirects return `302 Found`; unknown links return `404`, and expired, disabled, password-protected, or click-limit-exceeded links return `410 Gone`.

## Requirements

- Node.js 24.x (`.nvmrc`)
- pnpm 12.26.0 (`corepack enable`)
- Docker with Compose

## Local setup

```sh
pnpm install

# Windows PowerShell
Copy-Item .env.example .env
Copy-Item apps/web/.env.example apps/web/.env

# macOS / Linux
cp .env.example .env
cp apps/web/.env.example apps/web/.env
```

Replace `BETTER_AUTH_SECRET` in `.env` with a local-only random value of at least 32 characters, then start infrastructure, apply migrations, and verify connectivity:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
pnpm infra:up
pnpm db:migrate
pnpm db:check
pnpm dev
```

During local development, the default `EMAIL_PROVIDER=log` prints verification, password-reset, and workspace invitation links to the API process logs, and creating an invitation also returns a shareable accept URL to the inviter. Set `EMAIL_PROVIDER=resend` with `RESEND_API_KEY` and `EMAIL_FROM` (and optional `EMAIL_REPLY_TO`) to deliver through Resend; production startup requires `EMAIL_PROVIDER=resend` and Resend credentials.

Local endpoints:

- Web: http://localhost:3000
- Sign up: http://localhost:3000/sign-up
- API health: http://localhost:4000/v1/health
- API liveness: http://localhost:4000/v1/health/live
- API readiness: http://localhost:4000/v1/health/ready
- API metrics (token-protected when enabled): http://localhost:4000/v1/metrics
- Better Auth: http://localhost:4000/api/auth
- Short links: http://localhost:4000/r/<shortCode>
- Swagger UI: http://localhost:4000/docs
- OpenAPI JSON: http://localhost:4000/docs-json

## Authentication and workspaces

Registration creates a verified-email-required account. The public Better Auth routes live under `/api/auth`; authenticated product routes use the `better-auth.session_token` cookie.

| Method   | Route                                                   | Access                                   |
| -------- | ------------------------------------------------------- | ---------------------------------------- |
| `GET`    | `/v1/me`                                                | Verified session                         |
| `GET`    | `/v1/workspaces`                                        | Verified session; ensures personal space |
| `GET`    | `/v1/workspaces/:workspaceId`                           | Workspace member                         |
| `PATCH`  | `/v1/workspaces/:workspaceId`                           | `workspace:update`                       |
| `GET`    | `/v1/workspaces/:workspaceId/members`                   | `members:read`                           |
| `PATCH`  | `/v1/workspaces/:workspaceId/members/:userId`           | `members:manage`                         |
| `DELETE` | `/v1/workspaces/:workspaceId/members/:userId`           | `members:manage`                         |
| `GET`    | `/v1/workspaces/:workspaceId/invitations`               | `members:manage`                         |
| `POST`   | `/v1/workspaces/:workspaceId/invitations`               | `members:manage` (rate limited)          |
| `DELETE` | `/v1/workspaces/:workspaceId/invitations/:invitationId` | `members:manage`                         |
| `GET`    | `/v1/invitations/:token`                                | Public                                   |
| `POST`   | `/v1/invitations/:token/accept`                         | Verified session matching invite email   |
| `GET`    | `/v1/workspaces/:workspaceId/links`                     | `links:read`                             |
| `POST`   | `/v1/workspaces/:workspaceId/links`                     | `links:create`                           |
| `GET`    | `/v1/workspaces/:workspaceId/links/:linkId`             | `links:read`                             |
| `PATCH`  | `/v1/workspaces/:workspaceId/links/:linkId`             | `links:update`                           |
| `DELETE` | `/v1/workspaces/:workspaceId/links/:linkId`             | `links:delete`                           |
| `GET`    | `/v1/workspaces/:workspaceId/analytics`                 | `analytics:read`                         |
| `GET`    | `/v1/workspaces/:workspaceId/analytics/links/:linkId`   | `analytics:read`                         |
| `GET`    | `/v1/workspaces/:workspaceId/audit-logs`                | `audit:read` (owner/admin)               |
| `GET`    | `/v1/admin/abuse-reports`                               | Verified platform admin                  |
| `PATCH`  | `/v1/admin/abuse-reports/:reportId`                     | Verified platform admin                  |
| `GET`    | `/r/:shortCode`                                         | Public                                   |
| `POST`   | `/v1/abuse-reports`                                     | Public (rate limited)                    |

A user gets one personal workspace on registration (owner membership plus a free, active subscription). Requests for workspaces the user does not belong to return `WORKSPACE_NOT_FOUND`; insufficient roles return `WORKSPACE_FORBIDDEN`. The platform redirect domain is seeded at API startup from `PLATFORM_DOMAIN`.

Workspace collaboration follows a strict role-rank policy. Invitable roles are `admin`, `editor`, and `viewer`; an actor's role must rank strictly above the role being assigned or the member being managed. Workspace ownership transfer is not supported, owner membership is immutable, and self role changes or self removal are blocked. Invitation tokens are 32 random bytes encoded as base64url, and only SHA-256 hashes are stored in PostgreSQL. Invitations expire after seven days, and pending invitations are unique per workspace and lowercase email address; creating a replacement automatically revokes any expired pending invitation for the same email. Acceptance requires an authenticated user with a verified, matching email address. Accepting an already-accepted token is idempotent only while the user remains a workspace member, so removing a member permanently prevents an old invitation link from restoring access.

Owners and admins manage members and invitations at `/dashboard/members`, where the created invitation's accept URL is shown once for sharing. `/invitations/[token]` supports a read-only public preview, preserves the invitation through sign-in, sign-up, and email verification, offers account switching when the signed-in email differs, and selects the joined workspace in the dashboard switcher after acceptance. Invitation delivery uses Resend when configured and otherwise logs the accept URL in development; invitation creation remains best-effort, so a delivery failure is logged and the creator still receives `acceptUrl` for manual sharing. Privileged collaboration actions create `workspace_member.invited`, `workspace_member.invitation_accepted`, `workspace_member.invitation_revoked`, `workspace_member.role_changed`, and `workspace_member.removed` audit events.

Link listing accepts `search`, `state` (`all`, `active`, `paused`, `disabled`, `expired`), `cursor`, and `limit`. Codes are generated as seven Base62 characters by default or supplied as a 3-64 character custom alias. Aliases are globally unique per domain among non-deleted links. The short URL origin uses `PLATFORM_URL`, falling back to the `BETTER_AUTH_URL` origin.

Redirects resolve the request hostname and case-sensitive short code, cache active link metadata in Redis, and fall back to PostgreSQL when Redis is unavailable. Link updates and deletions invalidate the cache entry. Limited links are claimed with an atomic conditional update before redirecting; unlimited links avoid a synchronous database write and are counted asynchronously by the worker. Cache entries expire after `REDIRECT_CACHE_TTL_SECONDS` (default 60) as a second line of defense.

Successful redirects publish a click job to BullMQ without blocking the response. The worker persists an idempotent `click_events` row, upserts `link_daily_stats`, and increments `links.click_count` for unlimited links only. Analytics endpoints accept `days=7|30|90`, aggregate by UTC day, and zero-fill missing dates. `GET /v1/workspaces/:workspaceId/analytics` also returns the top five links in the selected range.

## Security and operations

Rate limiting uses Redis fixed-window counters with in-memory fallback when Redis is unavailable and applies to `/api/auth`, `/v1/*`, `/r/*`, abuse submissions, per-user link creation, and per-user workspace invitation creation. `TRUST_PROXY` defaults to `false`; enable it only behind a trusted proxy that overwrites `X-Forwarded-For`. API responses include security headers and omit `X-Powered-By` (see `apps/api/src/common/security-headers.middleware.ts`). Readiness at `GET /v1/health/ready` checks PostgreSQL, while `GET /v1/metrics` returns Prometheus text only when `METRICS_TOKEN` is configured and the bearer token matches.

Public abuse reports can be submitted from `/report-abuse` or `POST /v1/abuse-reports`. Reports that reference a platform short link are matched to the link and workspace; moderation is restricted to verified emails in `PLATFORM_ADMIN_EMAILS`. Closing a report requires resolution notes. Moderation does not automatically disable links: confirmed malicious links are disabled from the owning workspace. Workspace owners and admins can review link, workspace, and matched-abuse audit events at `/dashboard/audit`; audit IP hashes use `AUDIT_IP_HASH_SECRET` when set.

Before exposing a deployment beyond local development, follow [docs/operations/launch-checklist.md](docs/operations/launch-checklist.md) and the linked [backup and restore](docs/operations/backup-and-restore.md), [monitoring and alerting](docs/operations/monitoring-and-alerting.md), and [security and incident response](docs/operations/security-and-incident-response.md) runbooks. Configure a real `NEXT_PUBLIC_SUPPORT_EMAIL`, legal review, production secrets, Resend production credentials with a verified sending domain, and an off-host backup destination.

Operational scripts:

```sh
node --env-file=.env infrastructure/scripts/backup.mjs --out backups
node infrastructure/scripts/security-smoke.mjs --api http://localhost:4000 --web http://localhost:3000
node infrastructure/scripts/load-smoke.mjs --url http://localhost:4000/v1/health --requests 500 --concurrency 20
```

Restore requires an explicit `--file`, `--confirm`, and `RESTORE_DATABASE_URL`; see [docs/operations/backup-and-restore.md](docs/operations/backup-and-restore.md).

## Repository layout

```text
apps/
  api/          NestJS API (versioned REST, auth, workspaces, collaboration, links, redirects)
  web/          Next.js App Router frontend (auth, onboarding, collaboration, links dashboard)
  worker/       BullMQ click-event worker and daily aggregation
packages/
  auth/         Better Auth configuration and schema integration
  config/       Shared TypeScript configuration presets
  contracts/    Shared Zod API contracts and response envelopes
  database/     Drizzle client, schema, migrations, and database scripts
  shared/       Shared domain constants and pure utilities
docs/
  architecture/ Architecture decision records
  operations/   Launch checklist, backup/restore, monitoring, security runbooks
  project-planning/ Source product and architecture documents
infrastructure/
  scripts/      Backup/restore, load-smoke, and security-smoke scripts
```

## Commands

| Command              | Purpose                                      |
| -------------------- | -------------------------------------------- |
| `pnpm dev`           | Run API, web, worker, and package watchers   |
| `pnpm build`         | Build all applications and packages          |
| `pnpm lint`          | Run ESLint across the workspace              |
| `pnpm typecheck`     | Typecheck all packages                       |
| `pnpm test`          | Run tests                                    |
| `pnpm format`        | Format with Prettier                         |
| `pnpm format:check`  | Verify formatting (used in CI)               |
| `pnpm db:check`      | Verify the PostgreSQL connection             |
| `pnpm db:generate`   | Generate Drizzle migrations                  |
| `pnpm db:migrate`    | Apply Drizzle migrations                     |
| `pnpm db:test`       | Verify migrations and constraints (PGlite)   |
| `pnpm auth:generate` | Regenerate the Better Auth schema            |
| `pnpm auth:check`    | Validate the auth schema against Better Auth |
| `pnpm db:studio`     | Open Drizzle Studio                          |
| `pnpm infra:up`      | Start PostgreSQL and Redis                   |
| `pnpm infra:down`    | Stop local infrastructure                    |
| `pnpm infra:logs`    | Follow infrastructure logs                   |

## Environment files

- The API validates `NODE_ENV`, `API_PORT`, `DATABASE_URL`, `REDIS_URL`, `WEB_ORIGIN`, `BETTER_AUTH_URL`, and `BETTER_AUTH_SECRET` at startup. `PLATFORM_DOMAIN` defaults to `localhost`; `PLATFORM_URL` optionally overrides the origin used to build platform short URLs; `REDIRECT_CACHE_TTL_SECONDS` defaults to 60. Security/operations settings cover `TRUST_PROXY`, `RATE_LIMIT_ENABLED`, the per-minute rate limits, `RATE_LIMIT_INVITE_PER_10_MINUTES` (default 20 per 600-second window), `PLATFORM_ADMIN_EMAILS`, optional `AUDIT_IP_HASH_SECRET`, and optional `METRICS_TOKEN`. Transactional email settings are `EMAIL_PROVIDER` (`log` or `resend`, default `log`; production requires `resend`), `RESEND_API_KEY` (required with Resend), `EMAIL_FROM` (required with Resend; bare address or `Display Name <address>`), optional `EMAIL_REPLY_TO`, and `EMAIL_DELIVERY_TIMEOUT_MS` (default 10000, allowed range 1000-30000); see `.env.example` and `apps/api/src/config/env.ts`. It loads `apps/api/.env.local`, `apps/api/.env`, then the repository root `.env`.
- The worker loads the repository root `.env` and then `apps/worker/.env`, and validates `NODE_ENV`, `DATABASE_URL`, `REDIS_URL`, and `ANALYTICS_CLICK_CONCURRENCY` (default 5).
- The database package loads the repository root `.env` and then `packages/database/.env`.
- Next.js loads `apps/web/.env`. Only non-secret values may use the `NEXT_PUBLIC_` prefix. `NEXT_PUBLIC_SUPPORT_EMAIL` sets the support contact shown in legal and abuse pages and the site footer.

Never commit `.env` files or production credentials. The repository ignores all `.env*` files except `.env.example`.

## Database workflow

Schema changes are made in `packages/database/src/schema`, then reviewed as generated Drizzle migrations under `packages/database/drizzle`. Do not apply schema changes manually in shared or production environments.

The authentication tables are generated by the pinned Better Auth CLI (`auth@1.7.29`) into `packages/database/src/schema/auth.ts`. Regenerate them only after changing `packages/auth/src/cli.ts`, then review the resulting diff before generating a Drizzle migration:

```sh
pnpm auth:generate
pnpm auth:check
pnpm db:generate
```

`pnpm db:test` applies every migration to an in-memory PostgreSQL instance and asserts tenant-isolation, uniqueness, and cascade behavior. It requires no Docker engine. The Docker-backed `pnpm db:migrate` and `pnpm db:check` commands remain the final verification against the development database.

## Project documentation

- `docs/project-planning` contains the source architecture, PRD, action plan, and design methodology.
- `docs/architecture/decisions.md` records resolved implementation decisions and deferred product decisions.
- `docs/operations` contains the launch checklist and operational runbooks for backups, monitoring, and security incidents.
