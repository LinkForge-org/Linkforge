# LinkForge

LinkForge is a multi-tenant URL shortener SaaS built as a TypeScript modular monolith with independently deployable API, worker, and web workloads.

## Current status

Phases 1 through 5 (foundation, database, authentication, workspace tenancy, core link management, and redirects) are implemented:

- pnpm workspace + Turborepo task pipeline
- Next.js web application with Tailwind CSS, registration, verification, sign-in, password reset, and a protected dashboard
- NestJS API with versioned prefix (`/v1`), Swagger, CORS, request IDs, structured errors, and startup environment validation
- Better Auth `1.7.29` with required email verification, session guards, and a same-origin-compatible API mount
- Personal workspace provisioning, membership-based tenancy, and server-enforced owner/admin/editor/viewer permissions
- Link creation with generated or custom aliases, expiry and click limits, listing with search/state filters and cursor pagination, editing, pause/disable, and soft deletion
- Permission-aware link list, create, and detail/edit dashboard pages
- Public redirect resolution at `/r/:shortCode` with Redis cache, PostgreSQL fallback, status/expiry/click-limit enforcement, and cache invalidation
- Worker runtime with Redis connectivity and graceful shutdown
- Drizzle ORM/database package with PostgreSQL client, product schema, generated migrations, and migration tests
- Shared packages for configuration, domain utilities, permissions, and API contracts
- ESLint, Prettier, Jest, Docker Compose for PostgreSQL and Redis, and a GitHub Actions quality gate

Custom-domain verification, click analytics, and billing are not implemented yet. Redirects return `302 Found`; unknown links return `404`, and expired, disabled, password-protected, or click-limit-exceeded links return `410 Gone`.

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

During local development, verification and password-reset links are printed to the API process logs. No production email provider is configured yet.

Local endpoints:

- Web: http://localhost:3000
- Sign up: http://localhost:3000/sign-up
- API health: http://localhost:4000/v1/health
- API liveness: http://localhost:4000/v1/health/live
- Better Auth: http://localhost:4000/api/auth
- Short links: http://localhost:4000/r/<shortCode>
- Swagger UI: http://localhost:4000/docs
- OpenAPI JSON: http://localhost:4000/docs-json

## Authentication and workspaces

Registration creates a verified-email-required account. The public Better Auth routes live under `/api/auth`; authenticated product routes use the `better-auth.session_token` cookie.

| Method   | Route                                       | Access                                   |
| -------- | ------------------------------------------- | ---------------------------------------- |
| `GET`    | `/v1/me`                                    | Verified session                         |
| `GET`    | `/v1/workspaces`                            | Verified session; ensures personal space |
| `GET`    | `/v1/workspaces/:workspaceId`               | Workspace member                         |
| `PATCH`  | `/v1/workspaces/:workspaceId`               | `workspace:update`                       |
| `GET`    | `/v1/workspaces/:workspaceId/members`       | `members:read`                           |
| `GET`    | `/v1/workspaces/:workspaceId/links`         | `links:read`                             |
| `POST`   | `/v1/workspaces/:workspaceId/links`         | `links:create`                           |
| `GET`    | `/v1/workspaces/:workspaceId/links/:linkId` | `links:read`                             |
| `PATCH`  | `/v1/workspaces/:workspaceId/links/:linkId` | `links:update`                           |
| `DELETE` | `/v1/workspaces/:workspaceId/links/:linkId` | `links:delete`                           |
| `GET`    | `/r/:shortCode`                             | Public                                   |

A user gets one personal workspace on registration (owner membership plus a free, active subscription). Requests for workspaces the user does not belong to return `WORKSPACE_NOT_FOUND`; insufficient roles return `WORKSPACE_FORBIDDEN`. The platform redirect domain is seeded at API startup from `PLATFORM_DOMAIN`.

Link listing accepts `search`, `state` (`all`, `active`, `paused`, `disabled`, `expired`), `cursor`, and `limit`. Codes are generated as seven Base62 characters by default or supplied as a 3-64 character custom alias. Aliases are globally unique per domain among non-deleted links. The short URL origin uses `PLATFORM_URL`, falling back to the `BETTER_AUTH_URL` origin.

Redirects resolve the request hostname and case-sensitive short code, cache active link metadata in Redis, and fall back to PostgreSQL when Redis is unavailable. Link updates and deletions invalidate the cache entry. Limited links are claimed with an atomic conditional update before redirecting; unlimited links avoid a synchronous database write. Cache entries expire after `REDIRECT_CACHE_TTL_SECONDS` (default 60) as a second line of defense.

## Repository layout

```text
apps/
  api/          NestJS API (versioned REST, auth, workspaces, links, redirects)
  web/          Next.js App Router frontend (auth, onboarding, links dashboard)
  worker/       Background worker process (queues later)
packages/
  auth/         Better Auth configuration and schema integration
  config/       Shared TypeScript configuration presets
  contracts/    Shared Zod API contracts and response envelopes
  database/     Drizzle client, schema, migrations, and database scripts
  shared/       Shared domain constants and pure utilities
docs/
  architecture/ Architecture decision records
  project-planning/ Source product and architecture documents
infrastructure/ Deployment and operational assets (later phases)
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

- The API validates `NODE_ENV`, `API_PORT`, `DATABASE_URL`, `REDIS_URL`, `WEB_ORIGIN`, `BETTER_AUTH_URL`, and `BETTER_AUTH_SECRET` at startup. `PLATFORM_DOMAIN` defaults to `localhost`; `PLATFORM_URL` optionally overrides the origin used to build platform short URLs; `REDIRECT_CACHE_TTL_SECONDS` defaults to 60. It loads `apps/api/.env.local`, `apps/api/.env`, then the repository root `.env`.
- The worker loads the repository root `.env` and then `apps/worker/.env`, and validates `NODE_ENV` and `REDIS_URL`.
- The database package loads the repository root `.env` and then `packages/database/.env`.
- Next.js loads `apps/web/.env`. Only non-secret values may use the `NEXT_PUBLIC_` prefix.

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
