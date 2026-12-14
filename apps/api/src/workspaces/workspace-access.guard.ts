import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { z } from 'zod';
import type { WorkspacePermission } from '@linkforge/shared';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { WorkspaceAccessService } from './workspace-access.service';
import { WORKSPACE_PERMISSION_KEY } from './workspace-permission.decorator';

const workspaceIdSchema = z.uuid();

@Injectable()
export class WorkspaceAccessGuard implements CanActivate {
  constructor(
    private readonly access: WorkspaceAccessService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    if (!request.authContext) {
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Sign in to continue',
      });
    }

    const rawWorkspaceId = request.params.workspaceId;

    if (
      typeof rawWorkspaceId !== 'string' ||
      !workspaceIdSchema.safeParse(rawWorkspaceId).success
    ) {
      throw new BadRequestException({
        code: 'INVALID_WORKSPACE_ID',
        message: 'A valid workspace ID is required',
      });
    }

    const workspaceContext = await this.access.getWorkspaceContext(
      request.authContext.user.id,
      rawWorkspaceId,
    );
    const requiredPermission =
      this.reflector.getAllAndOverride<WorkspacePermission>(WORKSPACE_PERMISSION_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? 'workspace:read';

    this.access.assertPermission(workspaceContext, requiredPermission);
    request.workspaceContext = workspaceContext;

    return true;
  }
}
