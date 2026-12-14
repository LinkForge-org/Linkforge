import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthenticatedRequest, WorkspaceContext } from '../auth/auth.types';

export const CurrentWorkspace = createParamDecorator(
  (_data: unknown, context: ExecutionContext): WorkspaceContext => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    if (!request.workspaceContext) {
      throw new Error('CurrentWorkspace used without WorkspaceAccessGuard');
    }

    return request.workspaceContext;
  },
);
