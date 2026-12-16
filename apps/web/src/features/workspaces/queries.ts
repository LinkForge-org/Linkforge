'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateWorkspaceInvitationInput,
  UpdateWorkspaceMemberInput,
  WorkspaceMember,
} from '@linkforge/contracts';
import { useEffect, useSyncExternalStore } from 'react';
import {
  acceptWorkspaceInvitation,
  createWorkspaceInvitation,
  getAccount,
  getWorkspace,
  getWorkspaceInvitationPreview,
  getWorkspaceInvitations,
  getWorkspaceMembers,
  getWorkspaces,
  removeWorkspaceMember,
  revokeWorkspaceInvitation,
  updateWorkspaceMember,
} from '@/lib/api-client';
import {
  getActiveWorkspaceIdSnapshot,
  setActiveWorkspaceId,
  subscribeActiveWorkspaceId,
} from './active-workspace-store';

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

export function useSelectedWorkspaceId(): string | null {
  return useSyncExternalStore(subscribeActiveWorkspaceId, getActiveWorkspaceIdSnapshot, () => null);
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
  const selectedId = useSelectedWorkspaceId();
  const workspace = query.data?.find((item) => item.id === selectedId) ?? query.data?.[0];

  useEffect(() => {
    if (workspace && workspace.id !== selectedId) {
      setActiveWorkspaceId(workspace.id);
    }
  }, [selectedId, workspace]);

  return {
    ...query,
    workspace,
  };
}

export function workspaceMembersQueryKey(workspaceId: string) {
  return ['workspaces', workspaceId, 'members'] as const;
}

export function workspaceInvitationsQueryKey(workspaceId: string) {
  return ['workspaces', workspaceId, 'invitations'] as const;
}

export function invitationPreviewQueryKey(token: string) {
  return ['invitation-preview', token] as const;
}

export function useWorkspaceMembers(workspaceId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: workspaceMembersQueryKey(workspaceId ?? 'none'),
    queryFn: () => getWorkspaceMembers(workspaceId as string),
    enabled: Boolean(workspaceId) && enabled,
  });
}

export function useWorkspaceInvitations(workspaceId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: workspaceInvitationsQueryKey(workspaceId ?? 'none'),
    queryFn: () => getWorkspaceInvitations(workspaceId as string),
    enabled: Boolean(workspaceId) && enabled,
  });
}

export function useInvitationPreview(token: string | undefined) {
  return useQuery({
    queryKey: invitationPreviewQueryKey(token ?? 'none'),
    queryFn: () => getWorkspaceInvitationPreview(token as string),
    enabled: Boolean(token),
    retry: false,
  });
}

export function useCreateWorkspaceInvitation(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateWorkspaceInvitationInput) =>
      createWorkspaceInvitation(workspaceId as string, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: workspaceInvitationsQueryKey(workspaceId ?? 'none'),
      });
    },
  });
}

export function useRevokeWorkspaceInvitation(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invitationId: string) =>
      revokeWorkspaceInvitation(workspaceId as string, invitationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: workspaceInvitationsQueryKey(workspaceId ?? 'none'),
      });
    },
  });
}

export function useUpdateWorkspaceMember(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ userId, input }: { userId: string; input: UpdateWorkspaceMemberInput }) =>
      updateWorkspaceMember(workspaceId as string, userId, input),
    onSuccess: (member) => {
      queryClient.setQueryData<WorkspaceMember[]>(
        workspaceMembersQueryKey(workspaceId ?? 'none'),
        (current) => current?.map((item) => (item.userId === member.userId ? member : item)),
      );
      void queryClient.invalidateQueries({
        queryKey: workspaceMembersQueryKey(workspaceId ?? 'none'),
      });
      void queryClient.invalidateQueries({ queryKey: ['workspace', workspaceId] });
    },
  });
}

export function useRemoveWorkspaceMember(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) => removeWorkspaceMember(workspaceId as string, userId),
    onSuccess: (result) => {
      queryClient.setQueryData<WorkspaceMember[]>(
        workspaceMembersQueryKey(workspaceId ?? 'none'),
        (current) => current?.filter((item) => item.userId !== result.userId),
      );
      void queryClient.invalidateQueries({
        queryKey: workspaceMembersQueryKey(workspaceId ?? 'none'),
      });
      void queryClient.invalidateQueries({ queryKey: ['workspace', workspaceId] });
    },
  });
}

export function useAcceptWorkspaceInvitation(token: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => acceptWorkspaceInvitation(token),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: workspacesQueryKey });
      void queryClient.invalidateQueries({ queryKey: ['workspace'] });
      void queryClient.invalidateQueries({ queryKey: invitationPreviewQueryKey(token) });
    },
  });
}
