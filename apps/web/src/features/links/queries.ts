'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateLinkInput, UpdateLinkInput } from '@linkforge/contracts';
import {
  createLink,
  deleteLink,
  getLink,
  getLinks,
  updateLink,
  type LinkListFilters,
} from '@/lib/api-client';

export function linksQueryKey(workspaceId: string, filters: LinkListFilters = {}) {
  return ['workspaces', workspaceId, 'links', filters] as const;
}

export function linkQueryKey(workspaceId: string, linkId: string) {
  return ['workspaces', workspaceId, 'links', linkId] as const;
}

export function useLinks(
  workspaceId: string | undefined,
  filters: LinkListFilters = {},
) {
  return useQuery({
    queryKey: linksQueryKey(workspaceId ?? 'none', filters),
    queryFn: () => getLinks(workspaceId as string, filters),
    enabled: Boolean(workspaceId),
  });
}

export function useLink(workspaceId: string | undefined, linkId: string | undefined) {
  return useQuery({
    queryKey: linkQueryKey(workspaceId ?? 'none', linkId ?? 'none'),
    queryFn: () => getLink(workspaceId as string, linkId as string),
    enabled: Boolean(workspaceId && linkId),
  });
}

export function useCreateLink(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateLinkInput) => createLink(workspaceId as string, input),
    onSuccess: (link) => {
      queryClient.setQueryData(linkQueryKey(link.workspaceId, link.id), link);
      void queryClient.invalidateQueries({
        queryKey: ['workspaces', link.workspaceId, 'links'],
      });
    },
  });
}

export function useUpdateLink(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ linkId, input }: { linkId: string; input: UpdateLinkInput }) =>
      updateLink(workspaceId as string, linkId, input),
    onSuccess: (link) => {
      queryClient.setQueryData(linkQueryKey(link.workspaceId, link.id), link);
      void queryClient.invalidateQueries({
        queryKey: ['workspaces', link.workspaceId, 'links'],
      });
    },
  });
}

export function useDeleteLink(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (linkId: string) => deleteLink(workspaceId as string, linkId),
    onSuccess: (result) => {
      queryClient.removeQueries({
        queryKey: linkQueryKey(workspaceId ?? 'none', result.id),
      });
      void queryClient.invalidateQueries({
        queryKey: ['workspaces', workspaceId ?? 'none', 'links'],
      });
    },
  });
}
