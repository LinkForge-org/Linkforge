import { SHORT_CODE_PATTERN, isReservedShortCode } from '@linkforge/shared';

export function normalizeRedirectHost(hostHeader: string | undefined): string | null {
  if (!hostHeader) {
    return null;
  }

  const value = hostHeader.trim();

  if (!value) {
    return null;
  }

  try {
    const parsed = new URL(`http://${value}`);

    if (
      parsed.username ||
      parsed.password ||
      parsed.pathname !== '/' ||
      parsed.search ||
      parsed.hash
    ) {
      return null;
    }

    const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');

    if (!hostname || hostname.length > 253) {
      return null;
    }

    return hostname;
  } catch {
    return null;
  }
}

export function isRedirectableShortCode(value: string): boolean {
  return SHORT_CODE_PATTERN.test(value) && !isReservedShortCode(value);
}
