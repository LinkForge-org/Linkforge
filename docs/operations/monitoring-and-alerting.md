# Monitoring and alerting runbook

## Endpoints and signals

| Signal               | Endpoint / source                                             | Expected behavior                                                                                                                                                                                                                           |
| -------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Liveness             | `GET /v1/health/live` and `GET /v1/health`                    | `200` with `status: "ok"` while the API process is running. No dependency checks.                                                                                                                                                           |
| Readiness            | `GET /v1/health/ready`                                        | `200` `status: "ready"` when PostgreSQL responds; `503` `status: "not_ready"` with `checks.database: "error"` otherwise.                                                                                                                    |
| Prometheus metrics   | `GET /v1/metrics` with `Authorization: Bearer $METRICS_TOKEN` | `404` when `METRICS_TOKEN` is unset; `401` without a valid token; `200` Prometheus text when enabled.                                                                                                                                       |
| Request logs         | API stdout/stderr                                             | Structured JSON `event: "http.request"` with `requestId`, `method`, `path`, `route`, `status`, `durationMs`. Health/metrics paths are quiet.                                                                                                |
| Error logs           | API logs                                                      | `api.request.failed` for unhandled exceptions, `audit.write.failed`, `auth.workspace_provisioning_failed`, `auth.email.delivery_failed`, `workspace.invitation.email_failed`, `rate_limit.redis_unavailable`, `redirect.cache.unavailable`. |
| Worker logs          | Worker stdout/stderr                                          | Failed jobs log errors; verify queue failures and worker process health through your process manager or BullMQ tooling.                                                                                                                     |
| PostgreSQL and Redis | Managed service metrics                                       | Connections, CPU, storage, replication lag, memory, evictions, persistence errors, disk.                                                                                                                                                    |

Metrics are process-local and reset on restart. Scrape multiple API replicas independently. Labels
use a normalized route template (for example `/v1/workspaces/:workspaceId/links`) and `unmatched` for
unknown paths to keep cardinality bounded.

## Prometheus scrape example

```yaml
scrape_configs:
  - job_name: linkforge-api
    metrics_path: /v1/metrics
    authorization:
      type: Bearer
      credentials_file: /etc/prometheus/secrets/linkforge-metrics-token
    static_configs:
      - targets: ['api.internal:4000']
```

Use a file-based secret or your platform's secret injection. Do not put the token in the scrape URL or
versioned configuration.

## Suggested alerts

Tune thresholds after the staging load test and initial traffic baseline.

| Alert                    | Expression / condition                                                                                                                         | Severity | First response                                                                                                                                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API liveness failing     | `up{job="linkforge-api"} == 0` or liveness non-200 for 2 minutes                                                                               | Critical | Check process/orchestrator, recent deploy, logs, restart if safe.                                                                                                                               |
| API not ready            | `/v1/health/ready` returns `503` for 2 minutes                                                                                                 | Critical | Check PostgreSQL availability/connections and API logs; fail traffic to healthy replicas.                                                                                                       |
| Elevated 5xx             | `sum(rate(linkforge_http_requests_total{status=~"5.."}[5m])) > 0.01 * sum(rate(linkforge_http_requests_total[5m]))` for 5 minutes              | High     | Inspect `api.request.failed` logs, database errors, recent deploy.                                                                                                                              |
| Latency regression       | p95 request duration (derived from `_sum`/`_count`) above the recorded launch target for 10 minutes                                            | High     | Check database/Redis health, traffic spikes, slow queries.                                                                                                                                      |
| 429 spike                | `sum(rate(linkforge_http_requests_total{status="429"}[5m]))` sharply above baseline                                                            | Medium   | Determine whether legitimate traffic, attack, or misconfigured limit; inspect policy labels in logs.                                                                                            |
| Redirect 5xx / crash     | Redirect status 5xx or API liveness down                                                                                                       | Critical | Verify DNS/proxy, API readiness, database fallback; consider cache behavior.                                                                                                                    |
| Redis unavailable        | Log event `rate_limit.redis_unavailable` or `redirect.cache.unavailable` repeated                                                              | High     | Check Redis service; redirects fall back to PostgreSQL and rate limiting falls back to in-memory per replica.                                                                                   |
| Audit write failures     | Log event `audit.write.failed`                                                                                                                 | High     | Check database health/privileges; investigate why inserts fail.                                                                                                                                 |
| Email delivery failing   | Repeated log event `auth.email.delivery_failed` (verification, password-reset, or workspace-invitation) or `workspace.invitation.email_failed` | High     | Check Resend status, API key validity, sender-domain verification, and `statusCode`/`providerCode`; invitation creators still have the accept URL. Rotate the API key if exposure is suspected. |
| Worker queue failed jobs | BullMQ failed count rising or worker process absent                                                                                            | High     | Inspect worker logs/job errors; check Redis and database; restart worker.                                                                                                                       |
| Backup failure           | Backup job non-zero exit or missing `.sha256`                                                                                                  | High     | Fix storage/client/credentials; run manual backup and verify restore path.                                                                                                                      |
| PostgreSQL capacity      | Connections > 80%, storage > 80%, disk growth abnormal                                                                                         | High     | Scale/clean up, verify backups, investigate query/load change.                                                                                                                                  |
| Redis memory/eviction    | Memory or eviction high relative to capacity                                                                                                   | Medium   | Check key TTLs, queue growth, cache policy; scale Redis.                                                                                                                                        |

