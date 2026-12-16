import type { AnalyticsPoint } from '@linkforge/contracts';

const DAY_MS = 86_400_000;

export interface AnalyticsWindow {
  days: number;
  from: string;
  to: string;
  dates: string[];
}

export interface AnalyticsDailyRow {
  date: string;
  clicks: number;
}

function isoDate(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

export function buildAnalyticsWindow(days: number, now = new Date()): AnalyticsWindow {
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    throw new RangeError('Analytics range must be between 1 and 365 days');
  }

  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const dates: string[] = [];

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    dates.push(isoDate(today - offset * DAY_MS));
  }

  const from = dates[0];
  const to = dates[dates.length - 1];

  if (!from || !to) {
    throw new RangeError('Analytics range produced no dates');
  }

  return {
    days,
    from,
    to,
    dates,
  };
}

export function fillAnalyticsSeries(
  dates: readonly string[],
  rows: readonly AnalyticsDailyRow[],
): AnalyticsPoint[] {
  const clicksByDate = new Map(rows.map((row) => [row.date, row.clicks]));

  return dates.map((date) => ({
    date,
    clicks: Math.max(0, clicksByDate.get(date) ?? 0),
  }));
}
