import {
  abuseReportListPageSchema,
  abuseReportReceiptSchema,
  abuseReportSchema,
  acceptWorkspaceInvitationResultSchema,
  accountSchema,
  apiErrorEnvelopeSchema,
  apiResponseSchema,
  auditLogListPageSchema,
  deleteLinkResultSchema,
  linkAnalyticsSchema,
  linkListPageSchema,
  linkSummarySchema,
  workspaceAnalyticsSchema,
  workspaceDetailSchema,
  workspaceInvitationCreatedSchema,
  workspaceInvitationPreviewSchema,
  workspaceInvitationRevocationResultSchema,
  workspaceInvitationSchema,
  workspaceMemberRemovalResultSchema,
  workspaceMemberSchema,
  workspaceSummarySchema,
  type AbuseReport,
  type AbuseReportListPage,
  type AbuseReportReceipt,
  type AbuseReportStatus,
  type AcceptWorkspaceInvitationResult,
  type Account,
  type AnalyticsRangeDays,
  type AuditLogListPage,
  type CreateAbuseReportInput,
  type CreateLinkInput,
  type CreateWorkspaceInvitationInput,
  type DeleteLinkResult,
  type LinkAnalytics,
  type LinkListPage,
  type LinkListStateContract,
  type LinkSummary,
  type UpdateAbuseReportInput,
  type UpdateLinkInput,
  type UpdateWorkspaceInput,
  type UpdateWorkspaceMemberInput,
  type WorkspaceAnalytics,
  type WorkspaceDetail,
  type WorkspaceInvitation,
  type WorkspaceInvitationCreated,
  type WorkspaceInvitationPreview,
  type WorkspaceInvitationRevocationResult,
  type WorkspaceMember,
  type WorkspaceMemberRemovalResult,
  type WorkspaceSummary,
} from '@linkforge/contracts';
import { z, type ZodType } from 'zod';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly requestId?: string;
  readonly details?: unknown;

  constructor(options: {
    code: string;
    message: string;
    status: number;
    requestId?: string;
    details?: unknown;
  }) {
    super(options.message);
    this.name = 'ApiClientError';
    this.code = options.code;
    this.status = options.status;
    this.requestId = options.requestId;
    this.details = options.details;
  }
}

async function apiEnvelopeRequest<T>(
  path: string,
  schema: ZodType<T>,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);

  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;

  try {
    response = await fetch(`${API_URL}/v1${path}`, {
      ...init,
      headers,
      credentials: 'include',
      cache: 'no-store',
    });
  } catch {
    throw new ApiClientError({
      code: 'NETWORK_ERROR',
      message: 'The LinkForge API is unavailable. Check that it is running and try again.',
      status: 0,
    });
  }

  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const parsedError = apiErrorEnvelopeSchema.safeParse(payload);

    if (parsedError.success) {
      throw new ApiClientError({
        code: parsedError.data.error.code,
        message: parsedError.data.error.message,
        status: response.status,
        requestId: parsedError.data.error.requestId,
        details: parsedError.data.error.details,
      });
    }

    throw new ApiClientError({
      code: 'REQUEST_FAILED',
      message: 'The request could not be completed',
      status: response.status,
    });
  }

  return schema.parse(payload);
}

async function apiRequest<T>(path: string, schema: ZodType<T>, init: RequestInit = {}): Promise<T> {
  return (await apiEnvelopeRequest(path, apiResponseSchema(schema), init)).data;
}

export function getAccount(): Promise<Account> {
  return apiRequest('/me', accountSchema);
}

export function getWorkspaces(): Promise<WorkspaceSummary[]> {
  return apiRequest('/workspaces', z.array(workspaceSummarySchema));
}

export function getWorkspace(workspaceId: string): Promise<WorkspaceDetail> {
  return apiRequest(`/workspaces/${workspaceId}`, workspaceDetailSchema);
}

