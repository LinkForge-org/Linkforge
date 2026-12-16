'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { AnalyticsRangeDays } from '@linkforge/contracts';
import { getLinkAnalytics, getWorkspaceAnalytics } from '@/lib/api-client';

export function workspaceAnalyticsQueryKey(
  workspaceId: string | undefined,
  days: AnalyticsRangeDays,
) {
  return ['workspaces', workspaceId ?? 'none', 'analytics', days] as const;
}

export function linkAnalyticsQueryKey(
  workspaceId: string | undefined,
  linkId: string | undefined,
  days: AnalyticsRangeDays,
) {
  return [
    'workspaces',
    workspaceId ?? 'none',
    'links',
    linkId ?? 'none',
    'analytics',
    days,
  ] as const;
}

export function useWorkspaceAnalytics(workspaceId: string | undefined, days: AnalyticsRangeDays) {
  return useQuery({
    queryKey: workspaceAnalyticsQueryKey(workspaceId, days),
    queryFn: () => getWorkspaceAnalytics(workspaceId as string, days),
    enabled: Boolean(workspaceId),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useLinkAnalytics(
  workspaceId: string | undefined,
  linkId: string | undefined,
  days: AnalyticsRangeDays,
) {
  return useQuery({
    queryKey: linkAnalyticsQueryKey(workspaceId, linkId, days),
    queryFn: () => getLinkAnalytics(workspaceId as string, linkId as string, days),
    enabled: Boolean(workspaceId && linkId),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}