Request durations are exported as `linkforge_http_request_duration_seconds_sum` and
`linkforge_http_request_duration_seconds_count` with `method`, `route`, and `status` labels. Compute
p95 with PromQL `histogram_quantile` only if you add buckets; otherwise use the summary-based average
and scrape/APM tracing for percentile alerting.

## Log field reference

Example request log line:

```json
{
  "event": "http.request",
  "timestamp": "2026-12-15T12:00:00.000Z",
  "requestId": "...",
  "method": "GET",
  "path": "/v1/workspaces",
  "route": "/v1/workspaces",
  "status": 200,
  "durationMs": 12.34
}
```

- Query strings are excluded from the logged `path`.
- User IDs, emails, cookies, authorization headers, IP addresses, and request bodies are not logged
  in request lines. Do not enable proxy access logs that store raw query strings, invitation tokens,
  or session cookies without a retention and access policy; `/invitations/:token` paths are bearer
  secrets in URLs and should be redacted or excluded from third-party access logs.
- Invitation tokens and email action URLs appear only in development log-mode events
  (`auth.email.verification`, `auth.email.password-reset`, and `auth.email.workspace-invitation`).
  Production structured email logs contain kind, provider, and safe message/failure codes only;
  they never contain action URLs, invitation tokens, API keys, recipient addresses, or provider
  response bodies. Audit metadata contains no tokens. Never log invitation acceptance URLs or
  tokens from production requests.
- Every response includes `X-Request-ID` (an incoming value is reused only when 128 characters or
  fewer). Use this ID to correlate an API error with logs. If a request ID is supplied by a client,
  prefer correlating on both the request ID and the log timestamp/route.

## Dashboards

Create a minimal dashboard with panels for:

1. Request rate by method, route, and status class.
2. 5xx ratio and 4xx/429 ratio.
3. p50/p95 latency by route (from APM/tracing if available, or summary averages).
4. In-flight requests and process memory/uptime.
5. Readiness status / scrape availability.
6. PostgreSQL connections, storage, slow queries, and backup job status.
7. Redis memory, evictions, persistence, and availability.
8. Worker throughput, failed jobs, and queue depth.

The API does not currently export BullMQ queue metrics. Until a queue exporter or worker metrics
endpoint is added, monitor the worker process and BullMQ failed/waiting counts through Redis tooling
or the managed queue dashboard.

## Incident routing

- **Critical:** API/worker unavailable, database corruption/loss, suspected credential compromise,
  active abuse campaign causing user harm.
- **High:** readiness failures on a subset of instances, sustained 5xx, audit writes failing,
  repeated transactional email failures, backup failure, Redis outage extending beyond cache
  degradation.
- **Medium:** elevated 429s, latency drift, storage growth, single worker restart.

Follow [security-and-incident-response.md](security-and-incident-response.md) for containment,
secret rotation, abuse escalation, and communications. Record timeline and post-incident actions.
