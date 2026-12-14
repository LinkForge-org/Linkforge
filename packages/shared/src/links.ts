export const LINK_STATUSES = ['active', 'paused', 'disabled'] as const;

export type LinkStatus = (typeof LINK_STATUSES)[number];

export const LINK_LIST_STATES = ['all', 'active', 'paused', 'disabled', 'expired'] as const;

export type LinkListState = (typeof LINK_LIST_STATES)[number];

export const SHORT_CODE_PATTERN = /^[A-Za-z0-9_-]{3,64}$/;

export const RESERVED_SHORT_CODES: ReadonlySet<string> = new Set([
  '_next',
  'about',
  'admin',
  'analytics',
  'api',
  'assets',
  'auth',
  'blog',
  'dashboard',
  'docs',
  'domains',
  'favicon.ico',
  'forgot-password',
  'health',
  'links',
  'login',
  'logout',
  'pricing',
  'privacy',
  'r',
  'register',
  'reset-password',
  'robots.txt',
  'settings',
  'sign-in',
  'sign-up',
  'sitemap.xml',
  'static',
  'terms',
  'verify-email',
  'workspaces',
]);

export function isReservedShortCode(value: string): boolean {
  return RESERVED_SHORT_CODES.has(value.toLowerCase());
}

export function isHttpUrl(value: string): boolean {
  if (!value || /\s/.test(value)) {
    return false;
  }

  try {
    const url = new URL(value);

    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.hostname.length > 0 &&
      url.username === '' &&
      url.password === ''
    );
  } catch {
    return false;
  }
}