export function updateWorkspace(
  workspaceId: string,
  input: UpdateWorkspaceInput,
): Promise<WorkspaceSummary> {
  return apiRequest(`/workspaces/${workspaceId}`, workspaceSummarySchema, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function getWorkspaceMembers(workspaceId: string): Promise<WorkspaceMember[]> {
  return apiRequest(`/workspaces/${workspaceId}/members`, z.array(workspaceMemberSchema));
}

export function getWorkspaceInvitations(workspaceId: string): Promise<WorkspaceInvitation[]> {
  return apiRequest(`/workspaces/${workspaceId}/invitations`, z.array(workspaceInvitationSchema));
}

export function createWorkspaceInvitation(
  workspaceId: string,
  input: CreateWorkspaceInvitationInput,
): Promise<WorkspaceInvitationCreated> {
  return apiRequest(`/workspaces/${workspaceId}/invitations`, workspaceInvitationCreatedSchema, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function revokeWorkspaceInvitation(
  workspaceId: string,
  invitationId: string,
): Promise<WorkspaceInvitationRevocationResult> {
  return apiRequest(
    `/workspaces/${workspaceId}/invitations/${invitationId}`,
    workspaceInvitationRevocationResultSchema,
    {
      method: 'DELETE',
    },
  );
}

export function updateWorkspaceMember(
  workspaceId: string,
  userId: string,
  input: UpdateWorkspaceMemberInput,
): Promise<WorkspaceMember> {
  return apiRequest(
    `/workspaces/${workspaceId}/members/${encodeURIComponent(userId)}`,
    workspaceMemberSchema,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  );
}

export function removeWorkspaceMember(
  workspaceId: string,
  userId: string,
): Promise<WorkspaceMemberRemovalResult> {
  return apiRequest(
    `/workspaces/${workspaceId}/members/${encodeURIComponent(userId)}`,
    workspaceMemberRemovalResultSchema,
    {
      method: 'DELETE',
    },
  );
}

export function getWorkspaceInvitationPreview(token: string): Promise<WorkspaceInvitationPreview> {
  return apiRequest(`/invitations/${encodeURIComponent(token)}`, workspaceInvitationPreviewSchema);
}

export function acceptWorkspaceInvitation(token: string): Promise<AcceptWorkspaceInvitationResult> {
  return apiRequest(
    `/invitations/${encodeURIComponent(token)}/accept`,
    acceptWorkspaceInvitationResultSchema,
    {
      method: 'POST',
    },
  );
}

export interface LinkListFilters {
  search?: string;
  state?: LinkListStateContract;
  cursor?: string;
  limit?: number;
}

export function getLinks(
  workspaceId: string,
  filters: LinkListFilters = {},
): Promise<LinkListPage> {
  const params = new URLSearchParams({ limit: String(filters.limit ?? 20) });

  if (filters.search) {
    params.set('search', filters.search);
  }

  if (filters.state && filters.state !== 'all') {
    params.set('state', filters.state);
  }

  if (filters.cursor) {
    params.set('cursor', filters.cursor);
  }

  return apiEnvelopeRequest(
    `/workspaces/${workspaceId}/links?${params.toString()}`,
    linkListPageSchema,
  );
}

export function createLink(workspaceId: string, input: CreateLinkInput): Promise<LinkSummary> {
  return apiRequest(`/workspaces/${workspaceId}/links`, linkSummarySchema, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function getLink(workspaceId: string, linkId: string): Promise<LinkSummary> {
  return apiRequest(`/workspaces/${workspaceId}/links/${linkId}`, linkSummarySchema);
}

export function updateLink(
  workspaceId: string,
  linkId: string,
  input: UpdateLinkInput,
): Promise<LinkSummary> {
  return apiRequest(`/workspaces/${workspaceId}/links/${linkId}`, linkSummarySchema, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteLink(workspaceId: string, linkId: string): Promise<DeleteLinkResult> {
  return apiRequest(`/workspaces/${workspaceId}/links/${linkId}`, deleteLinkResultSchema, {
    method: 'DELETE',
  });
}

export function getWorkspaceAnalytics(
  workspaceId: string,
  days: AnalyticsRangeDays,
): Promise<WorkspaceAnalytics> {
  return apiRequest(`/workspaces/${workspaceId}/analytics?days=${days}`, workspaceAnalyticsSchema);
}

export function getLinkAnalytics(
  workspaceId: string,
  linkId: string,
  days: AnalyticsRangeDays,
): Promise<LinkAnalytics> {
  return apiRequest(
    `/workspaces/${workspaceId}/analytics/links/${linkId}?days=${days}`,
    linkAnalyticsSchema,
  );
}

export function submitAbuseReport(input: CreateAbuseReportInput): Promise<AbuseReportReceipt> {
  return apiRequest('/abuse-reports', abuseReportReceiptSchema, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export interface AbuseReportListFilters {
  status?: AbuseReportStatus;
  cursor?: string;
  limit?: number;
}

export function getAbuseReports(
  filters: AbuseReportListFilters = {},
): Promise<AbuseReportListPage> {
  const params = new URLSearchParams({ limit: String(filters.limit ?? 25) });

  if (filters.status) {
    params.set('status', filters.status);
  }

  if (filters.cursor) {
    params.set('cursor', filters.cursor);
  }

  return apiEnvelopeRequest(`/admin/abuse-reports?${params.toString()}`, abuseReportListPageSchema);
}

export function updateAbuseReport(
  reportId: string,
  input: UpdateAbuseReportInput,
): Promise<AbuseReport> {
  return apiRequest(`/admin/abuse-reports/${reportId}`, abuseReportSchema, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export interface AuditLogListFilters {
  action?: string;
  cursor?: string;
  limit?: number;
}

export function getAuditLogs(
  workspaceId: string,
  filters: AuditLogListFilters = {},
): Promise<AuditLogListPage> {
  const params = new URLSearchParams({ limit: String(filters.limit ?? 25) });

  if (filters.action) {
    params.set('action', filters.action);
  }

  if (filters.cursor) {
    params.set('cursor', filters.cursor);
  }

  return apiEnvelopeRequest(
    `/workspaces/${workspaceId}/audit-logs?${params.toString()}`,
    auditLogListPageSchema,
  );
}
