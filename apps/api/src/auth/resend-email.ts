export const RESEND_EMAILS_ENDPOINT = 'https://api.resend.com/emails';

export interface ResendEmailTransportConfig {
  apiKey: string;
  from: string;
  replyTo?: string;
  timeoutMs: number;
}

export interface ResendEmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface ResendEmailResult {
  messageId: string | null;
}

export type ResendEmailErrorCode = 'timeout' | 'network_error' | 'http_error';

export class ResendEmailError extends Error {
  readonly code: ResendEmailErrorCode;
  readonly statusCode?: number;
  readonly providerCode?: string;

  constructor(
    message: string,
    code: ResendEmailErrorCode,
    statusCode?: number,
    providerCode?: string,
  ) {
    super(message);
    this.name = 'ResendEmailError';
    this.code = code;
    this.statusCode = statusCode;
    this.providerCode = providerCode;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function extractProviderCode(payload: unknown): string | undefined {
  if (!isRecord(payload) || typeof payload.name !== 'string') {
    return undefined;
  }

  const code = payload.name.trim();

  return /^[A-Za-z0-9_.-]{1,64}$/.test(code) ? code : undefined;
}

function extractMessageId(payload: unknown): string | null {
  if (!isRecord(payload) || typeof payload.id !== 'string') {
    return null;
  }

  return /^[A-Za-z0-9_-]{1,128}$/.test(payload.id) ? payload.id : null;
}

export async function sendResendEmail(
  config: ResendEmailTransportConfig,
  message: ResendEmailMessage,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<ResendEmailResult> {
  const body: Record<string, unknown> = {
    from: config.from,
    to: [message.to],
    subject: message.subject,
    html: message.html,
    text: message.text,
  };

  if (config.replyTo) {
    body.reply_to = config.replyTo;
  }

  let response: Response;

  try {
    response = await fetchImpl(RESEND_EMAILS_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new ResendEmailError('Resend email delivery timed out', 'timeout');
    }

    throw new ResendEmailError(
      'Resend email delivery failed because of a network error',
      'network_error',
    );
  }

  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    const providerCode = extractProviderCode(payload);
    const suffix = providerCode ? `: ${providerCode}` : '';

    throw new ResendEmailError(
      `Resend email delivery failed (HTTP ${response.status}${suffix})`,
      'http_error',
      response.status,
      providerCode,
    );
  }

  const payload: unknown = await response.json().catch(() => null);

  return { messageId: extractMessageId(payload) };
}
