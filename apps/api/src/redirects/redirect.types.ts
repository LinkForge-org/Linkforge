import type { LinkStatus } from '@linkforge/shared';

export interface RedirectRecord {
  id: string;
  destinationUrl: string;
  status: LinkStatus;
  expiresAt: Date | null;
  maxClicks: number | null;
  passwordProtected: boolean;
}

export interface CachedRedirect {
  linkId: string;
  destinationUrl: string;
  status: LinkStatus;
  expiresAt: string | null;
  maxClicks: number | null;
  passwordProtected: boolean;
}

export interface RedirectTarget {
  url: string;
  statusCode: number;
}
