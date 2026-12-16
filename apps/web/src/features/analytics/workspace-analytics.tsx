'use client';

import type { AnalyticsRangeDays } from '@linkforge/contracts';
import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { ApiClientError } from '@/lib/api-client';
import { AnalyticsChart } from './analytics-chart';
import { useWorkspaceAnalytics } from './queries';
import { AnalyticsRangeSelector } from './range-selector';

const numberFormat = new Intl.NumberFormat();

function errorMessage(error: unknown): string {
  return error instanceof ApiClientError
    ? error.message
    : 'Analytics could not be loaded. Try again.';
}

export function WorkspaceAnalytics({ workspaceId }: { workspaceId: string | undefined }) {
  const [days, setDays] = useState<AnalyticsRangeDays>(30);
  const analytics = useWorkspaceAnalytics(workspaceId, days);
  const data = analytics.data;

  return (
    <section className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
      <article
        className="rounded-xl border border-line bg-panel p-6"
        aria-busy={analytics.isFetching}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Click analytics</h2>
            <p className="mt-1 text-sm text-muted">
              Daily clicks across your workspace, aggregated in UTC.
            </p>
          </div>
          <AnalyticsRangeSelector value={days} onChange={setDays} disabled={!workspaceId} />
        </div>

        <div className="mt-6 flex flex-wrap items-end gap-x-6 gap-y-2">
          <p className="text-4xl font-semibold tabular-nums tracking-tight">
            {analytics.isPending ? '…' : numberFormat.format(data?.totalClicks ?? 0)}
          </p>
          <p className="pb-1 text-sm text-muted">
            clicks in the last {days} days
            {analytics.isFetching && !analytics.isPending ? ' · updating…' : ''}
          </p>
        </div>

        <div className="mt-5">
          {analytics.error ? (
            <Alert tone="error">{errorMessage(analytics.error)}</Alert>
          ) : analytics.isPending ? (
            <div className="h-56 animate-pulse rounded-lg bg-line/60" />
          ) : (
            <AnalyticsChart series={data?.series ?? []} />
          )}
        </div>
      </article>

      <article className="rounded-xl border border-line bg-panel p-6">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Top links</h2>
          <p className="mt-1 text-sm text-muted">
            The five links with the most clicks in this range.
          </p>
        </div>

        {analytics.error ? (
          <p className="mt-6 text-sm text-muted">Top links are unavailable.</p>
        ) : analytics.isPending ? (
          <div className="mt-6 space-y-3">
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="h-11 animate-pulse rounded-lg bg-line/60" />
            ))}
          </div>
        ) : data && data.topLinks.length > 0 ? (
          <ol className="mt-5 divide-y divide-line">
            {data.topLinks.map((link, index) => (
              <li key={link.linkId} className="flex items-center gap-3 py-3">
                <span className="w-5 text-xs font-semibold tabular-nums text-muted">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/dashboard/links/${link.linkId}`}
                    className="block truncate text-sm font-medium transition hover:text-accent"
                  >
                    {link.title ?? link.shortCode}
                  </Link>
                  <p className="mt-0.5 truncate font-mono text-xs text-muted">/{link.shortCode}</p>
                </div>
                <p className="text-sm font-semibold tabular-nums">
                  {numberFormat.format(link.clicks)}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <div className="mt-8 rounded-lg border border-dashed border-line px-4 py-8 text-center">
            <p className="text-sm font-medium">No clicks yet</p>
            <p className="mx-auto mt-1 max-w-xs text-sm leading-6 text-muted">
              Share a short link to start collecting daily click analytics.
            </p>
          </div>
        )}
      </article>
    </section>
  );
}
