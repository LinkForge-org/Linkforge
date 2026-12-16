import { describe, expect, it, jest } from '@jest/globals';
import {
  RESEND_EMAILS_ENDPOINT,
  ResendEmailError,
  sendResendEmail,
  type ResendEmailMessage,
  type ResendEmailTransportConfig,
} from './resend-email';

const config: ResendEmailTransportConfig = {
  apiKey: 're_test_secret_key_1234567890',
  from: 'LinkForge <no-reply@example.com>',
  replyTo: 'support@example.com',
  timeoutMs: 5000,
};

const message: ResendEmailMessage = {
  to: 'user@example.com',
  subject: 'Verify your LinkForge email',
  html: '<p>Hello</p>',
  text: 'Hello',
};

function responseWithJson(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }

  throw new Error('Expected promise to reject');
}

describe('sendResendEmail', () => {
  it('posts the message to the Resend API with authentication and optional reply-to', async () => {
    const fetchImpl = jest
      .fn<typeof fetch>()
      .mockResolvedValue(responseWithJson({ id: 'email_123' }));

    const result = await sendResendEmail(config, message, fetchImpl);

    expect(result).toEqual({ messageId: 'email_123' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    const call = fetchImpl.mock.calls[0];

    if (!call) {
      throw new Error('Expected fetch to be called');
    }

    const [url, init] = call;

    expect(url).toBe(RESEND_EMAILS_ENDPOINT);
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(init?.body))).toEqual({
      from: config.from,
      to: ['user@example.com'],
      subject: message.subject,
      html: message.html,
      text: message.text,
      reply_to: config.replyTo,
    });
  });

  it('omits reply_to when no reply-to address is configured', async () => {
    const fetchImpl = jest
      .fn<typeof fetch>()
      .mockResolvedValue(responseWithJson({ id: 'email_no_reply' }));

    await sendResendEmail({ ...config, replyTo: undefined }, message, fetchImpl);

    const call = fetchImpl.mock.calls[0];

    if (!call) {
      throw new Error('Expected fetch to be called');
    }

    const body = JSON.parse(String(call[1]?.body)) as Record<string, unknown>;

    expect(body).not.toHaveProperty('reply_to');
  });

  it('returns a null message id when a successful response has no valid id', async () => {
    const fetchImpl = jest
      .fn<typeof fetch>()
      .mockResolvedValue(responseWithJson({ id: 'not a valid id with spaces' }));

    const result = await sendResendEmail(config, message, fetchImpl);

    expect(result).toEqual({ messageId: null });
  });

  it('maps HTTP failures to a safe provider error without leaking response details', async () => {
    const fetchImpl = jest.fn<typeof fetch>().mockResolvedValue(
      responseWithJson(
        {
          statusCode: 422,
          message: 'The to address user@example.com is not allowed',
          name: 'validation_error',
        },
        422,
      ),
    );

    const error = await captureError(sendResendEmail(config, message, fetchImpl));

    expect(error).toBeInstanceOf(ResendEmailError);
    expect(error).toMatchObject({
      code: 'http_error',
      statusCode: 422,
      providerCode: 'validation_error',
      message: 'Resend email delivery failed (HTTP 422: validation_error)',
    });
    expect((error as Error).message).not.toContain('user@example.com');
    expect((error as Error).message).not.toContain(config.apiKey);
  });

  it('ignores unsafe provider error names in the public error', async () => {
    const fetchImpl = jest.fn<typeof fetch>().mockResolvedValue(
      responseWithJson(
        {
          message: 'Provider message containing sensitive details',
          name: 'invalid name with spaces user@example.com',
        },
        500,
      ),
    );

    const error = await captureError(sendResendEmail(config, message, fetchImpl));

    expect(error).toMatchObject({
      code: 'http_error',
      statusCode: 500,
      providerCode: undefined,
      message: 'Resend email delivery failed (HTTP 500)',
    });
    expect((error as Error).message).not.toContain('sensitive details');
  });

  it('labels aborted requests as timeouts', async () => {
    const timeout = new Error('The operation was aborted due to timeout');
    timeout.name = 'TimeoutError';
    const fetchImpl = jest.fn<typeof fetch>().mockRejectedValue(timeout);

    const error = await captureError(sendResendEmail(config, message, fetchImpl));

    expect(error).toMatchObject({
      code: 'timeout',
      message: 'Resend email delivery timed out',
    });
  });

  it('maps transport failures to a generic network error', async () => {
    const networkFailure = new TypeError('fetch failed: getaddrinfo ENOTFOUND api.resend.com');
    const fetchImpl = jest.fn<typeof fetch>().mockRejectedValue(networkFailure);

    const error = await captureError(sendResendEmail(config, message, fetchImpl));

    expect(error).toMatchObject({
      code: 'network_error',
      message: 'Resend email delivery failed because of a network error',
    });
    expect((error as Error).message).not.toContain('api.resend.com');
  });
});
