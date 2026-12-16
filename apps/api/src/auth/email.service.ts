import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthEmailPayload } from '@linkforge/auth';
import type { WorkspaceInvitationRole } from '@linkforge/contracts';

export interface WorkspaceInvitationEmailPayload {
  to: string;
  inviterName: string;
  workspaceName: string;
  role: WorkspaceInvitationRole;
  acceptUrl: string;
  expiresAt: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly production: boolean;

  constructor(config: ConfigService) {
    this.production = config.getOrThrow<string>('NODE_ENV') === 'production';
  }

  async sendVerificationEmail(payload: AuthEmailPayload): Promise<void> {
    this.deliver('verification', payload);
  }

  async sendPasswordResetEmail(payload: AuthEmailPayload): Promise<void> {
    this.deliver('password-reset', payload);
  }

  async sendWorkspaceInvitationEmail(payload: WorkspaceInvitationEmailPayload): Promise<void> {
    if (this.production) {
      this.logger.warn(
        JSON.stringify({
          event: 'auth.email.delivery_not_configured',
          kind: 'workspace-invitation',
          to: payload.to,
          workspaceName: payload.workspaceName,
        }),
      );
      return;
    }

    this.logger.log(
      JSON.stringify({
        event: 'auth.email.workspace-invitation',
        to: payload.to,
        workspaceName: payload.workspaceName,
        inviterName: payload.inviterName,
        role: payload.role,
        expiresAt: payload.expiresAt,
        url: payload.acceptUrl,
      }),
    );
  }

  private deliver(kind: 'verification' | 'password-reset', payload: AuthEmailPayload): void {
    if (this.production) {
      this.logger.warn(
        JSON.stringify({
          event: 'auth.email.delivery_not_configured',
          kind,
          to: payload.user.email,
        }),
      );
      return;
    }

    this.logger.log(
      JSON.stringify({
        event: `auth.email.${kind}`,
        to: payload.user.email,
        url: payload.url,
      }),
    );
  }
}
