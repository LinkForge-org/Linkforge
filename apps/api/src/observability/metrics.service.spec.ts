import { describe, expect, it } from '@jest/globals';
import { MetricsService } from './metrics.service';

describe('MetricsService', () => {
  it('renders counters, latency summaries, and in-flight requests', () => {
    const metrics = new MetricsService();

    metrics.requestStarted();
    metrics.observe({ method: 'GET', route: '/v1/health', status: 200, durationSeconds: 0.01 });
    metrics.observe({ method: 'GET', route: '/v1/health', status: 200, durationSeconds: 0.03 });
    metrics.requestFinished();

    const output = metrics.render();

    expect(output).toContain('linkforge_build_info{service="linkforge-api",version="0.1.0"} 1');
    expect(output).toContain('linkforge_http_requests_in_flight 0');
    expect(output).toContain(
      'linkforge_http_requests_total{method="GET",route="/v1/health",status="200"} 2',
    );
    expect(output).toContain(
      'linkforge_http_request_duration_seconds_sum{method="GET",route="/v1/health",status="200"} 0.040000',
    );
    expect(output).toContain(
      'linkforge_http_request_duration_seconds_count{method="GET",route="/v1/health",status="200"} 2',
    );
  });
});
