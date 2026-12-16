import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { EmailService, type WorkspaceInvitationEmailPayload } from './email.service';
import { ResendEmailError } from './resend-email';

const verificationPayload = {
  user: {
    id: 'user-1',
    email: 'user@example.com',
    name: 'Ada',
  },
  url: 'https://app.example.com/api/auth/verify-email?token=verify-secret&callbackURL=%2Fdashboard',
  token: 'verify-secret',
};

const passwordResetPayload = {
  user: {
    id: 'user-1',
    email: 'user@example.com',
    name: 'Ada',
  },
  url: 'https://app.example.com/api/auth/reset-password/reset-secret?callbackURL=',
  token: 'reset-secret',
};

const invitationPayload: WorkspaceInvitationEmailPayload = {
  to: 'invitee@example.com',
  inviterName: 'Ada Lovelace',
  workspaceName: 'Launch Team',
  role: 'editor',
  acceptUrl: 'https://app.example.com/invitations/invite-secret',
  expiresAt: '2026-12-23T14:05:00.000Z',
};

function responseWithJson(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

function createConfig(overrides: Record<string, unknown> = {}): ConfigService {
  return new ConfigService({
    NODE_ENV: 'test',
    EMAIL_PROVIDER: 'log',
    ...overrides,
  });
}

function createResendConfig(overrides: Record<string, unknown> = {}): ConfigService {
  return createConfig({
    NODE_ENV: 'production',
    EMAIL_PROVIDER: 'resend',
    RESEND_API_KEY: 're_secret_test_key_123456',
    EMAIL_FROM: 'LinkForge <no-reply@example.com>',
    EMAIL_REPLY_TO: 'support@example.com',
    EMAIL_DELIVERY_TIMEOUT_MS: 5000,
    ...overrides,
  });
}

describe('EmailService', () => {
  const logged: string[] = [];
  const warned: string[] = [];
  const errored: string[] = [];

  beforeEach(() => {
    logged.length = 0;
    warned.length = 0;
    errored.length = 0;

    jest.spyOn(Logger.prototype, 'log').mockImplementation((message?: unknown) => {
      logged.push(String(message));
    });
    jest.spyOn(Logger.prototype, 'warn').mockImplementation((message?: unknown) => {
      warned.push(String(message));
    });
    jest.spyOn(Logger.prototype, 'error').mockImplementation((message?: unknown) => {
      errored.push(String(message));
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('logs verification, reset, and invitation URLs in development log mode', async () => {
    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('fetch must not be called in log mode'));
    const service = new EmailService(createConfig());

    await service.sendVerificationEmail(verificationPayload);
    await service.sendPasswordResetEmail(passwordResetPayload);
    await service.sendWorkspaceInvitationEmail(invitationPayload);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(logged).toHaveLength(3);
    expect(logged[0]).toEqual(
      JSON.stringify({
        event: 'auth.email.verification',
        to: 'user@example.com',
        url: verificationPayload.url,
      }),
    );
    expect(logged[1]).toEqual(
      JSON.stringify({
        event: 'auth.email.password-reset',
        to: 'user@example.com',
        url: passwordResetPayload.url,
      }),
    );
    expect(logged[2]).toEqual(
      JSON.stringify({
        event: 'auth.email.workspace-invitation',
        to: 'invitee@example.com',
        workspaceName: 'Launch Team',
        inviterName: 'Ada Lovelace',
        role: 'editor',
        expiresAt: '2026-12-23T14:05:00.000Z',
        url: invitationPayload.acceptUrl,
      }),
    );
  });

  it('warns without tokens or recipient addresses if production log mode is forced', async () => {
    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('fetch must not be called in log mode'));
    const service = new EmailService(createConfig({ NODE_ENV: 'production' }));

    await service.sendWorkspaceInvitationEmail(invitationPayload);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(warned).toEqual([
      JSON.stringify({
        event: 'auth.email.delivery_not_configured',
        kind: 'workspace-invitation',
      }),
    ]);
    expect(warned.join('\n')).not.toContain('invite-secret');
    expect(warned.join('\n')).not.toContain('invitee@example.com');
  });

  it('delivers verification, reset, and invitation content through Resend', async () => {
    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(responseWithJson({ id: 'email_verify' }))
      .mockResolvedValueOnce(responseWithJson({ id: 'email_reset' }))
      .mockResolvedValueOnce(responseWithJson({ id: 'email_invite' }));
    const service = new EmailService(createResendConfig());

    await service.sendVerificationEmail(verificationPayload);
    await service.sendPasswordResetEmail(passwordResetPayload);
    await service.sendWorkspaceInvitationEmail(invitationPayload);

    expect(fetchSpy).toHaveBeenCalledTimes(3);
    const bodies = fetchSpy.mock.calls.map((call) => JSON.parse(String(call[1]?.body))) as Record<
      string,
      unknown
    >[];

    expect(bodies[0]).toMatchObject({
      from: 'LinkForge <no-reply@example.com>',
      to: ['user@example.com'],
      reply_to: 'support@example.com',
      subject: 'Verify your LinkForge email',
    });
    expect(String(bodies[0]?.html)).toContain('Verify email');
    expect(String(bodies[0]?.text)).toContain(verificationPayload.url);

    expect(bodies[1]).toMatchObject({
      to: ['user@example.com'],
      subject: 'Reset your LinkForge password',
    });
    expect(String(bodies[1]?.html)).toContain('Reset password');
    expect(String(bodies[1]?.text)).toContain(passwordResetPayload.url);

    expect(bodies[2]).toMatchObject({
      to: ['invitee@example.com'],
      subject: 'Ada Lovelace invited you to Launch Team on LinkForge',
    });
    expect(String(bodies[2]?.html)).toContain('Role: <strong>Editor</strong>');
    expect(String(bodies[2]?.text)).toContain(invitationPayload.acceptUrl);

    const logEntries = logged.map((entry) => JSON.parse(entry)) as Record<string, unknown>[];

    expect(logEntries).toEqual([
      {
        event: 'auth.email.delivered',
        kind: 'verification',
        provider: 'resend',
        messageId: 'email_verify',
      },
      {
        event: 'auth.email.delivered',
        kind: 'password-reset',
        provider: 'resend',
        messageId: 'email_reset',
      },
      {
        event: 'auth.email.delivered',
        kind: 'workspace-invitation',
        provider: 'resend',
        messageId: 'email_invite',
      },
    ]);

    const combinedLogs = logged.join('\n');
    expect(combinedLogs).not.toContain('re_secret_test_key_123456');
    expect(combinedLogs).not.toContain('verify-secret');
    expect(combinedLogs).not.toContain('reset-secret');
    expect(combinedLogs).not.toContain('invite-secret');
    expect(combinedLogs).not.toContain('user@example.com');
    expect(combinedLogs).not.toContain('invitee@example.com');
  });

  it('logs a safe structured failure and rethrows when Resend delivery fails', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      responseWithJson(
        {
          statusCode: 403,
          message: 'The from address is not verified for invitee@example.com',
          name: 'validation_error',
        },
        403,
      ),
    );
    const service = new EmailService(createResendConfig());

    const error = await service
      .sendWorkspaceInvitationEmail(invitationPayload)
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ResendEmailError);
    expect(error).toMatchObject({
      code: 'http_error',
      statusCode: 403,
      providerCode: 'validation_error',
      message: 'Resend email delivery failed (HTTP 403: validation_error)',
    });
    expect(logged).toEqual([]);
    expect(errored).toHaveLength(1);

    const failure = JSON.parse(errored[0] ?? '{}') as Record<string, unknown>;

    expect(failure).toEqual({
      event: 'auth.email.delivery_failed',
      kind: 'workspace-invitation',
      provider: 'resend',
      code: 'http_error',
      statusCode: 403,
      providerCode: 'validation_error',
      error: 'Resend email delivery failed (HTTP 403: validation_error)',
    });
    expect(errored.join('\n')).not.toContain('re_secret_test_key_123456');
    expect(errored.join('\n')).not.toContain('invite-secret');
    expect(errored.join('\n')).not.toContain('invitee@example.com');
  });

  it('logs a timeout code when the provider request times out', async () => {
    const timeout = new Error('The operation was aborted due to timeout');
    timeout.name = 'TimeoutError';
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(timeout);
    const service = new EmailService(createResendConfig());

    const error = await service
      .sendPasswordResetEmail(passwordResetPayload)
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ResendEmailError);
    expect(error).toMatchObject({ code: 'timeout' });

    const failure = JSON.parse(errored[0] ?? '{}') as Record<string, unknown>;

    expect(failure).toMatchObject({
      event: 'auth.email.delivery_failed',
      kind: 'password-reset',
      provider: 'resend',
      code: 'timeout',
    });
  });
});
