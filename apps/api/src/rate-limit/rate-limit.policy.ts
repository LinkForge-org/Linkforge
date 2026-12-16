export type ExpressRateLimitPolicy = 'auth' | 'api' | 'redirect' | 'abuse';
export type RateLimitPolicy = ExpressRateLimitPolicy | 'linkCreate' | 'memberInvite';

export interface RateLimitDecision {
  policy: RateLimitPolicy;
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtSeconds: number;
  retryAfterSeconds: number;
  enabled: boolean;
}

const REDIRECT_PATH = /^\/r\/[^/]+$/;

function normalizePath(path: string): string {
  if (path.length <= 1) {
    return path;
  }

  return path.replace(/\/+$/, '');
}

export function resolveRateLimitPolicy(
  method: string,
  path: string,
): ExpressRateLimitPolicy | null {
  const upperMethod = method.toUpperCase();

  if (upperMethod === 'OPTIONS') {
    return null;
  }

  const pathname = normalizePath(path);

  if (pathname === '/api/auth' || pathname.startsWith('/api/auth/')) {
    return 'auth';
  }

  if (upperMethod === 'POST' && pathname === '/v1/abuse-reports') {
    return 'abuse';
  }

  if ((upperMethod === 'GET' || upperMethod === 'HEAD') && REDIRECT_PATH.test(pathname)) {
    return 'redirect';
  }

  if (
    pathname === '/v1/health' ||
    pathname.startsWith('/v1/health/') ||
    pathname === '/v1/metrics'
  ) {
    return null;
  }

  if (pathname === '/v1' || pathname.startsWith('/v1/')) {
    return 'api';
  }

  return null;
}
