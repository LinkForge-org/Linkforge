import { describe, expect, it, jest } from '@jest/globals';
import type { NextFunction, Request, Response } from 'express';
import { securityHeadersMiddleware } from './security-headers.middleware';

function run(path: string) {
  const headers = new Map<string, string>();
  const request = { path } as Request;
  const response = {
    setHeader: (name: string, value: string) => {
      headers.set(name.toLowerCase(), value);
    },
  } as unknown as Response;
  const next = jest.fn();

  securityHeadersMiddleware(request, response, next as unknown as NextFunction);

  return { headers, next };
}

describe('securityHeadersMiddleware', () => {
  it('sets baseline security headers on API responses', () => {
    const { headers, next } = run('/v1/workspaces');

    expect(next).toHaveBeenCalledTimes(1);
    expect(headers.get('x-content-type-options')).toBe('nosniff');
    expect(headers.get('x-frame-options')).toBe('DENY');
    expect(headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(headers.get('cross-origin-opener-policy')).toBe('same-origin');
    expect(headers.get('strict-transport-security')).toContain('max-age=31536000');
    expect(headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(headers.get('content-security-policy')).not.toContain('unsafe-inline');
  });

  it('uses a documentation-compatible content security policy for Swagger', () => {
    const { headers } = run('/docs');

    expect(headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(headers.get('content-security-policy')).toContain("'unsafe-inline'");
  });
});
