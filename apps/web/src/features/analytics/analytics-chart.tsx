'use client';

import type { AnalyticsPoint } from '@linkforge/contracts';

const WIDTH = 720;
const HEIGHT = 220;
const PADDING = { top: 16, right: 16, bottom: 32, left: 40 };
const INNER_WIDTH = WIDTH - PADDING.left - PADDING.right;
const INNER_HEIGHT = HEIGHT - PADDING.top - PADDING.bottom;

function shortDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00.000Z`));
}

function dateTicks(series: AnalyticsPoint[]): number[] {
  if (series.length <= 1) {
    return [0];
  }

  return Array.from(new Set([0, Math.floor((series.length - 1) / 2), series.length - 1]));
}

export function AnalyticsChart({ series }: { series: AnalyticsPoint[] }) {
  if (series.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-line text-sm text-muted">
        No click activity in this range yet.
      </div>
    );
  }

  const maxClicks = Math.max(1, ...series.map((point) => point.clicks));
  const yTicks = Array.from(new Set([maxClicks, Math.ceil(maxClicks / 2), 0]));
  const xStep = series.length > 1 ? INNER_WIDTH / (series.length - 1) : 0;
  const points = series.map((point, index) => {
    const x = PADDING.left + (series.length > 1 ? index * xStep : INNER_WIDTH / 2);
    const y = PADDING.top + INNER_HEIGHT - (point.clicks / maxClicks) * INNER_HEIGHT;

    return { ...point, x, y };
  });
  const linePath = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ');
  const bottom = PADDING.top + INNER_HEIGHT;
  const areaPath =
    points.length > 1
      ? `M ${points[0]?.x} ${bottom} ${linePath.replace(/^M/, 'L')} L ${points[points.length - 1]?.x} ${bottom} Z`
      : '';
  const ticks = dateTicks(series);

  return (
    <svg
      role="img"
      aria-label={`Daily clicks from ${shortDate(series[0]?.date ?? '')} to ${shortDate(series[series.length - 1]?.date ?? '')}`}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="h-56 w-full overflow-visible text-accent"
      preserveAspectRatio="none"
    >
      {yTicks.map((value) => {
        const y = PADDING.top + INNER_HEIGHT - (value / maxClicks) * INNER_HEIGHT;

        return (
          <g key={value}>
            <line
              x1={PADDING.left}
              x2={WIDTH - PADDING.right}
              y1={y}
              y2={y}
              stroke="currentColor"
              strokeOpacity={value === 0 ? 0.25 : 0.1}
              strokeDasharray={value === 0 ? undefined : '4 5'}
              vectorEffect="non-scaling-stroke"
            />
            <text
              x={PADDING.left - 8}
              y={y + 4}
              textAnchor="end"
              className="fill-muted text-[11px]"
              style={{ fontSize: 11 }}
            >
              {value}
            </text>
          </g>
        );
      })}

      {areaPath ? <path d={areaPath} fill="currentColor" fillOpacity={0.08} /> : null}

      <path
        d={linePath}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />

      {points.length <= 31 ? (
        points.map((point) => (
          <circle
            key={point.date}
            cx={point.x}
            cy={point.y}
            r={3}
            fill="var(--color-panel)"
            stroke="currentColor"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          >
            <title>
              {shortDate(point.date)}: {point.clicks} {point.clicks === 1 ? 'click' : 'clicks'}
            </title>
          </circle>
        ))
      ) : (
        <circle
          cx={points[points.length - 1]?.x}
          cy={points[points.length - 1]?.y}
          r={3}
          fill="currentColor"
        >
          <title>
            {shortDate(points[points.length - 1]?.date ?? '')}:{' '}
            {points[points.length - 1]?.clicks ?? 0} clicks
          </title>
        </circle>
      )}

      {ticks.map((index) => {
        const point = points[index];

        if (!point) {
          return null;
        }

        return (
          <text
            key={point.date}
            x={point.x}
            y={HEIGHT - 8}
            textAnchor={index === 0 ? 'start' : index === series.length - 1 ? 'end' : 'middle'}
            className="fill-muted"
            style={{ fontSize: 11 }}
          >
            {shortDate(point.date)}
          </text>
        );
      })}
    </svg>
  );
}
