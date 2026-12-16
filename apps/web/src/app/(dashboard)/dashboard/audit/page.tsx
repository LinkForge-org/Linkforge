'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { hasWorkspacePermission } from '@linkforge/contracts';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { formatDateTime } from '@/features/links/format';
import { useWorkspaces } from '@/features/workspaces/queries';
import { ApiClientError, getAuditLogs, type AuditLogListFilters } from '@/lib/api-client';

const ACTION_OPTIONS = [
  { value: 'all', label: 'All actions' },
  { value: 'link.created', label: 'Link created' },
  { value: 'link.updated', label: 'Link updated' },
  { value: 'link.deleted', label: 'Link deleted' },
  { value: 'workspace.updated', label: 'Workspace updated' },
  { value: 'abuse_report.submitted', label: 'Abuse report submitted' },
  { value: 'abuse_report.status_changed', label: 'Abuse report moderated' },
];

function errorMessage(error: unknown): string {
  return error instanceof ApiClientError
    ? error.message
    : 'Audit events could not be loaded. Refresh and try again.';
}

function shortId(value: string | null): string {
  if (!value) {
    return '-';
  }

  return value.length > 10 ? `${value.slice(0, 8)}…` : value;
}

function actionTone(action: string): 'neutral' | 'accent' | 'warning' | 'danger' {
  if (action === 'link.deleted') {
    return 'danger';
  }

  if (action.startsWith('abuse_report.')) {
    return 'warning';
  }

  if (action === 'link.created') {
    return 'accent';
  }

  return 'neutral';
}

export default function AuditLogPage() {
  const workspaces = useWorkspaces();
  const workspace = workspaces.data?.[0];
  const canReadAudit = workspace ? hasWorkspacePermission(workspace.role, 'audit:read') : false;
  const [actionFilter, setActionFilter] = useState('all');
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const cursor = cursorStack[cursorStack.length - 1];
  const filters: AuditLogListFilters = {
    action: actionFilter === 'all' ? undefined : actionFilter,
    cursor,
    limit: 25,
  };
  const logs = useQuery({
    queryKey: [
      'workspaces',
      workspace?.id ?? 'none',
      'audit-logs',
      actionFilter,
      cursor ?? 'first',
    ],
    queryFn: () => getAuditLogs(workspace?.id as string, filters),
    enabled: Boolean(workspace && canReadAudit),
    placeholderData: keepPreviousData,
  });

  function handleFilterChange(nextAction: string) {
    setActionFilter(nextAction);
    setCursorStack([]);
  }

  if (workspaces.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-9 w-64 animate-pulse rounded-lg bg-line" />
        <div className="h-80 animate-pulse rounded-xl bg-line/60" />
      </div>
    );
  }

  if (workspaces.error) {
    return <Alert tone="error">{errorMessage(workspaces.error)}</Alert>;
  }

  if (!workspace) {
    return <Alert tone="error">No workspace is available for this account.</Alert>;
  }

  if (!canReadAudit) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">Audit log</h1>
        <Alert tone="error">
          Only workspace owners and admins can view audit events. Your role is {workspace.role}.
        </Alert>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Security and accountability
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Audit log</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            Changes to links, workspace settings, and matched abuse reports in {workspace.name}. IP
            addresses are stored only as keyed hashes.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Action filter" htmlFor="audit-action-filter">
            <Select
              id="audit-action-filter"
              value={actionFilter}
              onChange={(event) => handleFilterChange(event.target.value)}
            >
              {ACTION_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Button
            variant="secondary"
            onClick={() => void logs.refetch()}
            disabled={logs.isFetching}
          >
            {logs.isFetching ? 'Refreshing…' : 'Refresh'}
          </Button>
        </div>
      </section>

      {logs.error ? (
        <Alert tone="error">{errorMessage(logs.error)}</Alert>
      ) : logs.isPending ? (
        <div className="h-80 animate-pulse rounded-xl bg-line/60" />
      ) : logs.data.data.length === 0 ? (
        <div className="rounded-xl border border-line bg-panel px-6 py-12 text-center">
          <p className="font-medium">No audit events in this view</p>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted">
            Link and workspace changes made by members will appear here.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
            <p>{logs.data.meta.total} matching events</p>
            <p>Page {cursorStack.length + 1}</p>
          </div>

          <div className="overflow-hidden rounded-xl border border-line bg-panel">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-line text-left text-sm">
                <thead className="bg-canvas/70 text-xs uppercase tracking-[0.12em] text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Time
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Action
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Resource
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Actor
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Metadata
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {logs.data.data.map((entry) => (
                    <tr key={entry.id} className="align-top">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted">
                        {formatDateTime(entry.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={actionTone(entry.action)}>{entry.action}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium">{entry.resourceType}</p>
                        <p className="mt-1 font-mono text-xs text-muted">
                          {shortId(entry.resourceId)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p title={entry.actorUserId ?? undefined}>
                          {entry.actorUserId ? shortId(entry.actorUserId) : 'Public / system'}
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-muted">
                          IP {entry.ipHash ? `${entry.ipHash.slice(0, 12)}…` : 'not recorded'}
                        </p>
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        <code className="block break-all rounded bg-canvas px-2 py-1 text-[11px] leading-5 text-muted">
                          {Object.keys(entry.metadata).length > 0
                            ? JSON.stringify(entry.metadata)
                            : '-'}
                        </code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <Button
              variant="secondary"
              onClick={() => setCursorStack((stack) => stack.slice(0, -1))}
              disabled={cursorStack.length === 0 || logs.isFetching}
            >
              Previous page
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                const nextCursor = logs.data.meta.nextCursor;

                if (nextCursor) {
                  setCursorStack((stack) => [...stack, nextCursor]);
                }
              }}
              disabled={!logs.data.meta.nextCursor || logs.isFetching}
            >
              Next page
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
