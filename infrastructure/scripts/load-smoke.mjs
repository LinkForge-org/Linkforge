import { performance } from 'node:perf_hooks';

function usage() {
  console.log(`Usage: node infrastructure/scripts/load-smoke.mjs [options]

Options:
  --url <url>            Target URL (default: http://localhost:4000/v1/health)
  --method <method>      HTTP method (default: GET)
  --requests <count>     Total requests (default: 500)
  --concurrency <count>  Concurrent workers (default: 20)
  --header "<name: value>"  Repeatable request header
  --max-p95-ms <ms>      Optional p95 latency threshold
  --help                 Show this help

Redirects are not followed. Network errors and HTTP 5xx responses fail the check.
HTTP 429 responses are reported separately so rate-limit behavior can be observed.`);
}

function parseArguments(argv) {
  const options = {
    url: 'http://localhost:4000/v1/health',
    method: 'GET',
    requests: 500,
    concurrency: 20,
    headers: [],
    maxP95Ms: undefined,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === '--help' || argument === '-h') {
      usage();
      process.exit(0);
    }

    if (argument === '--header') {
      const value = argv[index + 1];

      if (!value) {
        throw new Error('--header requires "name: value"');
      }

      options.headers.push(value);
      index += 1;
      continue;
    }

    const match = /^--([^=]+)=(.*)$/.exec(argument);
    const name = match ? match[1] : argument.startsWith('--') ? argument.slice(2) : null;

    if (!name) {
      throw new Error(`Unknown argument: ${argument}`);
    }

    const value = match ? match[2] : argv[index + 1];

    if (value === undefined) {
      throw new Error(`Missing value for --${name}`);
    }

    if (!match) {
      index += 1;
    }

    switch (name) {
      case 'url':
        options.url = value;
        break;
      case 'method':
        options.method = value.toUpperCase();
        break;
      case 'requests':
        options.requests = Number(value);
        break;
      case 'concurrency':
        options.concurrency = Number(value);
        break;
      case 'max-p95-ms':
        options.maxP95Ms = Number(value);
        break;
      default:
        throw new Error(`Unknown option: --${name}`);
    }
  }

  if (!/^https?:\/\//.test(options.url)) {
    throw new Error('--url must be an http or https URL');
  }

  if (!Number.isInteger(options.requests) || options.requests < 1) {
    throw new Error('--requests must be a positive integer');
  }

  if (!Number.isInteger(options.concurrency) || options.concurrency < 1) {
    throw new Error('--concurrency must be a positive integer');
  }

  if (
    options.maxP95Ms !== undefined &&
    (!Number.isFinite(options.maxP95Ms) || options.maxP95Ms <= 0)
  ) {
    throw new Error('--max-p95-ms must be a positive number');
  }

  return options;
}

function round(value, digits = 2) {
  return Number(value.toFixed(digits));
}

function percentile(sorted, value) {
  if (sorted.length === 0) {
    return null;
  }

  const index = Math.min(sorted.length - 1, Math.ceil((value / 100) * sorted.length) - 1);

  return round(sorted[index]);
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const headers = {};

  for (const rawHeader of options.headers) {
    const separator = rawHeader.indexOf(':');

    if (separator <= 0) {
      throw new Error(`Invalid --header value: ${rawHeader}`);
    }

    headers[rawHeader.slice(0, separator).trim()] = rawHeader.slice(separator + 1).trim();
  }

  const latencies = new Array(options.requests);
  const statusCounts = {};
  let networkErrors = 0;
  let serverErrors = 0;
  let nextIndex = 0;

  async function worker() {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;

      if (index >= options.requests) {
        return;
      }

      const startedAt = performance.now();

      try {
        const response = await fetch(options.url, {
          method: options.method,
          headers,
          redirect: 'manual',
          signal: AbortSignal.timeout(15000),
        });

        await response.arrayBuffer();

        statusCounts[response.status] = (statusCounts[response.status] ?? 0) + 1;

        if (response.status >= 500) {
          serverErrors += 1;
        }
      } catch {
        networkErrors += 1;
      }

      latencies[index] = performance.now() - startedAt;
    }
  }

  const startedAt = performance.now();
  const workerCount = Math.min(options.concurrency, options.requests);

  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  const durationMs = performance.now() - startedAt;
  const sorted = latencies.filter(Number.isFinite).sort((left, right) => left - right);
  const p50 = percentile(sorted, 50);
  const p95 = percentile(sorted, 95);
  const p99 = percentile(sorted, 99);
  const passed =
    networkErrors === 0 &&
    serverErrors === 0 &&
    sorted.length > 0 &&
    (options.maxP95Ms === undefined || (p95 !== null && p95 <= options.maxP95Ms));

  console.log(
    JSON.stringify(
      {
        event: 'load_smoke.completed',
        target: options.url,
        method: options.method,
        requests: options.requests,
        concurrency: options.concurrency,
        durationMs: round(durationMs),
        requestsPerSecond: round(options.requests / (durationMs / 1000)),
        statusCounts,
        networkErrors,
        serverErrors,
        latencyMs: {
          min: sorted.length > 0 ? round(sorted[0]) : null,
          p50,
          p95,
          p99,
          max: sorted.length > 0 ? round(sorted[sorted.length - 1]) : null,
        },
        thresholds: {
          maxP95Ms: options.maxP95Ms ?? null,
        },
        passed,
      },
      null,
      2,
    ),
  );

  if (!passed) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(
    JSON.stringify({
      event: 'load_smoke.failed',
      error: error instanceof Error ? error.message : 'unknown error',
    }),
  );
  process.exitCode = 1;
});
