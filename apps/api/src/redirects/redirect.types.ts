import type { LinkStatus } from '@linkforge/shared';

export interface RedirectRecord {
  id: string;
  workspaceId: string;
  destinationUrl: string;
  status: LinkStatus;
  expiresAt: Date | null;
  maxClicks: number | null;
  passwordProtected: boolean;
  trackAnalytics: boolean;
}

export interface CachedRedirect {
  linkId: string;
  workspaceId: string;
  destinationUrl: string;
  status: LinkStatus;
  expiresAt: string | null;
  maxClicks: number | null;
  passwordProtected: boolean;
  trackAnalytics: boolean;
}

export interface RedirectRequestContext {
  referrer?: string | null;
  userAgent?: string | null;
}

export interface RedirectTarget {
  url: string;
  statusCode: number;
}
