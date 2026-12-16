'use client';

import type { AnalyticsRangeDays } from '@linkforge/contracts';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { ApiClientError } from '@/lib/api-client';
import { AnalyticsChart } from './analytics-chart';
import { useLinkAnalytics } from './queries';
import { AnalyticsRangeSelector } from './range-selector';

const numberFormat = new Intl.NumberFormat();

function errorMessage(error: unknown): string {
  return error instanceof ApiClientError
    ? error.message
    : 'Link analytics could not be loaded. Try again.';
}

export function LinkAnalytics({ workspaceId, linkId }: { workspaceId: string; linkId: string }) {
  const [days, setDays] = useState<AnalyticsRangeDays>(30);
  const analytics = useLinkAnalytics(workspaceId, linkId, days);

  return (
    <section
      className="rounded-xl border border-line bg-panel p-6"
      aria-busy={analytics.isFetching}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Click analytics</h2>
          <p className="mt-1 text-sm text-muted">Daily clicks for this link, aggregated in UTC.</p>
        </div>
        <AnalyticsRangeSelector value={days} onChange={setDays} />
      </div>

      <div className="mt-6 flex flex-wrap items-end gap-x-6 gap-y-2">
        <p className="text-4xl font-semibold tabular-nums tracking-tight">
          {analytics.isPending ? '…' : numberFormat.format(analytics.data?.totalClicks ?? 0)}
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
          <AnalyticsChart series={analytics.data?.series ?? []} />
        )}
      </div>
    </section>
  );
}
