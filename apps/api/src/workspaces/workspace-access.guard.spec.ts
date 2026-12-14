import { BadRequestException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { WorkspaceAccessGuard } from './workspace-access.guard';
import type { WorkspaceAccessService } from './workspace-access.service';

const workspaceId = '11111111-1111-4111-8111-111111111111';

function httpContext(request: AuthenticatedRequest): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
    getHandler: () => undefined,
    getClass: () => undefined,
  } as unknown as ExecutionContext;
}

describe('WorkspaceAccessGuard', () => {
  const getWorkspaceContext = jest.fn<WorkspaceAccessService['getWorkspaceContext']>();
  const assertPermission = jest.fn<WorkspaceAccessService['assertPermission']>();
  const getAllAndOverride = jest.fn<(metadataKey: unknown, targets: unknown[]) => unknown>();

  function createGuard() {
    return new WorkspaceAccessGuard(
      { getWorkspaceContext, assertPermission } as unknown as WorkspaceAccessService,
      { getAllAndOverride } as unknown as Reflector,
    );
  }

  beforeEach(() => {
    getWorkspaceContext.mockReset();
    assertPermission.mockReset();
    getAllAndOverride.mockReset();
  });

  it('requires an authenticated request', async () => {
    await expect(
      createGuard().canActivate(httpContext({ params: { workspaceId } } as never)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects malformed workspace IDs', async () => {
    const request = {
      authContext: { user: { id: 'user-1' }, sessionId: 'session-1' },
      params: { workspaceId: 'not-a-uuid' },
    } as never;

    await expect(createGuard().canActivate(httpContext(request))).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('enforces the required permission and attaches the workspace context', async () => {
    const context = { workspaceId, role: 'viewer' as const };
    const request = {
      authContext: { user: { id: 'user-1' }, sessionId: 'session-1' },
      params: { workspaceId },
    } as unknown as AuthenticatedRequest;

    getWorkspaceContext.mockResolvedValue(context);
    getAllAndOverride.mockReturnValue('workspace:read');

    await expect(createGuard().canActivate(httpContext(request))).resolves.toBe(true);
    expect(getWorkspaceContext).toHaveBeenCalledWith('user-1', workspaceId);
    expect(assertPermission).toHaveBeenCalledWith(context, 'workspace:read');
    expect(request.workspaceContext).toEqual(context);
  });
});
