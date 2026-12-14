import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import type { AuthenticatedRequest } from './auth.types';
import { SessionGuard } from './session.guard';
import type { AuthService } from './auth.service';

function httpContext(request: AuthenticatedRequest): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

function sessionFixture(emailVerified: boolean) {
  return {
    session: {
      id: 'session-1',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      userId: 'user-1',
      expiresAt: new Date('2026-01-08T00:00:00.000Z'),
      token: 'session-token',
      ipAddress: null,
      userAgent: null,
    },
    user: {
      id: 'user-1',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      name: emailVerified ? 'Verified' : 'Unverified',
      email: emailVerified ? 'verified@example.com' : 'unverified@example.com',
      emailVerified,
      image: null,
    },
  };
}

describe('SessionGuard', () => {
  const getSession = jest.fn<AuthService['getSession']>();

  function createGuard() {
    return new SessionGuard({ getSession } as unknown as AuthService);
  }

  it('rejects requests without a session', async () => {
    getSession.mockResolvedValue(null);

    await expect(
      createGuard().canActivate(httpContext({} as AuthenticatedRequest)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects unverified sessions', async () => {
    getSession.mockResolvedValue(sessionFixture(false));

    await expect(
      createGuard().canActivate(httpContext({} as AuthenticatedRequest)),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('attaches a verified session to the request', async () => {
    getSession.mockResolvedValue(sessionFixture(true));
    const request = {} as AuthenticatedRequest;

    await expect(createGuard().canActivate(httpContext(request))).resolves.toBe(true);
    expect(request.authContext).toEqual({
      sessionId: 'session-1',
      user: {
        id: 'user-1',
        name: 'Verified',
        email: 'verified@example.com',
        emailVerified: true,
        image: null,
      },
    });
  });
});
