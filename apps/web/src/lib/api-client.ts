import {
  accountSchema,
  apiErrorEnvelopeSchema,
  apiResponseSchema,
  deleteLinkResultSchema,
  linkListPageSchema,
  linkSummarySchema,
  workspaceDetailSchema,
  workspaceSummarySchema,
  type Account,
  type CreateLinkInput,
  type DeleteLinkResult,
  type LinkListPage,
  type LinkListStateContract,
  type LinkSummary,
  type UpdateLinkInput,
  type UpdateWorkspaceInput,
  type WorkspaceDetail,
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

async function apiRequest<T>(
  path: string,
  schema: ZodType<T>,
  init: RequestInit = {},
): Promise<T> {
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

export function createLink(
  workspaceId: string,
  input: CreateLinkInput,
): Promise<LinkSummary> {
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

export function deleteLink(
  workspaceId: string,
  linkId: string,
): Promise<DeleteLinkResult> {
  return apiRequest(
    `/workspaces/${workspaceId}/links/${linkId}`,
    deleteLinkResultSchema,
    { method: 'DELETE' },
  );
}
