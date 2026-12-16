import { Injectable } from '@nestjs/common';

interface RequestMetric {
  method: string;
  route: string;
  status: number;
  count: number;
  durationSeconds: number;
}

export interface RequestObservation {
  method: string;
  route: string;
  status: number;
  durationSeconds: number;
}

const SERVICE_VERSION = '0.1.0';

function escapeLabel(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function metricKey(observation: Pick<RequestObservation, 'method' | 'route' | 'status'>): string {
  return `${observation.method}|${observation.route}|${observation.status}`;
}

@Injectable()
export class MetricsService {
  private readonly requests = new Map<string, RequestMetric>();
  private inFlight = 0;

  requestStarted(): void {
    this.inFlight += 1;
  }

  requestFinished(): void {
    this.inFlight = Math.max(0, this.inFlight - 1);
  }

  observe(observation: RequestObservation): void {
    const key = metricKey(observation);
    const current = this.requests.get(key);

    if (current) {
      current.count += 1;
      current.durationSeconds += observation.durationSeconds;
      return;
    }

    this.requests.set(key, {
      method: observation.method,
      route: observation.route,
      status: observation.status,
      count: 1,
      durationSeconds: observation.durationSeconds,
    });
  }

  render(): string {
    const sorted = [...this.requests.values()].sort((left, right) =>
      metricKey(left).localeCompare(metricKey(right)),
    );
    const lines: string[] = [
      '# HELP linkforge_build_info Build metadata for the LinkForge API.',
      '# TYPE linkforge_build_info gauge',
      `linkforge_build_info{service="linkforge-api",version="${SERVICE_VERSION}"} 1`,
      '# HELP linkforge_http_requests_in_flight HTTP requests currently being processed.',
      '# TYPE linkforge_http_requests_in_flight gauge',
      `linkforge_http_requests_in_flight ${this.inFlight}`,
      '# HELP linkforge_http_requests_total HTTP requests by method, normalized route, and status.',
      '# TYPE linkforge_http_requests_total counter',
    ];

    for (const metric of sorted) {
      const labels = `method="${escapeLabel(metric.method)}",route="${escapeLabel(metric.route)}",status="${metric.status}"`;
      lines.push(`linkforge_http_requests_total{${labels}} ${metric.count}`);
    }

    lines.push(
      '# HELP linkforge_http_request_duration_seconds HTTP request latency by method, normalized route, and status.',
      '# TYPE linkforge_http_request_duration_seconds summary',
    );

    for (const metric of sorted) {
      const labels = `method="${escapeLabel(metric.method)}",route="${escapeLabel(metric.route)}",status="${metric.status}"`;
      lines.push(
        `linkforge_http_request_duration_seconds_sum{${labels}} ${metric.durationSeconds.toFixed(6)}`,
        `linkforge_http_request_duration_seconds_count{${labels}} ${metric.count}`,
      );
    }

    const memory = process.memoryUsage();

    lines.push(
      '# HELP linkforge_process_resident_memory_bytes Resident memory size in bytes.',
      '# TYPE linkforge_process_resident_memory_bytes gauge',
      `linkforge_process_resident_memory_bytes ${memory.rss}`,
      '# HELP linkforge_process_uptime_seconds Process uptime in seconds.',
      '# TYPE linkforge_process_uptime_seconds gauge',
      `linkforge_process_uptime_seconds ${process.uptime().toFixed(3)}`,
    );

    return `${lines.join('\n')}\n`;
  }
}
