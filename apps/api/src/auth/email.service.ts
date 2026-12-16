import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthEmailPayload } from '@linkforge/auth';
import type { WorkspaceInvitationRole } from '@linkforge/contracts';
import {
  buildPasswordResetEmail,
  buildVerificationEmail,
  buildWorkspaceInvitationEmail,
  type EmailContent,
} from './email-content';
import { ResendEmailError, sendResendEmail, type ResendEmailTransportConfig } from './resend-email';

export interface WorkspaceInvitationEmailPayload {
  to: string;
  inviterName: string;
  workspaceName: string;
  role: WorkspaceInvitationRole;
  acceptUrl: string;
  expiresAt: string;
}

type EmailProvider = 'log' | 'resend';
type EmailKind = 'verification' | 'password-reset' | 'workspace-invitation';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly production: boolean;
  private readonly provider: EmailProvider;
  private readonly resend?: ResendEmailTransportConfig;

  constructor(config: ConfigService) {
    this.production = config.getOrThrow<string>('NODE_ENV') === 'production';
    this.provider = config.getOrThrow<EmailProvider>('EMAIL_PROVIDER');

    if (this.provider === 'resend') {
      this.resend = {
        apiKey: config.getOrThrow<string>('RESEND_API_KEY'),
        from: config.getOrThrow<string>('EMAIL_FROM'),
        replyTo: config.get<string>('EMAIL_REPLY_TO'),
        timeoutMs: config.getOrThrow<number>('EMAIL_DELIVERY_TIMEOUT_MS'),
      };
    }
  }

  async sendVerificationEmail(payload: AuthEmailPayload): Promise<void> {
    const content = buildVerificationEmail({
      name: payload.user.name,
      url: payload.url,
    });

    await this.deliver('verification', payload.user.email, content, {
      to: payload.user.email,
      url: payload.url,
    });
  }

  async sendPasswordResetEmail(payload: AuthEmailPayload): Promise<void> {
    const content = buildPasswordResetEmail({
      name: payload.user.name,
      url: payload.url,
    });

    await this.deliver('password-reset', payload.user.email, content, {
      to: payload.user.email,
      url: payload.url,
    });
  }

  async sendWorkspaceInvitationEmail(payload: WorkspaceInvitationEmailPayload): Promise<void> {
    const content = buildWorkspaceInvitationEmail({
      inviterName: payload.inviterName,
      workspaceName: payload.workspaceName,
      role: payload.role,
      acceptUrl: payload.acceptUrl,
      expiresAt: payload.expiresAt,
    });

    await this.deliver('workspace-invitation', payload.to, content, {
      to: payload.to,
      workspaceName: payload.workspaceName,
      inviterName: payload.inviterName,
      role: payload.role,
      expiresAt: payload.expiresAt,
      url: payload.acceptUrl,
    });
  }

  private async deliver(
    kind: EmailKind,
    to: string,
    content: EmailContent,
    developmentLog: Record<string, unknown>,
  ): Promise<void> {
    if (this.provider === 'log') {
      if (this.production) {
        this.logger.warn(
          JSON.stringify({
            event: 'auth.email.delivery_not_configured',
            kind,
          }),
        );
        return;
      }

      this.logger.log(
        JSON.stringify({
          event: `auth.email.${kind}`,
          ...developmentLog,
        }),
      );
      return;
    }

    if (!this.resend) {
      throw new Error('Resend email transport is not configured');
    }

    try {
      const result = await sendResendEmail(this.resend, {
        to,
        subject: content.subject,
        html: content.html,
        text: content.text,
      });

      this.logger.log(
        JSON.stringify({
          event: 'auth.email.delivered',
          kind,
          provider: 'resend',
          messageId: result.messageId,
        }),
      );
    } catch (error) {
      this.logDeliveryFailure(kind, error);
      throw error;
    }
  }

  private logDeliveryFailure(kind: EmailKind, error: unknown): void {
    const entry: Record<string, unknown> = {
      event: 'auth.email.delivery_failed',
      kind,
      provider: 'resend',
    };

    if (error instanceof ResendEmailError) {
      entry.code = error.code;
      entry.error = error.message;

      if (error.statusCode !== undefined) {
        entry.statusCode = error.statusCode;
      }

      if (error.providerCode !== undefined) {
        entry.providerCode = error.providerCode;
      }
    } else {
      entry.code = 'unexpected_error';
      entry.error = error instanceof Error ? error.message : 'unknown error';
    }

    this.logger.error(JSON.stringify(entry));
  }
}
