import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from '@jest/globals';
import type { WorkspaceRole } from '@linkforge/shared';
import type { DatabaseService } from '../database/database.service';
import { WorkspaceAccessService } from './workspace-access.service';

const service = new WorkspaceAccessService({} as DatabaseService);
const workspaceId = '11111111-1111-4111-8111-111111111111';

describe('WorkspaceAccessService.assertPermission', () => {
  it.each<[WorkspaceRole, string, boolean]>([
    ['owner', 'workspace:delete', true],
    ['owner', 'billing:manage', true],
    ['admin', 'workspace:update', true],
    ['admin', 'workspace:delete', false],
    ['admin', 'billing:manage', false],
    ['editor', 'links:create', true],
    ['editor', 'members:read', false],
    ['viewer', 'workspace:read', true],
    ['viewer', 'links:create', false],
  ])('%s %s => %s', (role, permission, allowed) => {
    const result = () => service.assertPermission({ workspaceId, role }, permission as never);

    if (allowed) {
      expect(result).not.toThrow();
    } else {
      expect(result).toThrow(ForbiddenException);
    }
  });

  it('returns structured forbidden details', () => {
    try {
      service.assertPermission({ workspaceId, role: 'viewer' }, 'links:create');
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenException);
      expect((error as ForbiddenException).getResponse()).toMatchObject({
        code: 'WORKSPACE_FORBIDDEN',
        details: {
          role: 'viewer',
          requiredPermission: 'links:create',
        },
      });
    }
  });
});
