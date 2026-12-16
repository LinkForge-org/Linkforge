function usage() {
  console.log(`Usage: node infrastructure/scripts/security-smoke.mjs [options]

Options:
  --api <url>            API origin (default: http://localhost:4000)
  --web <url>            Web origin (default: http://localhost:3000)
  --web-origin <origin>  Origin expected in CORS responses (default: --web)
  --metrics-token <token>  Verify authenticated metrics scraping when provided
  --skip-web             Skip public legal and abuse-report page checks
  --help                 Show this help

Performs non-destructive launch-readiness checks against a running API and web app.
Protected-route checks use unauthenticated or invalid sessions and do not change data.`);
}

function parseArguments(argv) {
  const options = {
    api: 'http://localhost:4000',
    web: 'http://localhost:3000',
    webOrigin: undefined,
    metricsToken: undefined,
    skipWeb: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === '--help' || argument === '-h') {
      usage();
      process.exit(0);
    }

    if (argument === '--skip-web') {
      options.skipWeb = true;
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
      case 'api':
        options.api = value;
        break;
      case 'web':
        options.web = value;
        break;
      case 'web-origin':
        options.webOrigin = value;
        break;
      case 'metrics-token':
        options.metricsToken = value;
        break;
      default:
        throw new Error(`Unknown option: --${name}`);
    }
  }

  options.api = options.api.replace(/\/+$/, '');
  options.web = options.web.replace(/\/+$/, '');
  options.webOrigin = (options.webOrigin ?? options.web).replace(/\/+$/, '');

  if (!/^https?:\/\//.test(options.api) || !/^https?:\/\//.test(options.web)) {
    throw new Error('--api and --web must be http or https URLs');
  }

  return options;
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function request(url, init = {}, timeoutMs = 15000) {
  return fetch(url, {
    ...init,
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
  });
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const checks = [];

  async function check(name, run) {
    try {
      await run();
      checks.push({ name, passed: true });
    } catch (error) {
      checks.push({
        name,
        passed: false,
        error: error instanceof Error ? error.message : 'unknown error',
      });
    }
  }

  await check('api health and baseline security headers', async () => {
    const response = await request(`${options.api}/v1/health`);
    const body = await response.json();

    assert(response.status === 200, `expected 200, received ${response.status}`);
    assert(body.status === 'ok' && body.service === 'linkforge-api', 'unexpected health payload');

    const requiredHeaders = [
      'x-content-type-options',
      'x-frame-options',
      'referrer-policy',
      'permissions-policy',
      'cross-origin-opener-policy',
      'strict-transport-security',
      'content-security-policy',
      'x-request-id',
    ];

    for (const header of requiredHeaders) {
      assert(Boolean(response.headers.get(header)), `missing header ${header}`);
    }

    assert(response.headers.get('x-content-type-options') === 'nosniff', 'nosniff missing');
    assert(
      response.headers.get('content-security-policy').includes("default-src 'none'"),
      'API CSP is not locked down',
    );
    assert(!response.headers.get('x-powered-by'), 'X-Powered-By should not be exposed');
  });

  await check('api readiness reports database connectivity', async () => {
    const response = await request(`${options.api}/v1/health/ready`);
    const body = await response.json();

    assert(response.status === 200, `expected 200, received ${response.status}`);
    assert(body.status === 'ready', `unexpected readiness status ${body.status}`);
    assert(body.checks?.database === 'ok', 'database readiness check is not ok');
  });

  await check('protected endpoints reject anonymous and invalid sessions', async () => {
    const anonymous = await request(`${options.api}/v1/workspaces`);
    const anonymousBody = await anonymous.json();

    assert(anonymous.status === 401, `expected 401, received ${anonymous.status}`);
    assert(anonymousBody.error?.code === 'UNAUTHENTICATED', 'unexpected anonymous error code');
    assert(anonymous.headers.get('ratelimit-limit'), 'missing RateLimit-Limit header');
    assert(anonymous.headers.get('ratelimit-remaining'), 'missing RateLimit-Remaining header');
    assert(anonymous.headers.get('x-request-id'), 'missing request ID');

    const invalidSession = await request(`${options.api}/v1/admin/abuse-reports`, {
      headers: { cookie: 'better-auth.session_token=invalid-smoke-token' },
    });

    assert(
      invalidSession.status === 401,
      `admin route should reject invalid session with 401, received ${invalidSession.status}`,
    );
  });

  await check('unknown short links return safe not-found headers', async () => {
    const response = await request(`${options.api}/r/security-smoke-missing`);
    const body = await response.text();

    assert(
      response.status === 404 || response.status === 410,
      `expected 404 or 410, received ${response.status}`,
    );
    assert(!body.includes('destination'), 'not-found body leaked link details');
    assert(response.headers.get('cache-control')?.includes('no-store'), 'missing no-store');
    assert(response.headers.get('x-content-type-options') === 'nosniff', 'missing nosniff');
    assert(response.headers.get('x-frame-options') === 'DENY', 'missing frame protection');
  });

  await check('CORS preflight allows only the configured web origin', async () => {
    const response = await request(`${options.api}/v1/health`, {
      method: 'OPTIONS',
      headers: {
        origin: options.webOrigin,
        'access-control-request-method': 'GET',
      },
    });

    assert(
      response.status === 204 || response.status === 200,
      `expected 204 or 200, received ${response.status}`,
    );
    assert(
      response.headers.get('access-control-allow-origin') === options.webOrigin,
      'access-control-allow-origin does not match the web origin',
    );
    assert(
      response.headers.get('access-control-allow-credentials') === 'true',
      'credentials are not allowed for the configured origin',
    );

    const rejected = await request(`${options.api}/v1/health`, {
      method: 'OPTIONS',
      headers: {
        origin: 'https://evil.example',
        'access-control-request-method': 'GET',
      },
    });

    assert(
      rejected.headers.get('access-control-allow-origin') !== 'https://evil.example',
      'unexpected origin was allowed by CORS',
    );
  });

  await check('public abuse endpoint validates input', async () => {
    const response = await request(`${options.api}/v1/abuse-reports`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    const body = await response.json();

    assert(response.status === 400, `expected 400, received ${response.status}`);
    assert(body.error?.code === 'VALIDATION_ERROR', 'unexpected validation error code');
  });

  await check('metrics endpoint is token protected', async () => {
    const anonymous = await request(`${options.api}/v1/metrics`);

    if (options.metricsToken) {
      assert(anonymous.status === 401, `expected 401 without token, received ${anonymous.status}`);
      const scrape = await request(`${options.api}/v1/metrics`, {
        headers: { authorization: `Bearer ${options.metricsToken}` },
      });
      const body = await scrape.text();

      assert(scrape.status === 200, `expected 200 with token, received ${scrape.status}`);
      assert(
        scrape.headers.get('content-type')?.includes('text/plain'),
        'unexpected metrics content type',
      );
      assert(body.includes('linkforge_http_requests_total'), 'request counter is missing');
      assert(body.includes('linkforge_build_info'), 'build info is missing');
    } else {
      assert(
        anonymous.status === 404 || anonymous.status === 401,
        `metrics should be disabled or protected, received ${anonymous.status}`,
      );
    }
  });

  if (!options.skipWeb) {
    const legalPages = [
      ['/privacy', 'Privacy Policy'],
      ['/terms', 'Terms of Service'],
      ['/acceptable-use', 'Acceptable Use Policy'],
      ['/report-abuse', 'Report abuse'],
    ];

    for (const [path, heading] of legalPages) {
      await check(`web page ${path} is published`, async () => {
        const response = await request(`${options.web}${path}`, {}, 60000);
        const body = await response.text();

        assert(response.status === 200, `expected 200, received ${response.status}`);
        assert(body.includes(heading), `expected heading "${heading}" in page HTML`);
        assert(body.includes('LinkForge'), 'page does not include LinkForge branding');
      });
    }
  }

  const passed = checks.every((result) => result.passed);

  console.log(
    JSON.stringify(
      {
        event: 'security_smoke.completed',
        api: options.api,
        web: options.skipWeb ? null : options.web,
        passed,
        checks,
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
      event: 'security_smoke.failed',
      error: error instanceof Error ? error.message : 'unknown error',
    }),
  );
  process.exitCode = 1;
});
