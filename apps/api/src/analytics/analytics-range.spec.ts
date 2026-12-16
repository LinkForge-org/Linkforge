import { describe, expect, it } from '@jest/globals';
import { buildAnalyticsWindow, fillAnalyticsSeries } from './analytics-range';

describe('buildAnalyticsWindow', () => {
  it('builds an inclusive UTC day range ending today', () => {
    const window = buildAnalyticsWindow(7, new Date('2026-02-03T23:45:00.000Z'));

    expect(window.from).toBe('2026-01-28');
    expect(window.to).toBe('2026-02-03');
    expect(window.dates).toHaveLength(7);
    expect(window.dates[0]).toBe('2026-01-28');
    expect(window.dates[6]).toBe('2026-02-03');
  });

  it('rejects unsupported ranges', () => {
    expect(() => buildAnalyticsWindow(0)).toThrow(RangeError);
    expect(() => buildAnalyticsWindow(1.5)).toThrow(RangeError);
    expect(() => buildAnalyticsWindow(366)).toThrow(RangeError);
  });
});

describe('fillAnalyticsSeries', () => {
  it('zero-fills missing days and ignores out-of-range rows', () => {
    const series = fillAnalyticsSeries(
      ['2026-02-01', '2026-02-02', '2026-02-03'],
      [
        { date: '2026-02-01', clicks: 4 },
        { date: '2026-02-03', clicks: 9 },
        { date: '2026-01-30', clicks: 100 },
      ],
    );

    expect(series).toEqual([
      { date: '2026-02-01', clicks: 4 },
      { date: '2026-02-02', clicks: 0 },
      { date: '2026-02-03', clicks: 9 },
    ]);
  });
});
