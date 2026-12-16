import { Injectable, NotFoundException } from '@nestjs/common';
import type { LinkAnalytics, WorkspaceAnalytics } from '@linkforge/contracts';
import { AnalyticsRepository } from './analytics.repository';
import { buildAnalyticsWindow, fillAnalyticsSeries } from './analytics-range';

@Injectable()
export class AnalyticsService {
  constructor(private readonly repository: AnalyticsRepository) {}

  async getWorkspaceAnalytics(workspaceId: string, days: number): Promise<WorkspaceAnalytics> {
    const window = buildAnalyticsWindow(days);
    const [rows, topLinks] = await Promise.all([
      this.repository.workspaceDailyClicks(workspaceId, window.from, window.to),
      this.repository.topLinks(workspaceId, window.from, window.to),
    ]);
    const series = fillAnalyticsSeries(window.dates, rows);

    return {
      totalClicks: series.reduce((total, point) => total + point.clicks, 0),
      series,
      topLinks,
      range: {
        days: window.days,
        from: window.from,
        to: window.to,
        timezone: 'UTC',
      },
    };
  }

  async getLinkAnalytics(
    workspaceId: string,
    linkId: string,
    days: number,
  ): Promise<LinkAnalytics> {
    if (!(await this.repository.linkExists(workspaceId, linkId))) {
      throw new NotFoundException({
        code: 'LINK_NOT_FOUND',
        message: 'Link not found',
      });
    }

    const window = buildAnalyticsWindow(days);
    const rows = await this.repository.linkDailyClicks(workspaceId, linkId, window.from, window.to);
    const series = fillAnalyticsSeries(window.dates, rows);

    return {
      linkId,
      totalClicks: series.reduce((total, point) => total + point.clicks, 0),
      series,
      range: {
        days: window.days,
        from: window.from,
        to: window.to,
        timezone: 'UTC',
      },
    };
  }
}
