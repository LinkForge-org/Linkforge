import type { WorkspaceRole } from '@linkforge/shared';
import type { RequestWithId } from '../common/request-id.middleware';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  isPlatformAdmin: boolean;
}

export interface AuthContext {
  user: AuthenticatedUser;
  sessionId: string;
}

export interface WorkspaceContext {
  workspaceId: string;
  role: WorkspaceRole;
}

export interface AuthenticatedRequest extends RequestWithId {
  authContext?: AuthContext;
  workspaceContext?: WorkspaceContext;
}
