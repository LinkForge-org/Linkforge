'use client';

import { ANALYTICS_RANGE_DAYS, type AnalyticsRangeDays } from '@linkforge/contracts';
import { cn } from '@/lib/cn';

export function AnalyticsRangeSelector({
  value,
  onChange,
  disabled = false,
}: {
  value: AnalyticsRangeDays;
  onChange: (days: AnalyticsRangeDays) => void;
  disabled?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label="Analytics date range"
      className="inline-flex rounded-lg border border-line bg-canvas p-1"
    >
      {ANALYTICS_RANGE_DAYS.map((days) => (
        <button
          key={days}
          type="button"
          aria-pressed={value === days}
          disabled={disabled}
          onClick={() => onChange(days)}
          className={cn(
            'rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors disabled:cursor-not-allowed',
            value === days
              ? 'bg-panel text-ink shadow-[0_1px_2px_rgba(20,22,26,0.08)]'
              : 'text-muted hover:text-ink',
          )}
        >
          {days}d
        </button>
      ))}
    </div>
  );
}
