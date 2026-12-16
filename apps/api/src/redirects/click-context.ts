const BOT_USER_AGENT_PATTERN =
  /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|headlesschrome|phantomjs|python-requests|curl\/|wget\/|go-http-client|okhttp|axios\//i;

export function extractReferrerHost(referrer: string | null | undefined): string | null {
  if (!referrer) {
    return null;
  }

  try {
    const url = new URL(referrer);

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }

    const hostname = url.hostname.toLowerCase();

    return hostname.length > 0 && hostname.length <= 253 ? hostname : null;
  } catch {
    return null;
  }
}

export function isLikelyBot(userAgent: string | null | undefined): boolean {
  return userAgent ? BOT_USER_AGENT_PATTERN.test(userAgent) : false;
}
