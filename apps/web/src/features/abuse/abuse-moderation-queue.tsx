'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import {
  ABUSE_REPORT_STATUSES,
  type AbuseReport,
  type AbuseReportStatus,
  type UpdateAbuseReportInput,
} from '@linkforge/contracts';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { formatDateTime } from '@/features/links/format';
import {
  ApiClientError,
  getAbuseReports,
  updateAbuseReport,
  type AbuseReportListFilters,
} from '@/lib/api-client';
import { ABUSE_REASON_LABELS, ABUSE_STATUS_LABELS, abuseStatusTone } from './labels';

type StatusFilter = 'all' | AbuseReportStatus;

function errorMessage(error: unknown): string {
  return error instanceof ApiClientError
    ? error.message
    : 'The request could not be completed. Refresh and try again.';
}

function AbuseReportCard({ report }: { report: AbuseReport }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AbuseReportStatus>(report.status);
  const [resolutionNotes, setResolutionNotes] = useState(report.resolutionNotes ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const mutation = useMutation({
    mutationFn: (input: UpdateAbuseReportInput) => updateAbuseReport(report.id, input),
    onSuccess: () => {
      setSaved(true);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'abuse-reports'] });
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSaved(false);

    const trimmedNotes = resolutionNotes.trim();

    if ((status === 'resolved' || status === 'dismissed') && !trimmedNotes) {
      setFormError('Add resolution notes before closing this report.');
      return;
    }

    mutation.mutate({
      status,
      resolutionNotes: trimmedNotes || null,
    });
  }

  return (
    <article className="overflow-hidden rounded-xl border border-line bg-panel">
      <div className="space-y-4 border-b border-line p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold tracking-tight">
                {ABUSE_REASON_LABELS[report.reason]}
              </h2>
              <Badge tone={abuseStatusTone(report.status)}>
                {ABUSE_STATUS_LABELS[report.status]}
              </Badge>
            </div>
            <p className="mt-1 font-mono text-xs text-muted">Report {report.id}</p>
          </div>
          <p className="text-xs text-muted">Submitted {formatDateTime(report.createdAt)}</p>
        </div>

        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div className="sm:col-span-2">
            <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
              Reported URL
            </dt>
            <dd className="mt-1 break-all rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink">
              {report.reportedUrl}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
              Reporter email
            </dt>
            <dd className="mt-1 break-all text-ink">{report.reporterEmail ?? 'Not provided'}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
              Matched destination
            </dt>
            <dd className="mt-1 break-all text-ink">
              {report.link ? (
                <>
                  <span className="font-mono text-xs">{report.link.shortCode}</span>
                  <span className="mx-1 text-muted">→</span>
                  {report.link.destinationUrl}
                </>
              ) : (
                <span className="text-muted">No matching LinkForge link found</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
              Workspace
            </dt>
            <dd className="mt-1 text-ink">
              {report.workspace
                ? `${report.workspace.name} (/${report.workspace.slug})`
                : 'Unmatched'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
              Current link state
            </dt>
            <dd className="mt-1 text-ink">{report.link?.status ?? 'Unknown'}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
              Reporter details
            </dt>
            <dd className="mt-1 whitespace-pre-wrap break-words leading-6 text-ink">
              {report.details ?? 'No additional details were provided.'}
            </dd>
          </div>
          {report.resolutionNotes ? (
            <div className="sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                Resolution notes
              </dt>
              <dd className="mt-1 whitespace-pre-wrap break-words leading-6 text-ink">
                {report.resolutionNotes}
              </dd>
            </div>
          ) : null}
        </dl>
      </div>

      <form className="space-y-4 bg-canvas/60 p-5 sm:p-6" onSubmit={handleSubmit}>
        <div className="grid gap-4 sm:grid-cols-[190px_1fr]">
          <Field label="Moderation status" htmlFor={`status-${report.id}`}>
            <Select
              id={`status-${report.id}`}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as AbuseReportStatus);
                setSaved(false);
              }}
            >
              {ABUSE_REPORT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {ABUSE_STATUS_LABELS[value]}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Resolution notes"
            htmlFor={`notes-${report.id}`}
            hint="Required when resolving or dismissing a report. Visible only to platform moderators."
          >
            <textarea
              id={`notes-${report.id}`}
              rows={3}
              maxLength={4000}
              value={resolutionNotes}
              onChange={(event) => {
                setResolutionNotes(event.target.value);
                setSaved(false);
              }}
              className="w-full rounded-lg border border-line bg-panel px-3 py-2 text-sm text-ink shadow-[0_1px_1px_rgba(20,22,26,0.03)] outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/15"
            />
          </Field>
        </div>

        {formError ? <Alert tone="error">{formError}</Alert> : null}
        {mutation.error ? <Alert tone="error">{errorMessage(mutation.error)}</Alert> : null}
        {saved ? <Alert tone="success">Report updated.</Alert> : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs leading-5 text-muted">
            Reviewed by {report.reviewedByUserId ?? 'no moderator yet'}
            {report.reviewedAt ? ` · ${formatDateTime(report.reviewedAt)}` : ''}
          </p>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>
    </article>
  );
}

export function AbuseModerationQueue() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('open');
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const cursor = cursorStack[cursorStack.length - 1];

  const filters: AbuseReportListFilters = {
    status: statusFilter === 'all' ? undefined : statusFilter,
    cursor,
    limit: 25,
  };
  const reports = useQuery({
    queryKey: ['admin', 'abuse-reports', statusFilter, cursor ?? 'first'],
    queryFn: () => getAbuseReports(filters),
    placeholderData: keepPreviousData,
  });

  function handleFilterChange(next: StatusFilter) {
    setStatusFilter(next);
    setCursorStack([]);
  }

  function handleNextPage() {
    const nextCursor = reports.data?.meta.nextCursor;

    if (nextCursor) {
      setCursorStack((stack) => [...stack, nextCursor]);
    }
  }

  function handlePreviousPage() {
    setCursorStack((stack) => stack.slice(0, -1));
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Trust and safety
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Abuse reports</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            Review public reports, record decisions, and preserve an audit trail. Links are not
            changed automatically; disable them from the owning workspace.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Status filter" htmlFor="abuse-status-filter">
            <Select
              id="abuse-status-filter"
              value={statusFilter}
              onChange={(event) => handleFilterChange(event.target.value as StatusFilter)}
            >
              <option value="all">All reports</option>
              {ABUSE_REPORT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {ABUSE_STATUS_LABELS[value]}
                </option>
              ))}
            </Select>
          </Field>
          <Button
            variant="secondary"
            onClick={() => void reports.refetch()}
            disabled={reports.isFetching}
          >
            {reports.isFetching ? 'Refreshing…' : 'Refresh'}
          </Button>
        </div>
      </section>

      {reports.error ? (
        <Alert tone="error">{errorMessage(reports.error)}</Alert>
      ) : reports.isPending ? (
        <div className="space-y-4">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-64 animate-pulse rounded-xl bg-line/60" />
          ))}
        </div>
      ) : reports.data.data.length === 0 ? (
        <div className="rounded-xl border border-line bg-panel px-6 py-12 text-center">
          <p className="font-medium">No reports in this view</p>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted">
            Choose another status filter or refresh to check for new public submissions.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
            <p>
              {reports.data.meta.total} report{reports.data.meta.total === 1 ? '' : 's'} matching
              this filter
            </p>
            <p>Page {cursorStack.length + 1}</p>
          </div>

          <div className="space-y-4">
            {reports.data.data.map((report) => (
              <AbuseReportCard key={report.id} report={report} />
            ))}
          </div>

          <div className="flex items-center justify-between gap-3">
            <Button
              variant="secondary"
              onClick={handlePreviousPage}
              disabled={cursorStack.length === 0 || reports.isFetching}
            >
              Previous page
            </Button>
            <Button
              variant="secondary"
              onClick={handleNextPage}
              disabled={!reports.data.meta.nextCursor || reports.isFetching}
            >
              Next page
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
