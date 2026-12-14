'use client';

import type { LinkListStateContract, LinkSummary } from '@linkforge/contracts';
import { hasWorkspacePermission } from '@linkforge/contracts';
import Link from 'next/link';
import { useDeferredValue, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { CopyLinkButton } from '@/features/links/copy-link-button';
import { destinationHost, formatDate, formatDateTime } from '@/features/links/format';
import { LinkStatusBadge } from '@/features/links/link-status-badge';
import { useDeleteLink, useLinks, useUpdateLink } from '@/features/links/queries';
import { useActiveWorkspace } from '@/features/workspaces/queries';
import { ApiClientError } from '@/lib/api-client';

const PAGE_SIZE = 20;

const STATE_OPTIONS: Array<{ value: LinkListStateContract; label: string }> = [
  { value: 'all', label: 'All states' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'disabled', label: 'Disabled' },
  { value: 'expired', label: 'Expired' },
];

function errorMessage(error: unknown): string {
  return error instanceof ApiClientError
    ? error.message
    : 'The link list could not be loaded. Refresh and try again.';
}

export default function LinksPage() {
  const workspaceQuery = useActiveWorkspace();
  const workspace = workspaceQuery.workspace;
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search.trim());
  const [state, setState] = useState<LinkListStateContract>('all');
  const [cursor, setCursor] = useState<string | undefined>();
  const [cursorHistory, setCursorHistory] = useState<Array<string | undefined>>([]);
  const [busyLinkId, setBusyLinkId] = useState<string | null>(null);

  const links = useLinks(workspace?.id, {
    search: deferredSearch || undefined,
    state,
    cursor,
    limit: PAGE_SIZE,
  });
  const updateMutation = useUpdateLink(workspace?.id);
  const deleteMutation = useDeleteLink(workspace?.id);

  const canCreate = workspace
    ? hasWorkspacePermission(workspace.role, 'links:create')
    : false;
  const canUpdate = workspace
    ? hasWorkspacePermission(workspace.role, 'links:update')
    : false;
  const canDelete = workspace
    ? hasWorkspacePermission(workspace.role, 'links:delete')
    : false;
  const hasFilters = deferredSearch.length > 0 || state !== 'all';
  const page = links.data;
  const items = page?.data ?? [];
  const total = page?.meta.total ?? 0;

  function resetPagination() {
    setCursor(undefined);
    setCursorHistory([]);
  }

  function handleNextPage() {
    if (!page?.meta.nextCursor) {
      return;
    }

    setCursorHistory((history) => [...history, cursor]);
    setCursor(page.meta.nextCursor ?? undefined);
  }

  function handlePreviousPage() {
    const previous = cursorHistory[cursorHistory.length - 1];

    setCursorHistory((history) => history.slice(0, -1));
    setCursor(previous);
  }

  function handleToggle(link: LinkSummary) {
    setBusyLinkId(link.id);
    updateMutation.mutate(
      {
        linkId: link.id,
        input: { status: link.status === 'disabled' ? 'active' : 'disabled' },
      },
      { onSettled: () => setBusyLinkId(null) },
    );
  }

  function handleDelete(link: LinkSummary) {
    const confirmed = window.confirm(
      `Delete ${link.shortUrl}? The short code can be reused after deletion.`,
    );

    if (!confirmed) {
      return;
    }

    setBusyLinkId(link.id);
    deleteMutation.mutate(link.id, { onSettled: () => setBusyLinkId(null) });
  }

  if (workspaceQuery.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-9 w-48 animate-pulse rounded-lg bg-line" />
        <div className="h-14 w-full animate-pulse rounded-xl bg-line/70" />
      </div>
    );
  }

  if (workspaceQuery.error || !workspace) {
    return <Alert tone="error">{errorMessage(workspaceQuery.error)}</Alert>;
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Links</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Manage short links</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            Search, audit and control every link in {workspace.name}.
          </p>
        </div>
        {canCreate ? (
          <Link
            href="/dashboard/links/new"
            className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-strong"
          >
            Create short link
          </Link>
        ) : null}
      </section>

      <section className="rounded-xl border border-line bg-panel p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_190px]">
          <div>
            <label htmlFor="link-search" className="sr-only">
              Search links
            </label>
            <Input
              id="link-search"
              type="search"
              placeholder="Search alias, title or destination"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                resetPagination();
              }}
            />
          </div>
          <div>
            <label htmlFor="link-state" className="sr-only">
              Filter by link state
            </label>
            <Select
              id="link-state"
              value={state}
              onChange={(event) => {
                setState(event.target.value as LinkListStateContract);
                resetPagination();
              }}
            >
              {STATE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </section>

      {links.error ? <Alert tone="error">{errorMessage(links.error)}</Alert> : null}
      {updateMutation.error ? (
        <Alert tone="error">{errorMessage(updateMutation.error)}</Alert>
      ) : null}
      {deleteMutation.error ? (
        <Alert tone="error">{errorMessage(deleteMutation.error)}</Alert>
      ) : null}

      <section className="overflow-hidden rounded-xl border border-line bg-panel">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <p className="text-sm text-muted">
            {links.isPending ? 'Loading links…' : `${total} link${total === 1 ? '' : 's'}`}
            {hasFilters && !links.isPending ? ' matching filters' : ''}
          </p>
          {links.isFetching && !links.isPending ? (
            <span className="text-xs text-muted">Refreshing…</span>
          ) : null}
        </div>

        {links.isPending ? (
          <div className="space-y-3 p-4">
            {[0, 1, 2].map((row) => (
              <div key={row} className="h-16 animate-pulse rounded-lg bg-line/60" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <h2 className="text-lg font-semibold">
              {hasFilters ? 'No links match these filters' : 'No links yet'}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
              {hasFilters
                ? 'Try a different search term or state filter.'
                : canCreate
                  ? 'Create your first short link and it will appear here with its status and click count.'
                  : 'Links created by workspace editors will appear here.'}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              {hasFilters ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearch('');
                    setState('all');
                    resetPagination();
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
              {canCreate && !hasFilters ? (
                <Link
                  href="/dashboard/links/new"
                  className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:bg-accent-strong"
                >
                  Create short link
                </Link>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[960px] w-full text-left text-sm">
              <thead className="bg-canvas text-xs uppercase tracking-[0.12em] text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Link</th>
                  <th className="px-4 py-3 font-semibold">Short URL</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Clicks</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((link) => (
                  <tr key={link.id} className="align-top">
                    <td className="max-w-xs px-4 py-4">
                      <p className="truncate font-medium">{link.title ?? link.shortCode}</p>
                      <a
                        href={link.destinationUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="mt-1 block truncate text-xs text-muted hover:text-accent"
                        title={link.destinationUrl}
                      >
                        {destinationHost(link.destinationUrl)}
                        {new URL(link.destinationUrl).pathname}
                      </a>
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-mono text-xs text-ink">{link.shortUrl}</p>
                      <div className="mt-2">
                        <CopyLinkButton value={link.shortUrl} />
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <LinkStatusBadge link={link} />
                      {link.expiresAt ? (
                        <p className="mt-2 text-xs text-muted">
                          Expires {formatDateTime(link.expiresAt)}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-4 tabular-nums">{link.clickCount}</td>
                    <td className="px-4 py-4 text-muted">{formatDate(link.createdAt)}</td>
                    <td className="px-4 py-4">
                      <div className="flex justify-end gap-2">
                        <Link
                          href={`/dashboard/links/${link.id}`}
                          className="rounded-md border border-line bg-panel px-2.5 py-1.5 text-xs font-semibold transition hover:border-ink/30"
                        >
                          View
                        </Link>
                        {canUpdate ? (
                          <Button
                            variant="secondary"
                            className="px-2.5 py-1.5 text-xs"
                            disabled={busyLinkId === link.id}
                            onClick={() => handleToggle(link)}
                          >
                            {link.status === 'disabled' ? 'Enable' : 'Disable'}
                          </Button>
                        ) : null}
                        {canDelete ? (
                          <Button
                            variant="danger"
                            className="px-2.5 py-1.5 text-xs"
                            disabled={busyLinkId === link.id}
                            onClick={() => handleDelete(link)}
                          >
                            Delete
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
          <p className="text-xs text-muted">
            Page {cursorHistory.length + 1}
            {page?.meta.nextCursor ? '' : ' • last page'}
          </p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              className="px-3 py-1.5 text-xs"
              disabled={cursorHistory.length === 0 || links.isFetching}
              onClick={handlePreviousPage}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              className="px-3 py-1.5 text-xs"
              disabled={!page?.meta.nextCursor || links.isFetching}
              onClick={handleNextPage}
            >
              Next
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
