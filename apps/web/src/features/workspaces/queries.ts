'use client';

import { useQuery } from '@tanstack/react-query';
import { getAccount, getWorkspace, getWorkspaces } from '@/lib/api-client';

export const accountQueryKey = ['account'] as const;
export const workspacesQueryKey = ['workspaces'] as const;

export function useAccount(enabled = true) {
  return useQuery({
    queryKey: accountQueryKey,
    queryFn: getAccount,
    enabled,
  });
}

export function useWorkspaces(enabled = true) {
  return useQuery({
    queryKey: workspacesQueryKey,
    queryFn: getWorkspaces,
    enabled,
  });
}

export function useWorkspace(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ['workspace', workspaceId],
    queryFn: () => getWorkspace(workspaceId as string),
    enabled: Boolean(workspaceId),
  });
}

export function useActiveWorkspace() {
  const query = useWorkspaces();

  return {
    ...query,
    workspace: query.data?.[0],
  };
}
