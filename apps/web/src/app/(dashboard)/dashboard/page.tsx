'use client';

import { hasWorkspacePermission } from '@linkforge/contracts';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { WorkspaceAnalytics } from '@/features/analytics/workspace-analytics';
import { formatDate } from '@/features/links/format';
import { LinkStatusBadge } from '@/features/links/link-status-badge';
import { useLinks } from '@/features/links/queries';
import { useAccount, useActiveWorkspace, useWorkspace } from '@/features/workspaces/queries';
import { ApiClientError } from '@/lib/api-client';

function roleLabel(role: string): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

function errorMessage(error: unknown): string {
  return error instanceof ApiClientError
    ? error.message
    : 'The dashboard could not be loaded. Refresh and try again.';
}

export default function DashboardPage() {
  const account = useAccount();
  const activeWorkspace = useActiveWorkspace();
  const workspace = activeWorkspace.workspace;
  const detail = useWorkspace(workspace?.id);
  const links = useLinks(workspace?.id, { limit: 5 });
  const error = account.error ?? activeWorkspace.error ?? detail.error;

  if (account.isPending || activeWorkspace.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-9 w-64 animate-pulse rounded-lg bg-line" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="h-28 animate-pulse rounded-xl bg-line/70" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return <Alert tone="error">{errorMessage(error)}</Alert>;
  }

  const user = account.data?.user;
  const memberCount = detail.data?.memberCount ?? 1;
  const totalLinks = links.data?.meta.total ?? 0;
  const recentLinks = links.data?.data ?? [];
  const canCreate = workspace ? hasWorkspacePermission(workspace.role, 'links:create') : false;

  const checklist = [
    {
      title: 'Verify your email',
      description: 'Your verified session protects privileged workspace actions.',
      complete: Boolean(user?.emailVerified),
    },
    {
      title: 'Personal workspace provisioned',
      description: 'An owner membership and free subscription are created automatically.',
      complete: Boolean(workspace),
    },
    {
      title: 'Create your first short link',
      description: 'Add a destination, alias, expiry and click limit in one flow.',
      complete: totalLinks > 0,
    },
  ];

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Workspace overview
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Welcome, {user?.name ?? 'there'}.
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            Create, organise and control every short link in your workspace.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/dashboard/links"
            className="rounded-lg border border-line bg-panel px-5 py-2.5 text-sm font-semibold transition hover:border-ink/30"
          >
            View links
          </Link>
          {canCreate ? (
            <Link
              href="/dashboard/links/new"
              className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-strong"
            >
              Create short link
            </Link>
          ) : null}
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-xl border border-line bg-panel p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">Workspace</p>
          <p className="mt-3 text-lg font-semibold">{workspace?.name ?? 'Provisioning'}</p>
          <p className="mt-1 text-sm text-muted">/{workspace?.slug ?? 'pending'}</p>
        </article>
        <article className="rounded-xl border border-line bg-panel p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">Links</p>
          <p className="mt-3 text-lg font-semibold tabular-nums">
            {links.isPending ? '…' : totalLinks}
          </p>
          <p className="mt-1 text-sm text-muted">
            {totalLinks === 1 ? 'Short link' : 'Short links'} in this workspace
          </p>
        </article>
        <article className="rounded-xl border border-line bg-panel p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">Your role</p>
          <p className="mt-3 text-lg font-semibold">
            {workspace ? roleLabel(workspace.role) : '-'}
          </p>
          <p className="mt-1 text-sm text-muted">Server-enforced permissions</p>
        </article>
        <article className="rounded-xl border border-line bg-panel p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">Plan</p>
          <p className="mt-3 text-lg font-semibold">{workspace?.plan ?? 'Free'}</p>
          <p className="mt-1 text-sm text-muted">
            {memberCount} member{memberCount === 1 ? '' : 's'}
          </p>
        </article>
      </section>

      <WorkspaceAnalytics workspaceId={workspace?.id} />

      <section className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <article className="overflow-hidden rounded-xl border border-line bg-panel">
          <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Recent links</h2>
              <p className="mt-1 text-sm text-muted">The five newest links in this workspace.</p>
            </div>
            <Link
              href="/dashboard/links"
              className="text-sm font-semibold text-accent transition hover:text-accent-strong"
            >
              View all
            </Link>
          </div>

          {links.error ? (
            <div className="p-6">
              <Alert tone="error">{errorMessage(links.error)}</Alert>
            </div>
          ) : links.isPending ? (
            <div className="space-y-3 p-6">
              {[0, 1, 2].map((row) => (
                <div key={row} className="h-12 animate-pulse rounded-lg bg-line/60" />
              ))}
            </div>
          ) : recentLinks.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="font-medium">No links yet</p>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted">
                {canCreate
                  ? 'Create a short link to see it here with its status and click count.'
                  : 'Links created by workspace editors will appear here.'}
              </p>
              {canCreate ? (
                <Link
                  href="/dashboard/links/new"
                  className="mt-5 inline-flex rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:bg-accent-strong"
                >
                  Create short link
                </Link>
              ) : null}
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {recentLinks.map((link) => (
                <li key={link.id} className="flex items-center gap-4 px-6 py-4">
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/dashboard/links/${link.id}`}
                      className="block truncate text-sm font-medium hover:text-accent"
                    >
                      {link.title ?? link.shortCode}
                    </Link>
                    <p className="mt-1 truncate font-mono text-xs text-muted">{link.shortUrl}</p>
                  </div>
                  <LinkStatusBadge link={link} />
                  <div className="hidden w-24 text-right sm:block">
                    <p className="text-sm font-medium tabular-nums">{link.clickCount}</p>
                    <p className="text-xs text-muted">
                      {link.clickCount === 1 ? 'click' : 'clicks'}
                    </p>
                  </div>
                  <p className="hidden w-24 text-right text-xs text-muted md:block">
                    {formatDate(link.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="rounded-xl border border-line bg-panel p-6">
          <h2 className="text-lg font-semibold tracking-tight">Onboarding checklist</h2>
          <p className="mt-1 text-sm text-muted">
            Your account and workspace are ready for the core link workflow.
          </p>

          <ol className="mt-5 space-y-4">
            {checklist.map((item) => (
              <li key={item.title} className="flex gap-3">
                <span
                  aria-hidden="true"
                  className={
                    item.complete
                      ? 'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-success/10 text-xs font-bold text-success'
                      : 'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/10 text-xs font-bold text-accent'
                  }
                >
                  {item.complete ? '✓' : '+'}
                </span>
                <div>
                  <p className="text-sm font-medium">{item.title}</p>
                  <p className="mt-0.5 text-sm leading-6 text-muted">{item.description}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-6 border-t border-line pt-5">
            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Session</dt>
                <dd className="font-medium text-success">Verified</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Workspace</dt>
                <dd className="font-mono text-xs">{workspace?.id.slice(0, 8) ?? 'pending'}…</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Plan status</dt>
                <dd className="font-medium">{workspace?.planStatus ?? 'active'}</dd>
              </div>
            </dl>
            <p className="mt-4 text-xs leading-5 text-muted">
              Link reads and writes are scoped to your workspace membership. Cross-workspace access
              returns not found.
            </p>
          </div>
        </article>
      </section>
    </div>
  );
}
